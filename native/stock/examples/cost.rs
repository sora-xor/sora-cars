//! CPU for the entire replay verification path on public test vectors.
//! Records are local fixtures. Use the pinned CLI to check external records.
#[cfg(unix)]
fn main() {
    use rustix::time::{ClockId, clock_gettime};
    use std::{fs::read, hint::black_box, path::PathBuf, time::Instant};
    let root = PathBuf::from(std::env::args_os().nth(1).expect("fixture directory"));
    let record = read(root.join("record.bin")).unwrap();
    let envelope = read(root.join("envelope.bin")).unwrap();
    let outcome = read(root.join("outcome.bin")).unwrap();
    let run = || {
        stock_replay::verify(
            black_box(&record),
            black_box(&envelope),
            black_box(&outcome),
        )
        .unwrap()
    };
    let expected = run();
    let cpu = || {
        let t = clock_gettime(ClockId::ProcessCPUTime);
        t.tv_sec * 1_000_000_000 + t.tv_nsec as i64
    };
    let mut samples = Vec::new();
    let start = Instant::now();
    for _ in 0..11 {
        let t = cpu();
        let checked = black_box(run());
        samples.push(cpu() - t);
        assert_eq!(checked.statement, expected.statement);
    }
    samples.sort_unstable();
    println!(
        "11 checks, median CPU {:.3} ms, total wall {:.3} s, {} record bytes, {} envelope bytes, {} outcome bytes",
        samples[5] as f64 / 1e6,
        start.elapsed().as_secs_f64(),
        record.len(),
        envelope.len(),
        outcome.len()
    );
}
#[cfg(not(unix))]
fn main() {
    panic!("CPU measurement requires a POSIX process clock");
}
