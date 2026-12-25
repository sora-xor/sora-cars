//! Closed subset of canonical Norito used by the Stock relation. All fields
//! have minimal unsigned LEB128 lengths. Collection counts are little-endian u64.
use super::{Result, race};
use sha2::Sha256;
use sha3::{Digest, Sha3_384};

pub type Hash = [u8; 48];
pub type Bytes = Vec<u8>;

pub struct Reader<'a>(pub &'a [u8]);
impl<'a> Reader<'a> {
    pub fn take(&mut self, n: usize) -> Result<&'a [u8]> {
        let (head, tail) = self.0.split_at_checked(n).ok_or("short input")?;
        self.0 = tail;
        Ok(head)
    }
    pub fn field(&mut self) -> Result<&'a [u8]> {
        let mut n = 0usize;
        for i in 0..4 {
            let byte = self.take(1)?[0];
            n |= ((byte & 127) as usize) << (7 * i);
            if byte < 128 {
                if i > 0 && byte == 0 {
                    return Err("nonminimal length");
                }
                return self.take(n);
            }
        }
        Err("field length exceeds limit")
    }
    pub fn end(self) -> Result<()> {
        if self.0.is_empty() {
            Ok(())
        } else {
            Err("trailing data")
        }
    }
}
pub fn fields<const N: usize>(data: &[u8]) -> Result<[&[u8]; N]> {
    let mut r = Reader(data);
    let mut out: [&[u8]; N] = [&[]; N];
    for item in &mut out {
        *item = r.field()?;
    }
    r.end()?;
    Ok(out)
}
pub fn fixed<const N: usize>(data: &[u8]) -> Result<[u8; N]> {
    data.try_into().map_err(|_| "wrong field width")
}
pub fn number(data: &[u8]) -> Result<u32> {
    Ok(u32::from_le_bytes(fixed(data)?))
}
pub fn wide(data: &[u8]) -> Result<u64> {
    Ok(u64::from_le_bytes(fixed(data)?))
}
pub fn option(data: &[u8]) -> Result<Option<&[u8]>> {
    match data {
        [0] => Ok(None),
        [1, rest @ ..] => Ok(Some(fields::<1>(rest)?[0])),
        _ => Err("invalid option"),
    }
}
pub fn digest(data: &[u8]) -> Result<Hash> {
    fixed(fields::<1>(fields::<1>(data)?[0])?[0])
}
pub fn raw(data: &[u8]) -> Result<&[u8]> {
    let mut r = Reader(data);
    if wide(r.take(8)?)? != r.0.len() as u64 {
        return Err("wrong byte count");
    }
    Ok(r.0)
}
pub fn seq(data: &[u8], max: usize) -> Result<Vec<&[u8]>> {
    let mut r = Reader(data);
    let count = wide(r.take(8)?)?;
    if count > max as u64 {
        return Err("sequence over limit");
    }
    let out = (0..count).map(|_| r.field()).collect::<Result<_>>()?;
    r.end()?;
    Ok(out)
}
pub fn octets<const N: usize>(data: &[u8]) -> Result<[u8; N]> {
    let bytes = seq(data, N)?
        .into_iter()
        .map(|b| match b {
            [v] => Ok(*v),
            _ => Err("expected byte"),
        })
        .collect::<Result<Bytes>>()?;
    fixed(&bytes)
}

fn append(out: &mut Bytes, item: &[u8]) {
    let mut n = item.len();
    while n >= 128 {
        out.push((n as u8) | 128);
        n >>= 7;
    }
    out.push(n as u8);
    out.extend(item);
}
pub fn row(items: &[&[u8]]) -> Bytes {
    let mut out = vec![];
    for item in items {
        append(&mut out, item);
    }
    out
}
pub fn list(items: &[Bytes]) -> Bytes {
    let mut out = (items.len() as u64).to_le_bytes().to_vec();
    for item in items {
        append(&mut out, item);
    }
    out
}
pub fn bytes(data: &[u8]) -> Bytes {
    [(data.len() as u64).to_le_bytes().as_slice(), data].concat()
}
pub fn opaque(hash: &Hash) -> Bytes {
    row(&[&row(&[hash])])
}
fn optional(tick: Option<u32>) -> Bytes {
    if let Some(t) = tick {
        [&[1, 4][..], &t.to_le_bytes()].concat()
    } else {
        vec![0]
    }
}
const fn crc_table() -> [u64; 256] {
    let mut table = [0; 256];
    let mut n = 0;
    while n < 256 {
        let mut v = n as u64;
        let mut i = 0;
        while i < 8 {
            v = (v >> 1) ^ if v & 1 == 1 { 0xc96c5795d7870f42 } else { 0 };
            i += 1;
        }
        table[n] = v;
        n += 1;
    }
    table
}
const CRC: [u64; 256] = crc_table();
pub fn frame(name: &str, payload: &[u8]) -> Bytes {
    let id = Sha256::new()
        .chain_update(b"norito:v1:type-name\0iroha_data_model::")
        .chain_update(name)
        .finalize();
    let mut crc = u64::MAX;
    for byte in payload {
        crc = (crc >> 8) ^ CRC[usize::from((crc as u8) ^ byte)];
    }
    [
        b"NRT0\0\0".as_slice(),
        &id[..16],
        &[0],
        &(payload.len() as u64).to_le_bytes(),
        &(!crc).to_le_bytes(),
        &[2],
        payload,
    ]
    .concat()
}

