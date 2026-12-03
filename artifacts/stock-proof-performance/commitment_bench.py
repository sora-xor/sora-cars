"""Build, compare, or audit the Stock commitment benchmark. Python 3.9+, Git, Cargo, rustup."""

import argparse
import hashlib
import json
import math
import os
from pathlib import Path
import re
import shutil
from statistics import median
import subprocess
import sys
import time

from compare import PROVER_PHASES


HERE = Path(__file__).resolve().parent
PIN = 'de9ae2fce1a75f4b8c59f15b752c1afa5eb6b80e'
TOOLCHAIN = '1.99.1'
EVIDENCE = HERE / 'composition-results.json'
EVIDENCE_HASH = '3283259c942302c9a0bd63cdfce633c22e52abf152e78d38b3434557515db2fd'
PHASE = re.compile(r'^  (.+?)\s+wall\s+([\d.]+) s\s+cpu\s+([\d.]+) s', re.M)
MOVING = re.compile(r'^prove ([\d.]+) s \(prove only\), verify ([\d.]+) ms, proof (\d+) bytes, proof blake3 ([0-9a-f]{64})$', re.M)
RETAINED = re.compile(r'^prove cpu_ns (\d+) wall_ns (\d+), verified (\d+) identical proof bytes$', re.M)
TARGETS = {'main_commit': 'main commit (LDE+Merkle)', 'logup_commit': 'logup commit (LDE+Merkle)'}
VARIANTS = ('baseline', 'candidate')


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def check(actual, expected, name):
    if actual != expected:
        raise ValueError(f'{name} differs: {actual!r} != {expected!r}')


def read(path):
    return json.loads(path.read_text(encoding='utf-8'))


def write(path, value):
    path.write_text(json.dumps(value, indent=2, allow_nan=False) + '\n', encoding='utf-8')


def workloads(fixture):
    check(sha(EVIDENCE), EVIDENCE_HASH, 'previous study')
    data = read(EVIDENCE)['workloads']
    if fixture is not None:
        for name, expected in data['retained']['fixture'].items():
            check(sha(fixture / name), expected, name)
    return data


def exe(name):
    return name + ('.exe' if os.name == 'nt' else '')


def build(args):
    """Create isolated detached source trees, optionally reusing a caller-selected Cargo target."""
    workloads(args.fixture)
    root = args.out.resolve()
    root.mkdir(parents=True, exist_ok=True)
    for label in VARIANTS:
        if (root / label).exists() or (root / 'trees' / label).exists():
            raise ValueError(f'{root} already contains a {label} build; select a fresh output directory')
    (root / 'trees').mkdir(exist_ok=True)
    patch = args.patch.resolve(strict=True)
    for label in VARIANTS:
        tree, dest = root / 'trees' / label, root / label
        subprocess.run(['git', '-C', str(args.iroha), 'worktree', 'add', '--detach', str(tree), PIN], check=True)
        if label == 'candidate':
            subprocess.run(['git', 'apply', '--whitespace=error', str(patch)], cwd=tree, check=True)
        dest.mkdir()
        examples = tree / 'crates/iroha_execution_stark/examples'
        names = ['race_bench']
        env = dict(os.environ)
        if args.fixture is not None:
            names.append('checkpoint_bench')
            source = examples / 'checkpoint_bench.rs'
            with source.open('xb') as file:
                file.write((HERE / 'checkpoint_bench.rs').read_bytes())
            subprocess.run(['git', 'apply', str(HERE / 'checkpoint-phase-timings.patch')], cwd=tree, check=True)
            env['SORA_CHECKPOINT_CIRCUIT'] = str((args.fixture / 'checkpoint_circuit.rs').resolve())
        if args.target_dir is not None:
            env['CARGO_TARGET_DIR'] = str(args.target_dir.resolve())
        command = ['cargo', '+' + TOOLCHAIN, 'build', '--locked', '--release', '-p', 'iroha_execution_stark']
        for name in names:
            command.extend(['--example', name])
        log = dest / 'cargo.jsonl'
        with log.open('w', encoding='utf-8') as file:
            subprocess.run([*command, '--message-format=json-render-diagnostics'], stdout=file, env=env, cwd=tree, check=True)
        messages = [json.loads(line) for line in log.read_text(encoding='utf-8').splitlines()]
        check(messages[-1], {'reason': 'build-finished', 'success': True}, 'Cargo completion')
        for name in names:
            path = next(m['executable'] for m in messages if m['reason'] == 'compiler-artifact' and m['target']['name'] == name)
            shutil.copy2(path, dest / exe(name))
        write(dest / 'build.json', {
            'revision': PIN, 'compiler': subprocess.check_output(['rustc', '+' + TOOLCHAIN, '-Vv'], text=True).strip(),
            'candidate_patch_sha256': sha(patch) if label == 'candidate' else None,
            'example_sha256': {n: sha(examples / (n + '.rs')) for n in names},
            'binary_sha256': {n: sha(dest / exe(n)) for n in names}, 'cargo_log_sha256': sha(log),
        })


