"""python3 -B scripts/lib/memory_guard_test.py : the guard stops its own run, whole, and nothing else. Real processes, small budgets."""
import json, os, subprocess, sys, time, unittest
from concurrent.futures import ThreadPoolExecutor
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import memory_guard as m

PY = [sys.executable, '-I', '-c']
HOLD = 'import time\nx = bytearray({mb} << 20)\nfor i in range(0, len(x), 4096): x[i] = 1\ntime.sleep({s})'
# A parent that opens a child in its own session (as Playwright opens a browser) and then does what `then` says.
SPAWN = 'import subprocess, sys, time\np = subprocess.Popen([sys.executable, "-I", "-c", {kid!r}], start_new_session={own})\nprint(p.pid, flush=True)\n{then}'


def alive(pid): return m.process_info(pid) is not None


def run(command, budget=4, seconds=20, **options):
    lines = []
    return m.guard(command, budget, seconds, out=lines.append, stdout=options.pop('stdout', subprocess.DEVNULL), **options), lines


class Readings(unittest.TestCase):
    def test_a_finished_process_that_waits_to_be_reaped_is_not_a_reading(self):
        p = subprocess.Popen(['/bin/sleep', '30']); self.assertGreater(m.read_footprint(p.pid)[0], 0)
        p.kill(); time.sleep(.4)
        self.assertEqual(m.read_footprint(p.pid)[0], 0, 'the kernel answers with zero: this is what fooled the old guard')
        self.assertIsNone(m.process_info(p.pid)); p.wait()

    def test_the_budget_counts_what_a_child_in_its_own_session_holds(self):
        report, _ = run(PY + [SPAWN.format(kid=HOLD.format(mb=300, s=20), own=True, then='time.sleep(20)')], budget=.2)
        self.assertIn('over the budget', report['stopped']); self.assertEqual(report['code'], m.STOPPED)
        self.assertGreater(report['peakGB'], .2); self.assertEqual(report['leftBehind'], 0); self.assertLess(report['seconds'], 15)


class Missing(unittest.TestCase):
    def stops(self, read):
        report, lines = run(['/bin/sleep', '20'], read=read)
        self.assertIn('no valid memory reading', report['stopped']); self.assertEqual(report['code'], m.STOPPED)
        self.assertLess(report['seconds'], 8); self.assertEqual(report['leftBehind'], 0); self.assertIn('stopped this run', lines[0])

    def test_no_reading_stops_the_run(self): self.stops(lambda pid: None)
    def test_zero_from_a_live_process_stops_the_run(self): self.stops(lambda pid: (0, 0))
    def test_an_impossible_size_stops_the_run(self): self.stops(lambda pid: (1 << 62, 1 << 62))

    def test_one_unreadable_process_among_readable_ones_stops_the_run(self):
        first = []
        def read(pid): first[:] = first or [pid]; return m.read_footprint(pid) if pid == first[0] else None
        report, _ = run(PY + [SPAWN.format(kid='import time; time.sleep(20)', own=False, then='time.sleep(20)')], read=read)
        self.assertIn('no valid memory reading', report['stopped']); self.assertEqual(report['leftBehind'], 0)

    def test_a_single_missed_reading_does_not(self):
        count = []
        def read(pid): count.append(pid); return None if len(count) == 2 else m.read_footprint(pid)
        report, _ = run(['/bin/sleep', '1.5'], read=read)
        self.assertIsNone(report['stopped']); self.assertEqual(report['code'], 0)

    def test_an_unreadable_or_low_machine_stops_the_run(self):
        for level in (lambda: None, lambda: 3):
            report, _ = run(['/bin/sleep', '20'], level=level); self.assertEqual(report['code'], m.STOPPED); self.assertEqual(report['leftBehind'], 0)