pub struct Scope<'a> {
    pub network: &'a [u8; 32],
    pub session: &'a [u8; 32],
    pub active: Bytes,
}
impl Scope<'_> {
    pub fn certificate(&self, purpose: u16, payload: &[u8]) -> Bytes {
        let ty = match purpose {
            1 => "game_certificates::GameInputPreimageV1",
            3 => "game_certificates::history::GameAdapterStateCommitmentBodyV1",
            4 => "game::GameManifestV1",
            5 => "game::GameAdmissionBodyV1",
            6 => "game_certificates::lifecycle::GameDisputeCommitmentBodyV1",
            7 => "game_certificates::lifecycle::GameOutcomeCommitmentBodyV1",
            11 => "game_certificates::history::transcript::GameTranscriptSeedBodyV1",
            12 => "game_certificates::history::transcript::GameTranscriptBatchLinkBodyV1",
            13 => "game_certificates::history::transcript::GameTranscriptRemovalLinkBodyV1",
            14 => "game_certificates::history::transcript::GameTranscriptRootBodyV1",
            101 => "game_certificates::GameInputCommitmentCertificateBodyV1",
            104 => "game_certificates::gameplay::GameCheckpointCertificateBodyV1",
            _ => unreachable!("internal certificate purpose"),
        };
        let body = frame(ty, payload);
        [
            b"iroha:game:certificate:v1\0".as_slice(),
            &[u8::from(purpose >= 100)],
            &purpose.to_le_bytes(),
            self.network,
            self.session,
            &(body.len() as u32).to_le_bytes(),
            &body,
        ]
        .concat()
    }
    pub fn hash(&self, purpose: u16, payload: &[u8]) -> Hash {
        Sha3_384::digest(self.certificate(purpose, payload)).into()
    }
    pub fn state(&self, state: &race::RaceState) -> Hash {
        let cars: Vec<_> = state
            .cars
            .iter()
            .map(|car| {
                row(&[
                    &car.progress.to_le_bytes(),
                    &(car.lateral as i32).to_le_bytes(),
                    &(car.speed as i32).to_le_bytes(),
                    &(car.lateral_velocity as i32).to_le_bytes(),
                    &(car.energy as u16).to_le_bytes(),
                    &optional(car.finish_tick),
                    &optional(car.dnf_tick),
                ])
            })
            .collect();
        let tick = state.tick.to_le_bytes();
        let body = frame(
            "execution_proofs::RaceStateV1",
            &row(&[&tick, &(state.track as u32).to_le_bytes(), &list(&cars)]),
        );
        self.hash(3, &row(&[&self.active, &tick, &bytes(&body)]))
    }
}

pub struct History<'a> {
    scope: &'a Scope<'a>,
    head: Hash,
    batches: u32,
    removals: u32,
}
impl<'a> History<'a> {
    pub fn start(scope: &'a Scope<'a>, players: usize) -> Self {
        let head = scope.hash(
            11,
            &row(&[
                &scope.active,
                &6u16.to_le_bytes(),
                &race::MAX_TICKS.to_le_bytes(),
                &[players as u8],
                &12u16.to_le_bytes(),
            ]),
        );
        Self {
            scope,
            head,
            batches: 0,
            removals: 0,
        }
    }
    pub fn seal(&self, tick: u32) -> Hash {
        self.scope.hash(
            14,
            &row(&[
                &self.scope.active,
                &tick.to_le_bytes(),
                &self.batches.to_le_bytes(),
                &self.removals.to_le_bytes(),
                &opaque(&self.head),
            ]),
        )
    }
    pub fn remove(&mut self, tick: u32, slots: &[u8]) {
        let event = row(&[&tick.to_le_bytes(), &bytes(slots)]);
        self.head = self.scope.hash(
            13,
            &row(&[
                &opaque(&self.head),
                &(self.batches + self.removals).to_le_bytes(),
                &event,
            ]),
        );
        self.removals += 1;
    }
    pub fn batch(&mut self, tick: u32, inputs: &[Bytes]) {
        let batch = row(&[&tick.to_le_bytes(), &list(inputs)]);
        self.head = self.scope.hash(
            12,
            &row(&[
                &opaque(&self.head),
                &(self.batches + self.removals).to_le_bytes(),
                &batch,
            ]),
        );
        self.batches += 1;
    }
}

/// Prize eligibility is frozen in the state at T. The accepted frontier is
/// recorded in the outcome, but is never consulted for ordering or prizes.
pub fn outcome(state: &race::RaceState, through: u32) -> (Bytes, Bytes) {
    let mut order: Vec<_> = state.cars.iter().enumerate().collect();
    order.sort_by(|(i, a), (j, b)| {
        a.dnf_tick
            .is_some()
            .cmp(&b.dnf_tick.is_some())
            .then_with(|| match (a.finish_tick, b.finish_tick) {
                (None, None) => b.progress.cmp(&a.progress),
                (x, y) => x.unwrap_or(u32::MAX).cmp(&y.unwrap_or(u32::MAX)),
            })
            .then(i.cmp(j))
    });
    let first = order[0].1;
    let winners: Bytes = order
        .iter()
        .filter(|(_, c)| {
            c.dnf_tick.is_none()
                && c.finish_tick == first.finish_tick
                && (c.finish_tick.is_some() || c.progress == first.progress)
        })
        .map(|(slot, _)| *slot as u8)
        .collect();
    let standings: Vec<_> = order
        .into_iter()
        .map(|(slot, c)| {
            row(&[
                &[slot as u8],
                &optional(c.finish_tick),
                &optional(c.dnf_tick),
                &c.progress.to_le_bytes(),
            ])
        })
        .collect();
    let tick = state.tick.to_le_bytes();
    let result = frame(
        "execution_proofs::RaceSettlementResultV1",
        &row(&[
            &tick,
            &through.to_le_bytes(),
            &list(&standings),
            &bytes(&winners),
        ]),
    );
    (row(&[&tick, &bytes(&winners), &bytes(&result)]), winners)
}
