//! Read only the canonical SDK source selected by the caller. Never obtain
//! the roster, epoch, checkpoint or any interval from the settlement witness.
use super::{BATCH, ROUNDS, Result, commitments::*, profile_id, race};
use ml_dsa::{EncodedVerifyingKey, MlDsa65, Signature, Verifier, VerifyingKey};
use sha3::{Digest, Sha3_384};
use std::collections::BTreeMap;

pub(super) struct Player<'a> {
    ed: ed25519_dalek::VerifyingKey,
    pq: &'a [u8],
    pub dnf: Option<u32>,
    commitment: Option<&'a [u8]>,
    reveal: Option<&'a [u8]>,
}
impl Player<'_> {
    fn ed_verify(&self, frame: &[u8], sig: &[u8]) -> Result<()> {
        let signature = ed25519_dalek::Signature::from_bytes(&octets(sig)?);
        self.ed
            .verify_strict(frame, &signature)
            .map_err(|_| "Ed25519 checkpoint/input certificate")
    }
}
#[derive(Clone, Copy)]
pub(super) struct Anchor {
    epoch: u64,
    pub tick: u32,
    pub transcript: Hash,
    pub state: Hash,
}
impl Anchor {
    fn parse([epoch, tick, transcript, state]: [&[u8]; 4]) -> Result<Self> {
        Ok(Self {
            epoch: wide(epoch)?,
            tick: number(tick)?,
            transcript: digest(transcript)?,
            state: digest(state)?,
        })
    }
}
pub(super) struct Interval<'a> {
    pub inputs: Vec<&'a [u8]>,
    pub removed: &'a [u8],
    pub parent: Option<Hash>,
}
pub(super) struct Source<'a> {
    pub scope: Scope<'a>,
    pub manifest: Hash,
    pub admission: Hash,
    pub dispute: Hash,
    pub through: u32,
    pub track: race::Track,
    pub players: Vec<Player<'a>>,
    pub checkpoint: Anchor,
    pub terminal: bool,
    pub anchors: Vec<Anchor>,
    pub retained: BTreeMap<u32, Interval<'a>>,
    epoch: u64,
    signed: Bytes,
    signatures: Vec<&'a [u8]>,
}