def parse(text, key, archived):
    phases = PHASE.findall(text)
    check(tuple(p[0] for p in phases), PROVER_PHASES, 'per-call proving phases')
    result = {'phase': {name: {'wall_s': float(w), 'cpu_s': float(c)} for name, w, c in phases}}
    if key == 'retained':
        match = RETAINED.search(text)
        if not match:
            raise ValueError('Missing checkpoint proof byte comparison or verification')
        check(int(match[3]), archived['archived_proof']['length'], 'checkpoint bytes')
        result.update(prove_cpu_s=int(match[1]) / 1e9, prove_wall_s=int(match[2]) / 1e9)
    else:
        fixture = archived['fixture']
        for name in ('args', 'rayon threads', 'circuit id', 'replay', 'params'):
            lines = [s for s in text.splitlines() if s.startswith(name + ' ')]
            check(lines, [name + ' ' + fixture[name]], name)
        match = MOVING.search(text)
        if not match:
            raise ValueError('Missing verified moving proof')
        check((int(match[3]), match[4]), (fixture['proof_bytes'], fixture['proof_blake3']), 'moving proof bytes and BLAKE3')
        result.update(prove_wall_s=float(match[1]), verify_wall_ms=float(match[2]))
    result.update(derived(result))
    return result


def derived(row):
    phases = row['phase']
    values = {'prove_phase_cpu_s': round(sum(p['cpu_s'] for p in phases.values()), 3)}
    for unit in ('cpu_s', 'wall_s'):
        for name, phase in TARGETS.items():
            values[f'{name}_{unit}'] = phases[phase][unit]
        values[f'trace_commit_{unit}'] = round(sum(phases[p][unit] for p in TARGETS.values()), 3)
    return values


def order(key, pair):
    return VARIANTS[::-1] if ((pair % 2 == 0) != (key == 'retained')) else VARIANTS


def collect(command, log):
    env = {**os.environ, 'RAYON_NUM_THREADS': '4', 'IROHA_EXECUTION_STARK_TIMINGS': '1'}
    cpu = rss = None
    with log.open('x', encoding='utf-8') as stream:
        start = time.monotonic()
        with subprocess.Popen(command, stdout=stream, stderr=subprocess.STDOUT, env=env) as child:
            if hasattr(os, 'wait4'):
                _, status, usage = os.wait4(child.pid, 0)
                child.returncode = os.waitstatus_to_exitcode(status)
                cpu = usage.ru_utime + usage.ru_stime
                scale = {'darwin': 1, 'linux': 1024}.get(sys.platform)
                if scale is not None and usage.ru_maxrss > 0:
                    rss = int(usage.ru_maxrss * scale)
            else:
                child.wait()
            elapsed = time.monotonic() - start
            if child.returncode:
                raise RuntimeError(f'{command[0]} exited {child.returncode}; see {log}')
    return {'process_cpu_s': cpu, 'process_wall_s': elapsed, 'process_max_rss_bytes': rss}


