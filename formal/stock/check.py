"""Check Stock's integer replay proofs and compare every register to native Rust."""
import io
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import tempfile


SOURCE = Path(__file__).resolve().parent
ROOT = SOURCE.parents[1]
BASE = ROOT / "artifacts/stock-staking-protocol-20261120"
MODULES = (
    "StockRows", "StockMotion", "StockTick", "StockEncoding", "StockWinners",
    "PayoutArithmetic", "StockExecution", "StockCutoff", "StockAwards", "StockFinality", "CheckReplay",
)


def run(cmd, cwd=ROOT, **kwargs):
    return subprocess.run(cmd, cwd=cwd, text=True, check=True, **kwargs)


def build_checker(work):
    version = run(["lean", "--version"], cwd=SOURCE, stdout=subprocess.PIPE).stdout.strip()
    if not version.startswith("Lean (version 4.30.0,"):
        raise RuntimeError(f"Use Lean 4.30.0 (found {version})")
    print(version, flush=True)
    env = {**os.environ, "LEAN_PATH": str(work)}
    shutil.copyfile(SOURCE / "lean-toolchain", work / "lean-toolchain")
    for mod in MODULES:
        filename = mod + ".lean"
        path = SOURCE / filename
        shutil.copyfile(path if path.exists() else BASE / filename, work / filename)
        run(["lean", "-j1", "-DwarningAsError=true", "-o", mod + ".olean", "-c", mod + ".c",
             filename], work, env=env)
    shutil.copyfile(SOURCE / "Audit.lean", work / "Audit.lean")
    run(["lean", "-j1", "-DwarningAsError=true", "Audit.lean"], work, env=env)
    checker = work / "check-replay"
    run(["leanc", "-O2", "-o", checker, *(m + ".c" for m in MODULES)], work, env=env)
    return checker


def build_probe(work):
    """Link the same locked library the Stock application uses."""
    build = run(["cargo", "build", "--locked", "--manifest-path", "native/stock/Cargo.toml",
                 "--lib", "--message-format=json-render-diagnostics"], stdout=subprocess.PIPE)
    messages = [json.loads(line) for line in build.stdout.splitlines()]
    library, = [Path(path) for m in messages if m["reason"] == "compiler-artifact"
                and m["target"]["name"] == "stock_replay"
                for path in m["filenames"] if path.endswith(".rlib")]
    probe = work / "trace"
    run(["rustc", "--edition=2024", "--extern", f"stock_replay={library}", "-L",
         f"dependency={library.parent / 'deps'}", SOURCE / "trace.rs", "-o", probe])
    return probe


def special(inputs, removals, winners):
    return dict(trackId=0, players=len(removals), inputs=inputs, checkpoints=[],
                dnfEvents=[dict(tick=t, slots=[i for i, x in enumerate(removals) if x == t])
                           for t in sorted(set(removals)) if t >= 0],
                result=dict(winners=winners))


def cases():
    grids = json.loads((ROOT / "tests/fixtures/native-race-v1.json").read_text())["fixtures"]
    if sorted((x["trackId"], x["players"]) for x in grids) != [
            (t, n) for t in range(3) for n in range(2, 9)]:
        raise ValueError("Expected all 21 native grids")
    generated = json.loads(run([ROOT / "node_modules/.bin/tsx", SOURCE / "moving.ts"],
                               stdout=subprocess.PIPE).stdout)
    moving = generated["races"]
    # Repeat the first natural finish with the winner removed at T versus T+6.
    first = moving[0]
    winner, = first["result"]["winners"]
    t = len(first["inputs"])
    edge_cases = [
        special(first["inputs"], [t if i == winner else -1 for i in range(2)], [1 - winner]),
        special(first["inputs"], [t+6 if i == winner else -1 for i in range(2)], [winner]),
        special([], [0, 0], []),
        special([[0, 0, 0]] * 8100, [-1, -1, -1], [0, 1]),
        special([[i % 64, (63-i) % 64] for i in range(66)], [-1, 66], [0]),
    ]
    return grids + moving + edge_cases, generated["distributions"]