class Cleanup(unittest.TestCase):
    def pid_of(self, then, **options):
        r, w = os.pipe(); report, _ = run(PY + [SPAWN.format(kid=options.pop('kid', 'import time; time.sleep(60)'), own=True, then=then)], stdout=w, **options)
        os.close(w); pid = int(os.read(r, 64).split()[0]); os.close(r); return report, pid

    def test_a_browser_that_outlives_its_script_is_closed(self):
        report, pid = self.pid_of('time.sleep(1.5)')
        self.assertIsNone(report['stopped']); self.assertEqual(report['cleaned'], 1); self.assertEqual(report['leftBehind'], 0); self.assertFalse(alive(pid))

    def test_a_process_that_ignores_the_first_signal_is_still_stopped(self):
        kid = 'import signal, time; signal.signal(signal.SIGTERM, signal.SIG_IGN); time.sleep(60)'
        report, pid = self.pid_of('time.sleep(60)', kid=kid, seconds=2)
        self.assertIn('time limit', report['stopped']); self.assertEqual(report['leftBehind'], 0); self.assertFalse(alive(pid))

    def test_nothing_outside_the_run_is_touched(self):
        other = subprocess.Popen(['/bin/sleep', '60']); own = subprocess.Popen(['/bin/sleep', '60'], start_new_session=True)
        try:
            report, _ = run(['/bin/sleep', '60'], seconds=1)
            self.assertEqual(report['code'], m.STOPPED); self.assertIsNone(other.poll()); self.assertIsNone(own.poll())
        finally: other.kill(); own.kill(); other.wait(); own.wait()

    def test_a_pid_used_again_by_a_stranger_is_not_this_runs(self):
        stranger = subprocess.Popen(['/bin/sleep', '60'], start_new_session=True)
        run_ = m.Run(['/bin/sleep', '60'])
        try:
            # As if an earlier process of the run, a group leader, had held the stranger's number.
            run_.known[stranger.pid] = (1, 1); run_.groups.add(stranger.pid)
            self.assertEqual(run_.alive(), {run_.child.pid}); self.assertEqual(run_.clean(), (1, 0)); self.assertIsNone(stranger.poll())
        finally: stranger.kill(); stranger.wait(); run_.child.wait()


class Results(unittest.TestCase):
    def test_exit_codes_and_the_report_line(self):
        for command, code in ((['/usr/bin/true'], 0), (['/bin/sh', '-c', 'exit 7'], 7), (['/bin/sh', '-c', 'kill -9 $$'], 137)):
            report, lines = run(command); self.assertEqual(report['code'], code); self.assertTrue(lines[-1].startswith('MEMORY {')); json.loads(lines[-1][7:])

    def test_stopping_the_guard_stops_its_run(self):
        here = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'memory_guard.py')
        p = subprocess.Popen([sys.executable, here, '--budget-gb', '4', '--seconds', '60', '--', '/bin/sh', '-c', 'echo $$; exec sleep 60'], stdout=subprocess.PIPE, text=True)
        pid = int(p.stdout.readline()); time.sleep(.6); p.terminate(); rest = p.communicate(timeout=20)[0]
        self.assertEqual(p.returncode, m.STOPPED); self.assertIn('told to stop', rest); self.assertFalse(alive(pid))


if __name__ == '__main__':
    # Each case in a process of its own, side by side: they mostly wait. The guard uses signal handlers, so threads would not do.
    if len(sys.argv) > 1: unittest.main()
    names = [t.id().removeprefix('__main__.') for s in unittest.defaultTestLoader.loadTestsFromModule(sys.modules['__main__']) for t in s]
    with ThreadPoolExecutor(6) as pool: done = list(pool.map(lambda n: subprocess.run([sys.executable, '-B', __file__, n], capture_output=True, text=True), names))
    for name, r in zip(names, done):
        print('ok  ' if r.returncode == 0 else 'FAIL', name)
        if r.returncode: print(r.stderr)
    print(f'{sum(r.returncode == 0 for r in done)}/{len(done)} pass'); sys.exit(any(r.returncode for r in done))