def summaries(rows, metrics):
    medians = {}
    for label in VARIANTS:
        medians[label] = {}
        variant = [r for r in rows if r['variant'] == label]
        for key in metrics:
            values = [r[key] for r in variant]
            medians[label][key] = median(values) if None not in values else None
    changes = []
    for i in range(0, len(rows), 2):
        pair = {r['variant']: r for r in rows[i:i + 2]}
        delta = {}
        for k in metrics:
            a, b = pair['baseline'][k], pair['candidate'][k]
            delta[k] = 100 * (b / a - 1) if a and b is not None else None
        changes.append({'pair': i // 2 + 1, 'percent_change': delta})
    return medians, changes


def validated_builds(root, keys):
    data = {v: read(root / v / 'build.json') for v in VARIANTS}
    for name in ('compiler', 'example_sha256'):
        check(data['baseline'][name], data['candidate'][name], name)
    for label, manifest in data.items():
        check(manifest['revision'], PIN, label + ' Iroha pin')
        if not manifest['compiler'].startswith('rustc 1.99.1 '):
            raise ValueError('Unexpected Rust compiler')
        for key in keys:
            name = 'checkpoint_bench' if key == 'retained' else 'race_bench'
            check(sha(root / label / exe(name)), manifest['binary_sha256'][name], name)
    return data


def compare(args):
    if args.out.exists():
        raise ValueError(f'Result file already exists: {args.out}')
    if args.pairs < 1:
        raise ValueError('Use at least one pair')
    archived = workloads(args.fixture)
    keys = ['8', '2'] + (['retained'] if args.fixture is not None else [])
    builds = validated_builds(args.build, keys)
    logs = args.out.with_suffix('.logs')
    logs.mkdir(parents=True)
    result = {'iroha_revision': PIN, 'baseline_evidence_sha256': EVIDENCE_HASH,
              'builds': builds, 'workloads': {}}
    for key in keys:
        name = 'checkpoint_bench' if key == 'retained' else 'race_bench'
        argv = ['prove', str(args.fixture.resolve())] if key == 'retained' else ['NeonTokyo', key, '55', '42']
        rows = []
        for pair in range(1, args.pairs + 1):
            for variant in order(key, pair):
                log = logs / f'{key}-{pair}-{variant}.log'
                counters = collect([args.build / variant / exe(name), *argv], log)
                row = parse(log.read_text(encoding='utf-8'), key, archived[key])
                rows.append({'pair': pair, 'variant': variant, **row, **counters})
        metrics = [*derived(rows[0]), 'prove_wall_s', 'process_cpu_s', 'process_wall_s', 'process_max_rss_bytes']
        if key == 'retained':
            metrics.append('prove_cpu_s')
        medians, pairs = summaries(rows, metrics)
        result['workloads'][key] = {
            'fixture': archived[key]['fixture'], 'archived_proof': archived[key]['archived_proof'], 'threads': 4,
            'binary_sha256': {k: b['binary_sha256'][name] for k, b in builds.items()},
            'runs': rows, 'medians': medians, 'paired_changes': pairs,
        }
    audit_result(result, archived)
    write(args.out, result)


def audit_result(report, archived, logs=None, builds=None):
    records = report['workloads']
    if not {'8', '2'} <= records.keys() <= archived.keys():
        raise ValueError('Expected both moving workloads and optionally the retained checkpoint')
    for key, data in records.items():
        for label in ('fixture', 'archived_proof'):
            check(data[label], archived[key][label], key + ' ' + label)
        check(data['threads'], 4, 'threads')
        if builds is not None:
            name = 'checkpoint_bench' if key == 'retained' else 'race_bench'
            check(data['binary_sha256'], {label: b['binary_sha256'][name] for label, b in builds.items()}, 'recorded binaries')
        rows = data['runs']
        if len(rows) < 2 or len(rows) % 2:
            raise ValueError('Incomplete paired runs')
        for i, row in enumerate(rows):
            pair = i // 2 + 1
            check((row['pair'], row['variant']), (pair, order(key, pair)[i % 2]), 'paired order')
            check(set(row['phase']), set(PROVER_PHASES), 'phase names')
            for phase in row['phase'].values():
                if not all(math.isfinite(phase[k]) and phase[k] >= 0 for k in ('cpu_s', 'wall_s')):
                    raise ValueError('Invalid phase measurement')
            for metric, expected in derived(row).items():
                check(row[metric], expected, metric)
            if logs is not None:
                filename = f'{key}-{pair}-{row["variant"]}.log'
                observed = parse((logs / filename).read_text(encoding='utf-8'), key, archived[key])
                for metric, value in observed.items():
                    check(row[metric], value, f'{filename} {metric}')
        metrics = data['medians']['baseline'].keys()
        required = {*derived(rows[0]), 'prove_wall_s', 'process_cpu_s', 'process_wall_s', 'process_max_rss_bytes'}
        if key == 'retained':
            required.add('prove_cpu_s')
        if not required <= metrics:
            raise ValueError('Missing proving or process medians')
        medians, changes = summaries(rows, metrics)
        check(data['medians'], medians, key + ' medians')
        check(data['paired_changes'], changes, key + ' paired changes')
        print(f'{key}: {len(rows)//2} verified pairs, prover CPU {medians["baseline"]["prove_phase_cpu_s"]:.3f} -> {medians["candidate"]["prove_phase_cpu_s"]:.3f} s')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    subs = parser.add_subparsers(dest='command', required=True)
    make = subs.add_parser('build', help='Build both Rust 1.99.1 release variants in detached worktrees')
    make.add_argument('--iroha', type=Path, required=True, help='Local Git checkout containing the pinned native revision')
    make.add_argument('--patch', type=Path, required=True, help='Candidate prover patch against the merged baseline')
    make.add_argument('--out', type=Path, required=True, help='Fresh build directory')
    make.add_argument('--fixture', type=Path, help='November qualification linux-engine archive; enables checkpoint benchmark')
    make.add_argument('--target-dir', type=Path, help='Existing release target directory to reuse sequentially')
    run = subs.add_parser('compare', help='Verify and time full races, keeping each process log beside the JSON output')
    run.add_argument('--build', type=Path, required=True)
    run.add_argument('--out', type=Path, required=True)
    run.add_argument('--fixture', type=Path, help='Same archived fixture used to build the checkpoint example')
    run.add_argument('--pairs', type=int, default=3)
    audit = subs.add_parser('audit', help='Check saved fixture identities, raw phase timings, medians and paired changes')
    audit.add_argument('results', type=Path)
    audit.add_argument('--logs', type=Path, help='Reparse each original process log and verify its proof identity and timings')
    audit.add_argument('--build', type=Path, help='Compare recorded identities to binaries produced by the build subcommand')
    audit.add_argument('--fixture', type=Path, help='Hash the supplied November checkpoint archive')
    args = parser.parse_args()
    if args.command == 'build':
        build(args)
    elif args.command == 'compare':
        compare(args)
    else:
        report = read(args.results)
        builds = validated_builds(args.build, report['workloads']) if args.build else None
        audit_result(report, workloads(args.fixture), args.logs, builds)


if __name__ == '__main__':
    main()