impl<'a> Source<'a> {
    pub fn read(record: &'a [u8]) -> Result<Self> {
        let [
            version,
            network,
            session,
            manifest_body,
            id,
            manifest,
            _asset,
            _stake,
            _scale,
            _custody,
            _liability,
            claims,
            items,
            resources,
            participants,
            admission,
            phase,
            _revision,
            epoch,
            _deadline,
            checkpoint,
            pending,
            through,
            commitments,
            reveals,
            history,
            certified,
            forced,
            dispute,
            _verification,
            _height,
            result,
        ] = fields(record)?;
        if version != [1, 0]
            || id != profile_id()
            || !matches!(number(phase)?, 1..=5)
            || result != [0]
            || pending != [0]
            || claims != [0; 8]
            || resources != [0; 8]
        {
            return Err("expected an unsettled Stock source");
        }
        let epoch_bytes = epoch;
        let admission_option = admission;
        let epoch = wide(epoch)?;
        let through = number(through)?;
        if through > race::MAX_TICKS || !through.is_multiple_of(BATCH) {
            return Err("invalid Stock frontier");
        }
        let admission = option(admission)?.ok_or("missing admission")?;
        let scope = Scope {
            network: network.try_into().map_err(|_| "network")?,
            session: session.try_into().map_err(|_| "session")?,
            active: row(&[manifest, admission]),
        };
        let manifest = digest(manifest)?;
        let admission = digest(admission)?;
        let [
            v,
            _app,
            profile,
            params,
            min,
            max,
            batch,
            ticks,
            input,
            data,
            _access,
            payout,
        ] = fields(manifest_body)?;
        let [max] = fixed(max)?;
        if v != version
            || profile != id
            || min != [2]
            || !(2..=8).contains(&max)
            || batch != [6, 0]
            || number(ticks)? != race::MAX_TICKS
            || input != [12, 0]
            || data != 1953u16.to_le_bytes()
            || number(payout)? != 1
            || scope.hash(4, manifest_body) != manifest
        {
            return Err("manifest or geometry mismatch");
        }
        let track = match number(raw(params)?)? {
            0 => race::Track::NeonTokyo,
            1 => race::Track::Harbor,
            2 => race::Track::Sakura,
            _ => return Err("unknown track"),
        };
        let roster = seq(participants, usize::from(max))?;
        let count = roster.len();
        let commitments = seq(commitments, count)?;
        let reveals = seq(reveals, count)?;
        if count < 2 || commitments.len() != count || reveals.len() != count {
            return Err("wrong original roster width");
        }
        let mut players: Vec<Player> = Vec::with_capacity(count);
        let mut members = vec![];
        for (slot, participant) in roster.into_iter().enumerate() {
            let [account, key, app, dnf] = fields(participant)?;
            members.push(row(&[account, key, app]));
            let public = octets::<33>(key)?;
            let ed = ed25519_dalek::VerifyingKey::from_bytes(&fixed(&public[1..])?)
                .map_err(|_| "Ed25519 key")?;
            let data = raw(app)?;
            if public[0] != 0
                || data.len() != 1953
                || data[0] > 5
                || data[1..].iter().all(|x| *x == 0)
                || players.iter().any(|p| p.pq == &data[1..] || p.ed == ed)
            {
                return Err("invalid or duplicate gameplay key");
            }
            let dnf = option(dnf)?.map(number).transpose()?;
            let commitment = option(commitments[slot])?;
            let reveal = option(reveals[slot])?;
            if dnf.is_some_and(|t| t >= through || !t.is_multiple_of(BATCH) || commitment.is_some())
                || reveal.is_some() && commitment.is_none()
            {
                return Err("invalid inactive slot or commitment");
            }
            players.push(Player {
                ed,
                pq: &data[1..],
                dnf,
                commitment,
                reveal,
            });
        }
        let wagers = seq(items, 32)?
            .into_iter()
            .map(|entry| {
                let [slot, nft, _custody, metadata, _recipient, _claimed] = fields(entry)?;
                Ok(row(&[slot, nft, metadata]))
            })
            .collect::<Result<Vec<_>>>()?;
        if scope.hash(
            5,
            &row(&[version, &list(&members), &list(&wagers), resources]),
        ) != admission
        {
            return Err("admission mismatch");
        }
        let [cp, signatures] = fields(option(checkpoint)?.ok_or("missing checkpoint")?)?;
        let [sid, active, e, t, transcript, state, terminal] = fields(cp)?;
        if sid != session || active != scope.active || !matches!(terminal, [0] | [1]) {
            return Err("invalid checkpoint scope");
        }
        let checkpoint = Anchor::parse([e, t, transcript, state])?;
        let signatures = seq(signatures, count)?;
        if signatures.len() != count {
            return Err("incomplete certificate");
        }
        let checkpoint_body = row(&[active, e, t, transcript, state, terminal]);
        let signed = scope.certificate(104, &checkpoint_body);
        let selected = [&[1][..], &row(&[&checkpoint_body])].concat();
        let body = row(&[
            &opaque(&manifest),
            admission_option,
            epoch_bytes,
            &selected,
            history,
            certified,
            forced,
        ]);
        if scope.hash(6, &body) != digest(dispute)? {
            return Err("dispute commitment mismatch");
        }
        let mut anchors = seq(history, ROUNDS - 1)?
            .into_iter()
            .map(|a| Anchor::parse(fields(a)?))
            .collect::<Result<Vec<_>>>()?;
        if anchors.first().is_some_and(|a| a.tick == 0) {
            return Err("unexpected zero history anchor");
        }
        anchors.push(checkpoint);
        if anchors
            .windows(2)
            .any(|p| p[0].tick >= p[1].tick || p[0].epoch > p[1].epoch)
            || anchors.iter().any(|a| !a.tick.is_multiple_of(BATCH))
            || checkpoint.epoch > epoch
        {
            return Err("unordered checkpoints");
        }
        let mut retained = BTreeMap::new();
        let mut forced_starts = Vec::new();
        for encoded in seq(forced, ROUNDS)? {
            let [e, start, _, _, _] = fields(encoded)?;
            if wide(e)? != forced_starts.len() as u64 {
                return Err("incorrect forced epoch");
            }
            forced_starts.push(number(start)?);
        }
        let epoch_at = |t| forced_starts.partition_point(|start| *start < t) as u64;
        let has_cut = |t| t == 0 || anchors.binary_search_by_key(&t, |a| a.tick).is_ok();
        if epoch != forced_starts.len() as u64
            || anchors.iter().any(|a| a.epoch != epoch_at(a.tick))
            || terminal == [1] && through != checkpoint.tick
        {
            return Err("incorrect retained epochs or terminal progress");
        }
        for (rows, is_forced) in [(certified, false), (forced, true)] {
            let mut previous = None;
            for encoded in seq(rows, ROUNDS)? {
                let [e, start, x, y, z] = fields(encoded)?;
                let start = number(start)?;
                if wide(e)? != epoch_at(start)
                    || !start.is_multiple_of(BATCH)
                    || start >= through
                    || previous.is_some_and(|p| start <= p)
                {
                    return Err("invalid retained interval");
                }
                previous = Some(start);
                let (inputs, removed, parent) = if is_forced {
                    if let Some(frontier) = option(z)? {
                        digest(frontier)?;
                        if !has_cut(start) {
                            return Err("missing forced frontier checkpoint");
                        }
                    }
                    (seq(x, count)?, raw(y)?, None)
                } else {
                    digest(y)?;
                    if start >= checkpoint.tick || !has_cut(start) {
                        return Err("certified interval outside checkpoint archive");
                    }
                    (seq(z, count)?, &[][..], Some(digest(x)?))
                };
                if inputs.len() != count
                    || retained
                        .insert(
                            start,
                            Interval {
                                inputs,
                                removed,
                                parent,
                            },
                        )
                        .is_some()
                {
                    return Err("invalid or duplicate interval");
                }
            }
        }
        Ok(Self {
            scope,
            manifest,
            admission,
            dispute: digest(dispute)?,
            through,
            track,
            players,
            checkpoint,
            terminal: terminal == [1],
            anchors,
            retained,
            epoch,
            signed,
            signatures,
        })
    }

