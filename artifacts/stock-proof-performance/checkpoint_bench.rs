//! Reproduce the retained eight-driver Stock RaceV1 inner proof.
//! Usage: checkpoint_bench prove FIXTURE_DIR | checkpoint_bench verify FIXTURE_DIR [REPEATS]
//! SORA_CHECKPOINT_CIRCUIT must name the authenticated checkpoint_circuit.rs at build time.

use std::{env, error::Error, fs::File, io::Read, path::Path, time::Instant};

use iroha_execution_stark::circuit::{Constraint, Lin, PublicColumn, Quad, Var};
use iroha_execution_stark::games::race_v1 as race_circuit;
use iroha_execution_stark::{Circuit, Params, Proof, Statement, prove, verify};
use rustix::time::{ClockId, clock_gettime};

include!(env!("SORA_CHECKPOINT_CIRCUIT"));

type Result<T> = std::result::Result<T, Box<dyn Error>>;
const CARS: usize = 8;
const TICKS: usize = 8100;

fn pinned_file(directory: &Path, name: &str, length: usize, blake3_hex: &str) -> Result<Vec<u8>> {
    let mut bytes = Vec::with_capacity(length);
    File::open(directory.join(name))?
        .take(length as u64 + 1)
        .read_to_end(&mut bytes)?;
    if bytes.len() != length || blake3::hash(&bytes).to_hex().as_str() != blake3_hex {
        return Err(format!("Unexpected retained fixture: {name}").into());
    }
    Ok(bytes)
}

// Match the native fixture export, including unselected rows and padding.
fn check_public_export(statement: &Statement, public: &[Vec<i64>], retained: &[u8]) -> Result<()> {
    let mut expected = Vec::with_capacity(retained.len());
    for word in [0_u64, CARS as u64, TICKS as u64, public.len() as u64] {
        expected.extend_from_slice(&word.to_le_bytes());
    }
    for values in [&statement.initial, &statement.final_state]
        .into_iter()
        .chain(public)
    {
        expected.extend_from_slice(&(values.len() as u64).to_le_bytes());
        for value in values {
            expected.extend_from_slice(&value.to_le_bytes());
        }
    }
    if expected != retained {
        return Err("Idle replay or checkpoint columns differ from the retained export".into());
    }
    Ok(())
}

fn cpu_ns() -> u128 {
    let time = clock_gettime(ClockId::ProcessCPUTime);
    time.tv_sec as u128 * 1_000_000_000 + time.tv_nsec as u128
}

fn main() -> Result<()> {
    let args: Vec<_> = env::args_os().skip(1).collect();
    let usage =
        "usage: checkpoint_bench prove FIXTURE_DIR | checkpoint_bench verify FIXTURE_DIR [REPEATS]";
    let (directory, verify_repeats) = match args.as_slice() {
        [mode, dir] if mode == "prove" => (dir, None),
        [mode, dir] if mode == "verify" => (dir, Some(1)),
        [mode, dir, count] if mode == "verify" => {
            let n: usize = count.to_str().ok_or(usage)?.parse()?;
            if !(1..=1000).contains(&n) {
                return Err(usage.into());
            }
            (dir, Some(n))
        }
        _ => return Err(usage.into()),
    };
    let directory = Path::new(directory);
    let binding = pinned_file(
        directory,
        "binding.bin",
        944425,
        "317e5a3a25b418caa2f06d580838618c93e25562898bcf695462bbf512a8410c",
    )?;
    let retained_public = pinned_file(
        directory,
        "public.bin",
        6620888,
        "92128ece1a4d7292d4adbcd402c608383dac904128d0c1942484f610b4a37998",
    )?;
    let retained_proof = pinned_file(
        directory,
        "inner.stark",
        1775284,
        "1e8a7c4854307d9fe42de74905f4fff07519a2efda4cc676bef3de843de648f3",
    )?;

    let replay = race_circuit::Replay {
        track: race_circuit::Track::NeonTokyo,
        players: CARS,
        frames: vec![vec![0; CARS]; TICKS],
        dnf_events: Vec::new(),
    };
    let circuit = checkpoint_circuit(replay.track, CARS);
    let params = Params::standard();
    params.check_security(&circuit, 128.0)?;
    let states = race_circuit::register_states(&replay)?;
    let statement = Statement {
        steps: TICKS,
        initial: states[0].clone(),
        final_state: states[TICKS].clone(),
        checkpoint: None,
        binding,
    };
    let mut public = race_circuit::public_columns(&replay)?;
    let mut checkpoints = vec![vec![0; circuit.rows()]; 1 + circuit.registers.len()];
    for tick in (6..=TICKS).step_by(6) {
        checkpoints[0][tick] = 1;
        for (column, &register) in checkpoints[1..].iter_mut().zip(&states[tick]) {
            column[tick] = register;
        }
    }
    public.extend(checkpoints);
    check_public_export(&statement, &public, &retained_public)?;
    let proof = Proof::from_bytes_for_circuit(&retained_proof, &circuit)?;
    if proof.to_bytes() != retained_proof {
        return Err("Noncanonical retained proof".into());
    }

    if let Some(repeats) = verify_repeats {
        verify(&circuit, &params, &statement, &public, &proof)?;
        for index in 0..repeats {
            let wall = Instant::now();
            let cpu = cpu_ns();
            verify(&circuit, &params, &statement, &public, &proof)?;
            let cpu_elapsed = cpu_ns() - cpu;
            println!(
                "sample {index} cpu_ns {cpu_elapsed} wall_ns {}",
                wall.elapsed().as_nanos()
            );
        }
    } else {
        let wall = Instant::now();
        let cpu = cpu_ns();
        let fresh = prove(&circuit, &params, &statement, &public, &states)?;
        let cpu_elapsed = cpu_ns() - cpu;
        let wall_elapsed = wall.elapsed().as_nanos();
        if fresh.to_bytes() != retained_proof {
            return Err("Generated proof bytes differ from inner.stark".into());
        }
        verify(&circuit, &params, &statement, &public, &proof)?;
        println!(
            "prove cpu_ns {cpu_elapsed} wall_ns {wall_elapsed}, verified {} identical proof bytes",
            retained_proof.len()
        );
    }
    Ok(())
}
