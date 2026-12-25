//! Deterministic Stock verification against an independently selected,
//! canonical GameSessionRecordV1. Ledger finality and custody are outside
//! this library. No signing keys or proving backend are used.
#![forbid(unsafe_code)]
pub use iroha_execution_stark::games::race_v1 as race;
mod commitments;
mod source;
pub use commitments::outcome;
use commitments::*;
use sha3::{Digest, Sha3_384};
use source::{Anchor, Source};
use std::sync::OnceLock;
pub type Result<T> = std::result::Result<T, &'static str>;
pub const MAX_RECORD: usize = 16 * 1024 * 1024;
pub const MAX_WIRE: usize = 96 * 1024;
const BATCH: u32 = 6;
const ROUNDS: usize = (race::MAX_TICKS / BATCH) as usize;

pub fn profile() -> Hash {
    static VALUE: OnceLock<Hash> = OnceLock::new();
    *VALUE.get_or_init(|| {
        let mut hash = Sha3_384::new().chain_update(b"sora-cars/stock/profile/v1\0");
        macro_rules! add {
            ($path:literal, $data:expr) => {
                hash.update(concat!($path, "\0"));
                hash.update(Sha3_384::digest($data));
            };
        }
        add!("native/stock/profile.txt", include_bytes!("../profile.txt"));
        add!("native/stock/src/lib.rs", include_bytes!("lib.rs"));
        add!(
            "native/stock/src/commitments.rs",
            include_bytes!("commitments.rs")
        );
        add!("native/stock/src/source.rs", include_bytes!("source.rs"));
        let physics =
            include_str!("../../../vendor/iroha/crates/iroha_execution_stark/src/games/race_v1.rs");
        add!(
            "vendor/iroha/crates/iroha_execution_stark/src/games/race_v1.rs",
            physics
                .split_once("/// Replays the race,")
                .expect("pinned engine boundary")
                .0
        );
        add!(
            "vendor/iroha/crates/iroha_execution_stark/src/games/race_v1_roads.rs",
            include_bytes!(
                "../../../vendor/iroha/crates/iroha_execution_stark/src/games/race_v1_roads.rs"
            )
        );
        hash.finalize().into()
    })
}
pub fn profile_id() -> [u8; 32] {
    let mut id = [0u8; 32];
    id.copy_from_slice(&profile()[..32]);
    id[31] |= 1;
    id
}
pub fn binding(record: &[u8]) -> Result<Hash> {
    if record.len() > MAX_RECORD {
        return Err("record exceeds 16 MiB");
    }
    let prefix = Sha3_384::new()
        .chain_update(b"sora-cars/stock/record/v1\0")
        .chain_update(profile())
        .chain_update(record);
    for counter in 0u8..16 {
        let hash: Hash = prefix.clone().chain_update([counter]).finalize().into();
        if hash
            .chunks_exact(8)
            .all(|word| u64::from_le_bytes(word.try_into().unwrap()) < 0xffffffff00000001)
        {
            return Ok(hash);
        }
    }
    Err("no canonical binding")
}

#[derive(Debug)]
pub struct Verified {
    pub terminal: u32,
    pub through: u32,
    pub winners: Vec<u8>,
    pub transcript_root: Hash,
    pub outcome_commitment: Hash,
    pub outcome: Vec<u8>,
    pub statement: Vec<u8>,
}