def schedule(case):
    table = [-1] * case["players"]
    for event in case["dnfEvents"]:
        for slot in event["slots"]:
            if table[slot] != -1:
                raise ValueError("Duplicate removal")
            table[slot] = event["tick"]
    return table


def rust_input(fixtures):
    text = io.StringIO()
    for case in fixtures:
        print(case["trackId"], case["players"], len(case["inputs"]), *schedule(case), file=text)
        for frame in case["inputs"]:
            print(*frame, file=text)
    return text.getvalue()


def register_values(car):
    return [car["progress_mm"], car["lateral_mm"], car["speed_mm_per_tick"],
            car["lateral_velocity_mm_per_tick"], car["boost_energy"],
            int(car["finish_tick"] is not None), car["finish_tick"] or 0]


def units(amount, scale):
    if not re.fullmatch(r"(?:0|[1-9][0-9]*)(?:\.[0-9]+)?", amount):
        raise ValueError("Invalid decimal amount")
    whole, _, fraction = amount.partition(".")
    if len(fraction) > scale:
        raise ValueError("Excess decimal places")
    return int(whole + fraction.ljust(scale, "0"))


def write_payouts(text, distributions):
    expected = {(n, tuple(i for i in range(n) if mask & (1 << i)))
                for n in range(2, 9) for mask in range(1 << n)}
    checked = {key: set() for key in expected}
    print(len(distributions), file=text)
    for d in distributions:
        count, scale, winners = d["count"], d["scale"], d["winners"]
        if len(d["awards"]) != count or len(d["itemRecipients"]) != count:
            raise ValueError("Missing slot")
        stake = units(d["stake"], scale)
        checked[count, tuple(winners)].add((stake, scale))
        print(count, stake, units(d["pool"], scale), *(units(x, scale) for x in d["awards"]),
              *d["itemRecipients"], *winners, file=text)
    if any(len(v) != 4 for v in checked.values()):
        raise ValueError("Expected four stake and scale pairs for every winner subset")


def lean_input(fixtures, stdout, distributions):
    text = io.StringIO()
    rows = iter(stdout.splitlines())
    print(len(fixtures), file=text)
    for index, case in enumerate(fixtures):
        track = case["trackId"]
        count = case["players"]
        ticks = len(case["inputs"])
        print(track, count, ticks, *case["result"]["winners"], file=text)
        road = next(rows)
        if len(road.split()) != (1221, 1461, 1101)[track]:
            raise ValueError("Unexpected ROM length")
        print(road, file=text)
        removed = schedule(case)
        print(*removed, file=text)
        for frame in case["inputs"]:
            print(*frame, file=text)
        checkpoints = {entry["tick"]: entry["cars"] for entry in case["checkpoints"]}
        for tick in range(ticks + 1):
            row = next(rows)
            if tick in checkpoints:
                expected = []
                for slot, car in enumerate(checkpoints.pop(tick)):
                    expected.extend(register_values(car))
                    dnf = removed[slot] if 0 <= removed[slot] <= tick else None
                    if car["dnf_tick"] != dnf:
                        raise ValueError(f"Sidecar mismatch in fixture {index}, tick {tick}")
                if expected != list(map(int, row.split())):
                    raise ValueError(f"Register mismatch in fixture {index}, tick {tick}")
            print(row, file=text)
        if checkpoints:
            raise ValueError("Checkpoint beyond the terminal tick")
        if list(map(int, next(rows).split())) != case["result"]["winners"]:
            raise ValueError(f"Native winner mismatch in fixture {index}")
    if next(rows, None) is not None:
        raise ValueError("Unexpected native rows")
    write_payouts(text, distributions)
    return text.getvalue()


def main():
    with tempfile.TemporaryDirectory(prefix="stock-formal-") as scratch:
        work = Path(scratch)
        checker = build_checker(work)
        probe = build_probe(work)
        fixtures, distributions = cases()
        trace = run([probe], input=rust_input(fixtures), stdout=subprocess.PIPE)
        run([checker], input=lean_input(fixtures, trace.stdout, distributions))


if __name__ == "__main__":
    main()