    pub fn authenticate(&self, signatures: &[u8]) -> Result<()> {
        let msg = Sha3_384::new()
            .chain_update(b"sora-cars/stock/checkpoint/v1\0")
            .chain_update(&self.signed)
            .finalize();
        for (i, (p, sig)) in self
            .players
            .iter()
            .zip(signatures.chunks_exact(3309))
            .enumerate()
        {
            let [slot, signature] = fields(self.signatures[i])?;
            if slot != [i as u8] {
                return Err("checkpoint signer order");
            }
            p.ed_verify(&self.signed, signature)?;
            let encoded =
                EncodedVerifyingKey::<MlDsa65>::try_from(p.pq).map_err(|_| "ML-DSA public key")?;
            let key = VerifyingKey::<MlDsa65>::decode(&encoded);
            let sig = Signature::<MlDsa65>::try_from(sig).map_err(|_| "ML-DSA encoding")?;
            key.verify(&msg, &sig)
                .map_err(|_| "ML-DSA checkpoint certificate")?;
        }
        Ok(())
    }

    // Current round openings cannot affect driving or eligibility. They must
    // still be present exactly once for each non-empty ledger entry.
    pub fn pending(&self, data: &[u8]) -> Result<()> {
        let [empty, reveals, commitments] = fields(data)?;
        if empty != row(&[&[0; 8], &[0; 8]]) {
            return Err("duplicate transcript");
        }
        let mut reveals = seq(reveals, self.players.len())?.into_iter();
        let mut commitments = seq(commitments, self.players.len())?.into_iter();
        for (i, p) in self.players.iter().enumerate() {
            let check = |session: &[u8],
                         scope: &[u8],
                         epoch: &[u8],
                         tick: &[u8],
                         slot: &[u8]|
             -> Result<()> {
                if session != self.scope.session
                    || scope != self.scope.active
                    || wide(epoch)? != self.epoch
                    || number(tick)? != self.through
                    || slot != [i as u8]
                {
                    return Err("wrong current evidence scope");
                }
                Ok(())
            };
            if let Some(committed) = p.commitment {
                let [session, scope, epoch, tick, slot, value, sig] =
                    fields(commitments.next().ok_or("missing commitment")?)?;
                check(session, scope, epoch, tick, slot)?;
                if value != committed {
                    return Err("current digest mismatch");
                }
                p.ed_verify(
                    &self
                        .scope
                        .certificate(101, &row(&[scope, epoch, tick, slot, value])),
                    sig,
                )?;
                if let Some(input) = p.reveal {
                    let [session, scope, epoch, tick, slot, payload, nonce] =
                        fields(reveals.next().ok_or("missing reveal")?)?;
                    check(session, scope, epoch, tick, slot)?;
                    let controls = raw(payload)?;
                    if controls.len() != 12
                        || controls.chunks_exact(2).any(|b| b[0] > 63 || b[1] != 0)
                    {
                        return Err("invalid pending controls");
                    }
                    if fields::<1>(nonce)?[0].len() != 32
                        || input != payload
                        || digest(committed)?
                            != self
                                .scope
                                .hash(1, &row(&[scope, epoch, tick, slot, payload, nonce]))
                    {
                        return Err("invalid pending reveal");
                    }
                }
            }
        }
        if reveals.next().is_some() || commitments.next().is_some() {
            return Err("extra current evidence");
        }
        Ok(())
    }
}
