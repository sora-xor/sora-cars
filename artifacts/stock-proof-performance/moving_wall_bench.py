"""Paired eight-driver prover wall-time benchmark. Use plan, build, compare, and audit in order."""

import argparse
import ctypes
from datetime import datetime, timezone
import hashlib
import itertools
import json
import math
import os
from pathlib import Path
import platform
import re
import shutil
from statistics import median
import subprocess
import sys
import tempfile

from commitment_bench import HERE, TOOLCHAIN, check, collect, parse, read, sha, write


PIN = 'b96fa159fced424a8d989529ddcef5823b8ddd39'
PRIOR = HERE / 'main-logup-results.json'
PRIOR_SHA = '10fe94a5c899c36acb4c5706e064e80440811fae5620073d97c5f0ff1081ba45'
WORKLOAD = ['NeonTokyo', '8', '55', '42']
LABELS = ('baseline', 'candidate')
ENGINE = 'crates/iroha_execution_stark'
RACE_SOURCE = f'{ENGINE}/examples/race_bench.rs'
PROFILE = 'crates/iroha_core_privacy/src/execution_proofs'
SOURCE_SCOPE = ['Cargo.lock', 'Cargo.toml', ENGINE, f'{PROFILE}/proof.rs', f'{PROFILE}/proof_tests.rs']
EMPTY_SHA = hashlib.sha256(b'').hexdigest()
BACKEND = re.compile(r'commitment backend (main|logup)=(cpu|metal)')
# The index is drawn once from the 20 balanced orders. Seed and complete resulting order
# are saved before proving. Sorting by SHA-256 gives reproducible ordering across Python versions.
SEED = 'stock-eight-moving-wall-20261203-v1'


def prior():
    check(sha(PRIOR), PRIOR_SHA, 'previous evidence')
    result = read(PRIOR)
    check(result['integration']['revision'], PIN, 'integrated revision')
    return result


def design(seed):
    indices = sorted(range(6), key=lambda i: hashlib.sha256(f'{seed}:{i}'.encode()).digest())
    return {
        'seed': seed,
        'pairs': [list(LABELS if i in indices[:3] else LABELS[::-1]) for i in range(6)],
        'rayon_threads': 4,
        'arguments': WORKLOAD,
        'primary_metric': 'prove_wall_s',
        'assignment': 'Rank the six pair indices by SHA-256(seed:index), start the first three ranks baseline-first.',
        'analysis': (
            'Geometric mean of candidate/baseline wall ratios. One-sided exact randomization test over all '
            '20 balanced pair orders, using the log-ratio statistic. No load-based exclusion.'
        ),
    }


def save_plan(args):
    with args.out.open('x', encoding='utf-8', newline='\n') as file:
        json.dump(design(args.seed), file, indent=2)
        file.write('\n')


def output_name():
    return 'race_bench.exe' if os.name == 'nt' else 'race_bench'


def git(tree, *args, env=None):
    return subprocess.check_output(['git', '-C', str(tree), *args], env=env)


def source_snapshot(tree):
    """Capture tracked and new native files without changing the checkout's index or objects."""
    objects = git(tree, 'rev-parse', '--path-format=absolute', '--git-path', 'objects').decode().strip()
    with tempfile.TemporaryDirectory() as tmp:
        scratch = Path(tmp)
        temporary_objects = scratch / 'objects'
        temporary_objects.mkdir()
        alternates = [objects]
        if os.environ.get('GIT_ALTERNATE_OBJECT_DIRECTORIES'):
            alternates.append(os.environ['GIT_ALTERNATE_OBJECT_DIRECTORIES'])
        env = {
            **os.environ,
            'GIT_INDEX_FILE': str(scratch / 'index'),
            'GIT_OBJECT_DIRECTORY': str(temporary_objects),
            'GIT_ALTERNATE_OBJECT_DIRECTORIES': os.pathsep.join(alternates),
        }
        git(tree, 'read-tree', PIN, env=env)
        git(tree, 'add', '--all', '--', *SOURCE_SCOPE, env=env)
        patch = git(
            tree, 'diff', '--cached', '--binary', '--full-index', '--no-color', '--no-ext-diff',
            '--no-textconv', '--no-renames', '--diff-algorithm=myers', '--src-prefix=a/',
            '--dst-prefix=b/', PIN, '--', *SOURCE_SCOPE, env=env,
        )
        paths = git(tree, 'ls-files', '-z', '--', *SOURCE_SCOPE, env=env).split(b'\0')
        sources = {os.fsdecode(name): sha(tree / os.fsdecode(name)) for name in paths if name}
    return patch, sources


