//! Run all 32 predeclared synthetic transcript states once.
use std::time::Instant;

use iroha_execution_stark::transcript::Transcript;
use rustix::time::{ClockId, clock_gettime};

fn cpu_ns() -> u128 {
    let now = clock_gettime(ClockId::ProcessCPUTime);
    now.tv_sec as u128 * 1_000_000_000 + now.tv_nsec as u128
}

fn main() {
    let threads = rayon::current_num_threads();
    println!("threads {threads}");
    for case in 0_u64..32 {
        let mut prover = Transcript::new(b"stock-grind-distribution-v1");
        prover.absorb(b"case", &case.to_le_bytes());
        let mut verifier = prover.clone();
        let wall = Instant::now();
        let cpu = cpu_ns();
        let nonce = prover.grind(20);
        let cpu_elapsed = cpu_ns() - cpu;
        let wall_elapsed = wall.elapsed().as_nanos();
        assert!(verifier.check_grind(20, nonce));
        assert_eq!(
            prover.challenge_fp4s(b"distribution-post-grind", 1),
            verifier.challenge_fp4s(b"distribution-post-grind", 1)
        );
        println!("case {case} nonce {nonce} cpu_ns {cpu_elapsed} wall_ns {wall_elapsed}");
    }
}
