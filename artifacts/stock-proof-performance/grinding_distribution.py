"""Generate independent Stock grinding vectors and compare two Rust benchmark executables."""

import argparse
import hashlib
from itertools import count
import json
import os
from pathlib import Path
import re
from statistics import median
import struct
import subprocess


PROTOCOL = b"stock-grind-distribution-v1"
SUITE = b"iroha_execution_stark:blake2b-384:v1\0"
BITS = 20
CASES = 32
U64 = struct.Struct("<Q")
SAMPLE = re.compile(r"case (\d+) nonce (\d+) cpu_ns (\d+) wall_ns (\d+)")


def framed(*items):
    return SUITE + b"".join(U64.pack(len(item)) + item for item in items)


def state(previous, label, item):
    return hashlib.blake2b(framed(b"transcript state", previous, label, item), digest_size=48).digest()


def case_state(case):
    initial = state(bytes(48), b"protocol", PROTOCOL)
    return state(initial, b"case", U64.pack(case))


def minimum_nonce(case):
    current = case_state(case)
    # An eight-byte, little-endian nonce is the final framed item in every trial.
    prefix = framed(b"proof of work", current) + U64.pack(8)
    for nonce in count():
        digest = hashlib.blake2b(prefix + U64.pack(nonce), digest_size=48).digest()
        # The lowest 20 little-endian bits must be zero.
        if digest[:2] == b"\0\0" and digest[2] & 0x0F == 0:
            return {"case": case, "state": current.hex(), "minimum_nonce": nonce,
                    "pow_digest": digest.hex()}


def write_json(path, value):
    path.write_text(json.dumps(value, indent=2) + "\n")


def reference(args):
    cases = [minimum_nonce(case) for case in range(CASES)]
    attempts = sum(row["minimum_nonce"] + 1 for row in cases)
    write_json(args.output, {
        "protocol": PROTOCOL.decode(), "case_label": "case", "case_encoding": "little-endian u64",
        "grinding_bits": BITS, "nonce_evaluations": attempts, "cases": cases,
    })


def check_reference(vector):
    if (vector["protocol"], vector["case_label"], vector["case_encoding"], vector["grinding_bits"]) != (
        PROTOCOL.decode(), "case", "little-endian u64", BITS
    ) or len(vector["cases"]) != CASES:
        raise ValueError("Unexpected reference workload")
    for case, row in enumerate(vector["cases"]):
        current = case_state(case)
        message = framed(b"proof of work", current, U64.pack(row["minimum_nonce"]))
        digest = hashlib.blake2b(message, digest_size=48).digest()
        if (row["case"], row["state"], row["pow_digest"]) != (case, current.hex(), digest.hex()):
            raise ValueError(f"Invalid reference transcript or digest for case {case}")
        if int.from_bytes(digest[:8], "little") % (1 << BITS):
            raise ValueError(f"Reference nonce fails the grinding predicate for case {case}")
    if sum(row["minimum_nonce"] + 1 for row in vector["cases"]) != vector["nonce_evaluations"]:
        raise ValueError("Invalid total reference nonce count")


def parse(output, threads, vector):
    lines = output.splitlines()
    if len(lines) != CASES + 1 or lines[0] != f"threads {threads}":
        raise ValueError("Incomplete Rust workload or unexpected thread count")
    samples = []
    for case, (line, expected) in enumerate(zip(lines[1:], vector["cases"])):
        match = SAMPLE.fullmatch(line)
        if not match:
            raise ValueError(f"Unexpected output for case {case}")
        index, nonce, cpu, wall = map(int, match.groups())
        if index != case or nonce != expected["minimum_nonce"]:
            raise ValueError(f"Minimum nonce mismatch at case {case}")
        samples.append({"case": case, "nonce": nonce, "cpu_ns": cpu, "wall_ns": wall})
    cpu = sum(sample["cpu_ns"] for sample in samples)
    return {"samples": samples, "total_grinding_cpu_ns": cpu,
            "total_grinding_wall_ns": sum(sample["wall_ns"] for sample in samples),
            "cpu_ns_per_required_nonce": cpu / vector["nonce_evaluations"]}


def sha256(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def compare(args):
    if args.pairs < 1 or args.threads < 1:
        raise ValueError("Pair and thread counts must be positive")
    vector = json.loads(args.reference.read_text())
    check_reference(vector)
    exes = {"baseline": args.baseline.resolve(), "candidate": args.candidate.resolve()}
    env = {**os.environ, "RAYON_NUM_THREADS": str(args.threads)}
    runs = []
    for pair in range(args.pairs):
        order = list(exes) if pair % 2 == 0 else list(reversed(exes))
        for label in order:
            process = subprocess.run([exes[label]], env=env, capture_output=True, text=True)
            if process.returncode:
                raise RuntimeError(f"{label} exited {process.returncode}: {process.stderr}")
            runs.append({"pair": pair + 1, "variant": label, **parse(process.stdout, args.threads, vector)})
    metrics = ("total_grinding_cpu_ns", "total_grinding_wall_ns", "cpu_ns_per_required_nonce")
    medians = {}
    for label in exes:
        rows = [row for row in runs if row["variant"] == label]
        medians[label] = {key: median(row[key] for row in rows) for key in metrics}
    write_json(args.output, {
        "rayon_threads": args.threads, "binaries_sha256": {label: sha256(path) for label, path in exes.items()},
        "reference_sha256": sha256(args.reference), "required_nonce_count": vector["nonce_evaluations"],
        "reference_states": CASES, "grinding_bits": BITS, "runs": runs,
        "method": "Each sample times grind() alone in a fresh transcript. The pool starts before the first case. Each reported rate divides by the logical count of all candidates through the minimum, inclusive. Parallel implementations can evaluate additional nonces.",
        "medians": medians,
    })


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    generate = commands.add_parser("reference", help="Find all 32 minimum nonces using Python hashlib")
    generate.add_argument("output", type=Path)
    generate.set_defaults(run=reference)
    measure = commands.add_parser("compare", help="Measure both builds and validate each case")
    measure.add_argument("baseline", type=Path)
    measure.add_argument("candidate", type=Path)
    measure.add_argument("--reference", type=Path, required=True)
    measure.add_argument("--output", type=Path, required=True)
    measure.add_argument("--pairs", type=int, default=2)
    measure.add_argument("--threads", type=int, default=4)
    measure.set_defaults(run=compare)
    args = parser.parse_args()
    args.run(args)


if __name__ == "__main__":
    main()