def build(args):
    tree, dest = args.iroha.resolve(), args.out.resolve()
    head = git(tree, 'rev-parse', 'HEAD').decode().strip()
    subprocess.run(['git', '-C', str(tree), 'merge-base', '--is-ancestor', PIN, head], check=True)
    patch, sources = source_snapshot(tree)
    check(sources[RACE_SOURCE], prior()['builds']['candidate']['race_source_sha256'], 'benchmark source')
    if args.baseline:
        check(head, PIN, 'baseline revision')
        check(patch, b'', 'baseline native sources')
    dest.mkdir(parents=True)
    (dest / 'native.patch').write_bytes(patch)
    env = {**os.environ, 'RUSTUP_TOOLCHAIN': TOOLCHAIN}
    if shutil.which('cargo-iroha-fast'):
        wrapper = ['cargo', '+' + TOOLCHAIN, 'iroha-fast']
    else:
        wrapper = [str(tree / 'scripts/cargo_fast.sh')]
    target = args.target_dir.resolve() if args.target_dir else tree / 'target'
    command = [
        *wrapper, '--target-dir', str(target), '--', 'build', '--locked', '--release', '-p',
        'iroha_execution_stark', '--example', 'race_bench', '--message-format=json-render-diagnostics',
    ]
    log_path = dest / 'cargo.log'
    with log_path.open('w', encoding='utf-8') as log:
        subprocess.run(command, cwd=tree, env=env, stdout=log, stderr=subprocess.STDOUT, check=True)
    events = [json.loads(line) for line in log_path.read_text(encoding='utf-8').splitlines() if line.startswith('{')]
    check(events[-1], {'reason': 'build-finished', 'success': True}, 'Cargo release build')
    binary = next(e for e in events if e.get('executable') and e['target']['name'] == 'race_bench')
    check(binary['profile']['opt_level'], '3', 'release optimization level')
    check(source_snapshot(tree), (patch, sources), 'native source snapshot across build')
    check(git(tree, 'rev-parse', 'HEAD').decode().strip(), head, 'native revision across build')
    copied = dest / output_name()
    shutil.copy2(binary['executable'], copied)
    write(dest / 'build.json', {
        'revision': head,
        'baseline_revision': PIN,
        'clean_baseline': args.baseline,
        'source_scope': SOURCE_SCOPE,
        'sources_sha256': sources,
        'native_patch_sha256': sha(dest / 'native.patch'),
        'binary_sha256': {'race_bench': sha(copied)},
        'compiler': subprocess.check_output(['rustc', '+' + TOOLCHAIN, '-Vv'], text=True).strip(),
        'race_source_sha256': sources[RACE_SOURCE],
        'cargo_cmd': command,
        'cargo_log_sha256': sha(log_path),
    })


def validate_build(record, baseline, archived, patch_hash=None):
    if not record['compiler'].startswith('rustc 1.99.1 '):
        raise ValueError('Rust 1.99.1 release builds required')
    check(record['race_source_sha256'], archived['builds']['candidate']['race_source_sha256'], 'benchmark source')
    executable_hash = record['binary_sha256']['race_bench']
    if not re.fullmatch(r'[0-9a-f]{64}', executable_hash):
        raise ValueError('Invalid binary SHA-256')
    if baseline:
        check(record['revision'], PIN, 'baseline revision')
        if executable_hash == archived['integration']['binary_sha256']['race_bench']:
            return  # Published baseline predates this build manifest format.
        check(record['clean_baseline'], True, 'independently rebuilt baseline')
        check(record['native_patch_sha256'], EMPTY_SHA, 'independent baseline patch')
    else:
        check(record['clean_baseline'], False, 'candidate build')
        check(record['native_patch_sha256'], patch_hash, 'candidate native patch')
    check(record['baseline_revision'], PIN, 'build base')
    check(record['source_scope'], SOURCE_SCOPE, 'build source scope')
    sources = record['sources_sha256']
    for name in (RACE_SOURCE, f'{ENGINE}/Cargo.toml', *(path for path in SOURCE_SCOPE if path != ENGINE)):
        if name not in sources:
            raise ValueError(f'Build source inventory is missing {name}')
    for name, digest in sources.items():
        if not re.fullmatch(r'[0-9a-f]{64}', digest):
            raise ValueError(f'Invalid source SHA-256 for {name}')
    check(sources[RACE_SOURCE], record['race_source_sha256'], 'race source inventory')


