"""Compare two native race_bench builds on the same full-length Stock replay."""

import argparse
import json
import os
from pathlib import Path
import re
from statistics import median
import subprocess
import sys


PROVER_PHASES = (
    "witness", "main commit (LDE+Merkle)", "logup columns", "logup commit (LDE+Merkle)",
    "constraint evaluation", "quotient commit", "out-of-domain evaluations",
    "DEEP composition", "FRI commit", "grinding", "openings",
)


def measure(binary, threads, players, mac_resources):
    command = [binary, "NeonTokyo", str(players), "55", "42"]
    if mac_resources:
        command = ["/usr/bin/time", "-l", *command]
    run = subprocess.run(
        command,
        env={**os.environ, "RAYON_NUM_THREADS": str(threads), "IROHA_EXECUTION_STARK_TIMINGS": "1"},
        stdout=subprocess.PIPE, text=True, stderr=subprocess.PIPE,
    )
    if run.returncode:
        raise RuntimeError(f"{binary} failed\n{run.stdout}\n{run.stderr}")
    result = re.search(
        r"^prove ([\d.]+) s \(prove only\), verify ([\d.]+) ms, proof (\d+) bytes, proof blake3 ([0-9a-f]{64})$",
        run.stdout, re.M,
    )
    measurements = re.findall(
        r"^  (.+?)\s+wall\s+[\d.]+ s\s+cpu\s+([\d.]+) s", run.stderr, re.M,
    )
    if not result or tuple(name for name, _ in measurements) != PROVER_PHASES:
        raise ValueError(f"Incomplete race_bench output from {binary}")
    phases = {name: float(cpu) for name, cpu in measurements}
    identity = {}
    for prefix in ["args ", "rayon threads ", "circuit id ", "replay ", "params "]:
        identity[prefix.strip()] = next(line.removeprefix(prefix) for line in run.stdout.splitlines() if line.startswith(prefix))
    prove, verify, size, digest = result.groups()
    identity.update(proof_bytes=int(size), proof_blake3=digest)
    measurement = {
        "prove_wall_s": float(prove), "verify_wall_ms": float(verify),
        "prove_phase_cpu_s": round(sum(phases.values()), 3), "phase_cpu_s": phases,
    }
    if mac_resources:
        for key, label in (("peak_rss_bytes", "maximum resident set size"),
                           ("instructions", "instructions retired")):
            match = re.search(rf"^\s*(\d+)\s+{label}\s*$", run.stderr, re.M)
            if match is None:
                raise ValueError(f"Missing {label} from /usr/bin/time")
            measurement[key] = int(match[1])
    return identity, measurement


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("baseline", type=Path)
    parser.add_argument("candidate", type=Path)
    parser.add_argument("--pairs", type=int, default=5)
    parser.add_argument("--threads", type=int, default=4)
    parser.add_argument("--players", type=int, choices=range(1, 9), default=2)
    parser.add_argument("--mac-resources", action="store_true",
                        help="Record peak process RSS and retired instructions with macOS time -l")
    args = parser.parse_args()
    if min(args.pairs, args.threads) < 1:
        parser.error("pairs and threads must both be positive")
    if args.mac_resources and sys.platform != "darwin":
        parser.error("--mac-resources requires macOS")
    binaries = {"baseline": args.baseline.resolve(), "candidate": args.candidate.resolve()}
    records = []
    reference = None
    for pair in range(args.pairs):
        for variant in (("baseline", "candidate") if pair % 2 == 0 else ("candidate", "baseline")):
            identity, measurement = measure(binaries[variant], args.threads, args.players, args.mac_resources)
            if reference is None:
                reference = identity
            if identity != reference:
                raise ValueError(f"{variant} changed the benchmark inputs, parameters or proof: {identity}")
            records.append({"pair": pair + 1, "variant": variant, **measurement})
    metrics = ["prove_wall_s", "prove_phase_cpu_s", "verify_wall_ms"]
    if args.mac_resources:
        metrics.extend(["peak_rss_bytes", "instructions"])
    medians = {
        variant: {key: median(r[key] for r in records if r["variant"] == variant)
                  for key in metrics}
        for variant in binaries
    }
    print(json.dumps({"fixture": reference, "medians": medians, "runs": records}, indent=2))


if __name__ == "__main__":
    main()