/// Reconstruct the statement and the canonical outcome from SCR1. Use verify
/// when checking a submitted envelope as opposed to building one.
pub fn execute(record: &[u8], payload: &[u8]) -> Result<Verified> {
    if payload.len() > MAX_WIRE {
        return Err("Stock payload exceeds 96 KiB");
    }
    let mut wire = Reader(payload);
    let digest = binding(record)?;
    if wire.take(4)? != b"SCR1" || wire.take(48)? != digest {
        return Err("wrong Stock profile or source");
    }
    let terminal = u32::from(u16::from_le_bytes(fixed(wire.take(2)?)?));
    let source = Source::read(record)?;
    let through = source.through;
    let count = source.players.len();
    if !terminal.is_multiple_of(BATCH) || terminal > through || source.checkpoint.tick > terminal {
        return Err("invalid terminal cut");
    }
    let controls = wire.take(through as usize * count)?;
    source.authenticate(wire.take(count * 3309)?)?;
    let scope = &source.scope;
    let mut history = History::start(scope, count);
    let mut state = race::initial_state(source.track, count).map_err(|_| "initial state")?;
    let mut anchors = source.anchors.iter().peekable();
    for tick in (0..=through).step_by(BATCH as usize) {
        let batch = source.retained.get(&tick);
        if anchors.peek().is_some_and(|a| a.tick == tick) {
            let Anchor {
                transcript,
                state: root,
                ..
            } = anchors.next().unwrap();
            if *transcript != history.seal(tick) {
                return Err("checkpoint transcript mismatch");
            }
            if *root != scope.state(&state) {
                return Err("checkpoint state mismatch");
            }
            if tick == source.checkpoint.tick && source.terminal != race::is_terminal(&state) {
                return Err("wrong checkpoint terminal flag");
            }
        }
        let removed: Vec<u8> = source
            .players
            .iter()
            .enumerate()
            .filter(|(_, p)| p.dnf == Some(tick))
            .map(|(i, _)| i as u8)
            .collect();
        if batch.map_or(&[][..], |b| b.removed) != removed {
            return Err("wrong forced removals");
        }
        if let Some(parent) = batch.and_then(|b| b.parent) {
            if parent != history.seal(tick) {
                return Err("wrong certified parent");
            }
        }
        if !removed.is_empty() {
            history.remove(tick, &removed);
            if tick <= terminal {
                race::apply_dnf(&mut state, &removed).map_err(|_| "invalid DNF")?;
            }
        }
        if tick <= terminal && (tick == terminal) != race::is_terminal(&state) {
            return Err("expected first terminal boundary");
        }
        if tick == through {
            break;
        }
        if tick >= source.checkpoint.tick && batch.is_none() {
            return Err("missing certified or forced interval");
        }
        let rows = &controls[tick as usize * count..(tick + BATCH) as usize * count];
        let mut inputs = Vec::with_capacity(count);
        for (slot, p) in source.players.iter().enumerate() {
            let inactive = p.dnf.is_some_and(|t| t <= tick);
            let mut words = Vec::with_capacity(12);
            for row in rows.chunks_exact(count) {
                let word = u16::from(row[slot]);
                if word > race::CONTROL_MASK || inactive && word != 0 {
                    return Err("invalid Stock controls");
                }
                if !inactive {
                    words.extend(word.to_le_bytes());
                }
            }
            let input = bytes(&words);
            if batch.is_some_and(|b| b.inputs[slot] != input) {
                return Err("retained input mismatch");
            }
            inputs.push(input);
        }
        history.batch(tick, &inputs);
        if tick < terminal {
            let mut words = [0u16; race::MAX_PLAYERS];
            for row in rows.chunks_exact(count) {
                for (slot, word) in row.iter().enumerate() {
                    words[slot] = u16::from(*word);
                }
                race::step(&mut state, &words[..count]).map_err(|_| "invalid driving step")?;
            }
        }
    }
    if anchors.next().is_some() {
        return Err("unconsumed anchor");
    }
    let transcript_root = history.seal(through);
    source.pending(wire.0)?;
    let (outcome, winners) = outcome(&state, through);
    let outcome_commitment = scope.hash(7, &row(&[&scope.active, &outcome]));
    let statement = row(&[
        scope.network,
        scope.session,
        &row(&[&digest]),
        &opaque(&source.manifest),
        &opaque(&source.admission),
        &opaque(&transcript_root),
        &opaque(&source.dispute),
        &opaque(&outcome_commitment),
    ]);
    Ok(Verified {
        terminal,
        through,
        winners,
        transcript_root,
        outcome_commitment,
        outcome,
        statement,
    })
}

/// Inputs are SDK canonical payloads, without JSON or transport headers.
pub fn verify(record: &[u8], envelope: &[u8], claimed_outcome: &[u8]) -> Result<Verified> {
    let [version, id, statement, proof] = fields(envelope)?;
    if version != [1, 0] || id != profile_id() {
        return Err("unexpected envelope version/profile");
    }
    let result = execute(record, raw(proof)?)?;
    if result.statement != statement || result.outcome != claimed_outcome {
        return Err("statement or outcome mismatch");
    }
    Ok(result)
}