def build_info(directory, baseline, archived):
    record = read(directory / 'build.json')
    binary = directory / output_name()
    check(sha(binary), record['binary_sha256']['race_bench'], 'binary SHA-256')
    if baseline and record['binary_sha256']['race_bench'] == archived['integration']['binary_sha256']['race_bench']:
        validate_build(record, True, archived)
    else:
        patch_hash = sha(directory / 'native.patch')
        check(record['native_patch_sha256'], patch_hash, 'build patch file')
        check(record['cargo_log_sha256'], sha(directory / 'cargo.log'), 'original Cargo build log')
        validate_build(record, baseline, archived, patch_hash)
    return binary, record


def cpu_ticks():
    if sys.platform.startswith('linux'):
        fields = Path('/proc/stat').read_text().splitlines()[0].split()
        user, nice, kernel, idle, wait, irq, softirq, steal = map(int, fields[1:9])
        return [user + nice, kernel + irq + softirq + steal, idle + wait]
    if sys.platform == 'darwin':
        mach = ctypes.CDLL('/usr/lib/libSystem.B.dylib')
        ticks = (ctypes.c_uint32 * 4)()
        length = ctypes.c_uint32(4)
        host = mach.mach_host_self()
        try:
            if mach.host_statistics(host, 3, ticks, ctypes.byref(length)) == 0 and length.value == 4:
                return [ticks[0], ticks[1], ticks[2], ticks[3]]  # user, system, idle, nice
        finally:
            task = ctypes.c_uint32.in_dll(mach, 'mach_task_self_').value
            mach.mach_port_deallocate(task, host)
    return None


def telemetry():
    return {
        'utc': datetime.now(timezone.utc).isoformat(),
        'loadavg_1m_5m_15m': list(os.getloadavg()) if hasattr(os, 'getloadavg') else None,
        'logical_cpus': os.cpu_count(),
        'system_cpu_ticks': cpu_ticks(),
    }


def utilization(start, end, system):
    a, b = start['system_cpu_ticks'], end['system_cpu_ticks']
    if a is None or b is None:
        return None
    ticks = [(y - x) % (1 << 32) if system == 'darwin' else y - x for x, y in zip(a, b)]
    total = sum(ticks)
    return (1 - ticks[2] / total) if total > 0 and min(ticks) >= 0 else None


def commitment_backends(log, variant):
    lines = [line for line in log.splitlines() if line.startswith('commitment backend')]
    if variant == 'baseline':
        check(lines, [], 'pinned CPU baseline diagnostics')
        return {'main': 'cpu', 'logup': 'cpu'}
    matches = [BACKEND.fullmatch(line) for line in lines]
    if not all(matches) or [m[1] for m in matches] != ['main', 'logup']:
        raise ValueError(f'Expected one backend diagnostic for main and logup, found {lines}')
    return {m[1]: m[2] for m in matches}


def check_backends(backends, variant, require_metal):
    check(set(backends), {'main', 'logup'}, 'recorded commitment stages')
    if variant == 'baseline':
        check(backends, {'main': 'cpu', 'logup': 'cpu'}, 'pinned baseline commitment path')
    elif require_metal:
        check(backends, {'main': 'metal', 'logup': 'metal'}, 'required candidate Metal path')
    elif any(value not in {'cpu', 'metal'} for value in backends.values()):
        raise ValueError(f'Unknown commitment backend: {backends}')


