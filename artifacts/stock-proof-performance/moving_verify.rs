//! Isolated verification of the two generated Stock benchmark proofs.

use iroha_execution_stark::{
    Params, Proof, circuit_id,
    games::race_v1::{self, Track},
    prove, verify,
};
use std::{env, fmt::Write as _, fs, path::PathBuf, time::Instant};

fn process_cpu_ns() -> u128 {
    let t = rustix::time::clock_gettime(rustix::time::ClockId::ProcessCPUTime);
    (t.tv_sec as u128) * 1_000_000_000 + t.tv_nsec as u128
}
fn hex(bytes: &[u8]) -> String {
    let mut s = String::new();
    for b in bytes {
        write!(&mut s, "{b:02x}").unwrap();
    }
    s
}
fn main() {
    let args: Vec<_> = env::args().collect();
    assert_eq!(
        args.len(),
        9,
        "usage: moving_verify generate|verify PLAYERS FILE PROOF_BYTES PROOF_BLAKE3 REPLAY_DIGEST CIRCUIT_ID REPEATS"
    );
    let action = &args[1];
    let players: usize = args[2].parse().unwrap();
    assert!(matches!(players, 2 | 8));
    let bytes_file = PathBuf::from(&args[3]);
    let expected_len: usize = args[4].parse().unwrap();
    let expected_digest = &args[5];
    let expected_replay = &args[6];
    let expected_circuit = &args[7];
    let repeats: usize = args[8].parse().unwrap();
    assert!(
        (1..=1000).contains(&repeats),
        "repeats must be between 1 and 1000"
    );
    let track = Track::NeonTokyo;
    let replay = race_v1::sample_replay(track, players, 42, 55, race_v1::MAX_TICKS);
    let circuit = race_v1::circuit(track, players);
    let public = race_v1::public_columns(&replay).unwrap();
    let statement = race_v1::statement(&replay).unwrap();
    let params = Params::standard();
    assert_eq!((replay.frames.len(), circuit.lookups_per_helper), (8100, 4));
    assert_eq!(
        (
            params.log_blowup,
            params.queries,
            params.fri_log_arity,
            params.fri_log_final_degree,
            params.grinding_bits
        ),
        (3, 87, 3, 4, 20)
    );
    assert_eq!(&hex(&race_v1::replay_binding(&replay)), expected_replay);
    assert_eq!(&hex(&circuit_id(&circuit)), expected_circuit);
    if action == "generate" {
        let states = race_v1::register_states(&replay).unwrap();
        let fresh = prove(&circuit, &params, &statement, &public, &states)
            .unwrap()
            .to_bytes();
        assert_eq!(fresh.len(), expected_len);
        assert_eq!(blake3::hash(&fresh).to_hex().as_str(), expected_digest);
        fs::write(&bytes_file, fresh).unwrap();
    } else {
        assert_eq!(action, "verify");
    }
    let bytes = fs::read(bytes_file).unwrap();
    assert_eq!(bytes.len(), expected_len);
    assert_eq!(blake3::hash(&bytes).to_hex().as_str(), expected_digest);
    let proof = Proof::from_bytes_for_circuit(&bytes, &circuit).unwrap();
    assert!(proof.to_bytes() == bytes);
    verify(&circuit, &params, &statement, &public, &proof).unwrap();
    if action == "generate" {
        return;
    }
    let mut sample = Vec::with_capacity(repeats);
    for _ in 0..repeats {
        let before = Instant::now();
        let cpu = process_cpu_ns();
        verify(
            std::hint::black_box(&circuit),
            &params,
            &statement,
            &public,
            &proof,
        )
        .unwrap();
        let used = process_cpu_ns() - cpu;
        let elapsed = before.elapsed().as_nanos();
        sample.push((used, elapsed));
    }
    for (cpu, wall) in sample {
        println!("{cpu} {wall}");
    }
}
