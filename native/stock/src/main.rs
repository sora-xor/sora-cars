//! Offline verifier for public Stock exports. The expected record pin must
//! come from a separate source. A digest by itself does not prove finality.
use sha3::{Digest, Sha3_384};
use std::{env, fs::File, io::Read, path::Path, process::ExitCode, time::Instant};
use stock_replay::{MAX_RECORD, MAX_WIRE, verify};

fn hex(bytes: &[u8]) -> String {
    bytes.iter().map(|b| format!("{b:02x}")).collect()
}
fn read(path: &Path, cap: usize) -> Result<Vec<u8>, String> {
    let mut out = vec![];
    File::open(path)
        .and_then(|f| f.take(cap as u64 + 1).read_to_end(&mut out))
        .map_err(|e| format!("{}: {e}", path.display()))?;
    if out.len() > cap {
        return Err("oversized input".into());
    }
    Ok(out)
}
fn run() -> Result<(), String> {
    let args: Vec<String> = env::args().collect();
    let [_, dir, expected] = args.as_slice() else {
        return Err("Usage: stock-replay DIRECTORY EXPECTED_RECORD_SHA3_384".into());
    };
    let dir = Path::new(dir);
    let record = read(&dir.join("record.bin"), MAX_RECORD)?;
    if hex(&Sha3_384::digest(&record)) != *expected {
        return Err("unrecognized record pin".into());
    }
    let envelope = read(&dir.join("envelope.bin"), MAX_WIRE + 1024)?;
    let outcome = read(&dir.join("outcome.bin"), 1024)?;
    let start = Instant::now();
    let result = verify(&record, &envelope, &outcome)?;
    println!(
        "{{\"terminal\":{},\"through\":{},\"winners\":{:?},\"transcript\":\"{}\",\"outcome\":\"{}\",\"wall_us\":{}}}",
        result.terminal,
        result.through,
        result.winners,
        hex(&result.transcript_root),
        hex(&result.outcome_commitment),
        start.elapsed().as_micros()
    );
    Ok(())
}
fn main() -> ExitCode {
    match run() {
        Ok(()) => ExitCode::SUCCESS,
        Err(e) => {
            eprintln!("Stock rejected: {e}");
            ExitCode::FAILURE
        }
    }
}