def analyze(rows):
    check(len(rows), 12, 'six complete pairs')
    ratios, log_durations = [], []
    for first, second in zip(rows[::2], rows[1::2]):
        pair = {row['variant']: row['prove_wall_s'] for row in (first, second)}
        if any(not math.isfinite(value) or value <= 0 for value in pair.values()):
            raise ValueError('Proving durations must be finite and positive')
        ratios.append(pair['candidate'] / pair['baseline'])
        log_durations.append(math.log(second['prove_wall_s']) - math.log(first['prove_wall_s']))
    observed = sum(map(math.log, ratios)) / len(ratios)
    assignments = list(itertools.combinations(range(6), 3))
    scores = [
        sum(value if i in baseline_first else -value for i, value in enumerate(log_durations)) / 6
        for baseline_first in assignments
    ]
    ratio = math.exp(observed)
    return {
        'paired_candidate_over_baseline': ratios,
        'geometric_mean_ratio': ratio,
        'percent_wall_reduction': 100 * (1 - ratio),
        'pairs_faster': sum(value < 1 for value in ratios),
        'one_sided_exact_randomization_p': sum(score <= observed + 1e-12 for score in scores) / len(scores),
        'median_prove_wall_s': {
            label: median(row['prove_wall_s'] for row in rows if row['variant'] == label) for label in LABELS
        },
        'median_prove_phase_cpu_s': {
            label: median(row['prove_phase_cpu_s'] for row in rows if row['variant'] == label) for label in LABELS
        },
    }


def frozen_plan(path):
    plan = read(path)
    check(plan, design(plan['seed']), 'six-pair randomized design')
    canonical = (json.dumps(plan, indent=2) + '\n').encode('utf-8')
    check(path.read_bytes(), canonical, 'frozen plan serialization')
    return plan


def require_metal_host(system, machine):
    if system != 'darwin' or machine.lower() not in {'arm64', 'aarch64'}:
        raise ValueError('The required Metal study runs on Apple silicon macOS')


def audit(report, plan_path, patch_path, logs=None, require_metal=False):
    archive = prior()
    archived = archive['workloads']['8']
    plan = frozen_plan(plan_path)
    check(report['plan'], plan, 'external frozen plan')
    check(report['plan_sha256'], sha(plan_path), 'frozen plan hash')
    check(report['prior_evidence_sha256'], PRIOR_SHA, 'prior report')
    check(report['fixture'], archived['fixture'], 'canonical fixture')
    check(report['archived_proof'], archived['archived_proof'], 'archived proof identity')
    check(report['candidate_patch_sha256'], sha(patch_path), 'external candidate native patch')
    builds = report['builds']
    validate_build(builds['baseline'], True, archive)
    validate_build(builds['candidate'], False, archive, report['candidate_patch_sha256'])
    check(builds['baseline']['compiler'], builds['candidate']['compiler'], 'identical compiler and target')
    if require_metal:
        check(report['require_metal'], True, 'required Metal comparison')
        if logs is None:
            raise ValueError('Replaying a required Metal measurement needs the original --logs directory')
    if report['require_metal']:
        require_metal_host(report['platform'], report['machine'])
    rows = report['runs']
    check(len(rows), 2 * len(plan['pairs']), 'six complete pairs')
    for i, row in enumerate(rows):
        pair, position = divmod(i, 2)
        variant = plan['pairs'][pair][position]
        check((row['pair'], row['variant']), (pair + 1, variant), 'predeclared pair order')
        check(row['proof_blake3'], archived['archived_proof']['blake3'], 'archived proof BLAKE3')
        check(row['proof_bytes'], archived['archived_proof']['length'], 'archived proof length')
        check_backends(row['commitment_backends'], variant, report['require_metal'])
        busy = utilization(row['host_before'], row['host_after'], report['platform'])
        check(row['host_busy_fraction'], busy, 'host busy fraction')
        if logs is not None:
            path = logs / f'{pair + 1}-{variant}.log'
            check(sha(path), row['log_sha256'], 'log identity')
            contents = path.read_text(encoding='utf-8')
            check(row['commitment_backends'], commitment_backends(contents, variant), 'executed backends')
            for field, value in parse(contents, '8', archived).items():
                check(row[field], value, field)
    check(report['analysis'], analyze(rows), 'paired analysis')


def compare(args):
    archive = prior()
    plan = frozen_plan(args.plan)
    if args.require_metal:
        require_metal_host(sys.platform, platform.machine())
    builds = {v: build_info(getattr(args, v), v == 'baseline', archive) for v in LABELS}
    check(builds['baseline'][1]['compiler'], builds['candidate'][1]['compiler'], 'identical compiler and target')
    logs = args.out.with_suffix('.logs')
    if args.out.exists():
        raise ValueError(f'Result already exists: {args.out}')
    logs.mkdir(parents=True)
    archived = archive['workloads']['8']
    proof = archived['archived_proof']
    patch = args.candidate / 'native.patch'
    report = {
        'plan': plan,
        'plan_sha256': sha(args.plan),
        'prior_evidence_sha256': PRIOR_SHA,
        'fixture': archived['fixture'],
        'archived_proof': proof,
        'platform': sys.platform,
        'machine': platform.machine(),
        'require_metal': args.require_metal,
        'candidate_patch_sha256': sha(patch),
        'builds': {k: v[1] for k, v in builds.items()},
        'runs': [],
    }
    for pair, labels in enumerate(plan['pairs'], 1):
        for variant in labels:
            log = logs / f'{pair}-{variant}.log'
            before = telemetry()
            counters = collect([builds[variant][0], *WORKLOAD], log)
            after = telemetry()
            contents = log.read_text(encoding='utf-8')
            row = parse(contents, '8', archived)
            backends = commitment_backends(contents, variant)
            check_backends(backends, variant, args.require_metal)
            report['runs'].append({
                'pair': pair,
                'variant': variant,
                'host_before': before,
                'host_after': after,
                'host_busy_fraction': utilization(before, after, sys.platform),
                'log_sha256': sha(log),
                'proof_blake3': proof['blake3'],
                'proof_bytes': proof['length'],
                'commitment_backends': backends,
                **counters,
                **row,
            })
            print(f'{pair} {variant} {row["prove_wall_s"]:.3f} s {backends}', flush=True)
    report['analysis'] = analyze(report['runs'])
    audit(report, args.plan, patch, logs, args.require_metal)
    write(args.out, report)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest='cmd', required=True)
    plan = commands.add_parser('plan', help='Freeze three baseline-first and three candidate-first pairs')
    plan.add_argument('out', type=Path)
    plan.add_argument('--seed', default=SEED)
    plan.set_defaults(run=save_plan)
    make = commands.add_parser('build', help='Build and freeze only the release race_bench example')
    make.add_argument('--iroha', type=Path, required=True)
    make.add_argument('--out', type=Path, required=True)
    make.add_argument('--target-dir', type=Path)
    make.add_argument('--baseline', action='store_true', help='Require the unmodified pinned baseline for independent reproduction')
    make.set_defaults(run=build)
    compare_parser = commands.add_parser('compare', help='Run all six predeclared pairs')
    compare_parser.add_argument('--baseline', type=Path, required=True)
    compare_parser.add_argument('--candidate', type=Path, required=True)
    compare_parser.add_argument('--plan', type=Path, required=True)
    compare_parser.add_argument('--out', type=Path, required=True)
    compare_parser.add_argument('--require-metal', action='store_true', help='Require main and LogUp to use Metal on Apple silicon')
    compare_parser.set_defaults(run=compare)
    replay = commands.add_parser('audit', help='Recalculate matched estimates and optionally replay original logs')
    replay.add_argument('results', type=Path)
    replay.add_argument('--plan', type=Path, required=True, help='Original frozen plan')
    replay.add_argument('--patch', type=Path, required=True, help='Exact native.patch of the measured candidate')
    replay.add_argument('--logs', type=Path, help='Original per-run logs')
    replay.add_argument('--require-metal', action='store_true', help='Validate published Metal measurements from the original logs')
    replay.set_defaults(run=lambda args: audit(read(args.results), args.plan, args.patch, args.logs, args.require_metal))
    args = parser.parse_args()
    args.run(args)


if __name__ == '__main__':
    main()
