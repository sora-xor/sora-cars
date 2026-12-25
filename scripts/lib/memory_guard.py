#!/usr/bin/env python3
"""Runs one command under a memory budget, and stops that command (never anything else) when the budget cannot be kept.

  python3 scripts/lib/memory_guard.py --budget-gb 8 --seconds 300 --log run.jsonl -- node scripts/crash-timing.mjs ...

macOS only. A timing run once let a browser grow past 24 GB while its guard logged 0.00 GB: a process that has exited but
has not been reaped still answers proc_pid_rusage with success and a footprint of zero, so "no memory" passed for a
reading. Here a reading counts only if it belongs to a live process of this run and is a possible size; anything else is
a missing reading, and a run whose memory is unknown is stopped like one that is over budget.

The memory is the macOS footprint (compressed, swapped and GPU memory included) of the command and all it started. A
process is known by its pid and start time together, so a pid that is used again is never mistaken for this run's. Children
whose parent has died are still found through their process group.

Exit code: the command's own; 97 if the guard stopped it; 98 if something of the run outlived the guard's cleanup.
The last line printed is `MEMORY {json}`: why it ended, the peak, the peak by role and what cleanup found.
"""
import argparse, ctypes, json, os, signal, struct, subprocess, sys, time

STOPPED, LEFT_BEHIND = 97, 98
GB = 2 ** 30
_proc = ctypes.CDLL('/usr/lib/libproc.dylib', use_errno=True)
_libc = ctypes.CDLL(None, use_errno=True)


def process_info(pid):
    """(ppid, pgid, start time) of a live process, or None: gone, exited and waiting to be reaped, or not ours to see."""
    raw = ctypes.create_string_buffer(136)
    if _proc.proc_pidinfo(pid, 3, ctypes.c_uint64(0), raw, 136) != 136: return None
    status, ppid = struct.unpack_from('I', raw.raw, 4)[0], struct.unpack_from('I', raw.raw, 16)[0]
    if status == 5: return None
    return ppid, struct.unpack_from('I', raw.raw, 100)[0], struct.unpack_from('QQ', raw.raw, 120)


def process_table():
    pids = (ctypes.c_int * 65536)()
    count = _proc.proc_listallpids(pids, ctypes.sizeof(pids))
    return {pid: info for pid in pids[:max(0, count)] if pid > 0 and (info := process_info(pid))}


def read_footprint(pid):
    """(footprint now, highest so far) in bytes, or None where the kernel gives none."""
    raw = ctypes.create_string_buffer(512)
    if _proc.proc_pid_rusage(pid, 4, raw) != 0: return None
    return struct.unpack_from('Q', raw.raw, 72)[0], struct.unpack_from('Q', raw.raw, 240)[0]


def memory_level():
    """Percent of memory the Mac still calls free, or None."""
    value, size = ctypes.c_int(0), ctypes.c_size_t(4)
    ok = _libc.sysctlbyname(b'kern.memorystatus_level', ctypes.byref(value), ctypes.byref(size), None, 0) == 0
    return value.value if ok else None


def role_of(pid):
    mib, size = (ctypes.c_int * 3)(1, 49, pid), ctypes.c_size_t(262144)
    raw = ctypes.create_string_buffer(size.value)
    if _libc.sysctl(mib, 3, raw, ctypes.byref(size), None, 0) != 0: return 'other'
    args = raw.raw[:size.value]
    return 'gpu' if b'--type=gpu-process' in args else 'page' if b'--type=renderer' in args else 'other'


class Run:
    """The processes of one command: found by descent and process group, told apart by pid and start time."""

    def __init__(self, command, table=process_table, **popen):
        self.table = table
        self.child = subprocess.Popen(command, start_new_session=True, **popen)
        info = process_info(self.child.pid)
        self.known = {self.child.pid: info[2] if info else None}
        self.groups = {self.child.pid}
        self.roles = {}

    def alive(self):
        table = self.table()
        own = {pid for pid, start in self.known.items() if pid in table and table[pid][2] == start}
        # A group whose number now belongs to a stranger is no longer ours.
        self.groups -= {g for g in self.groups if g in table and g not in own and table[g][2] != self.known.get(g)}
        kids = {}
        for pid, (ppid, pgid, _) in table.items():
            kids.setdefault(ppid, []).append(pid)
            if pgid in self.groups: own.add(pid)
        own.discard(os.getpid())
        todo = list(own)
        while todo:
            for kid in kids.get(todo.pop(), []):
                if kid not in own: own.add(kid); todo.append(kid)
        mine = os.getpgrp()
        for pid in own:
            self.known[pid] = table[pid][2]
            # Only a group that this run itself leads: never the guard's, and never one that was joined from outside.
            if table[pid][1] == pid and pid != mine: self.groups.add(pid)
        self.groups = {g for g in self.groups if any(info[1] == g for info in table.values())}
        return own

    def still(self, pid):
        info = process_info(pid)
        return info is not None and info[2] == self.known.get(pid)

    def role(self, pid):
        if pid not in self.roles or time.time() - self.known[pid][0] < 3: self.roles[pid] = role_of(pid)
        return self.roles[pid]

    def signal(self, number):
        for pid in self.alive():
            if self.still(pid):
                try: os.kill(pid, number)
                except (ProcessLookupError, PermissionError): pass

    def clean(self, grace=6.0):
        """Asks everything of this run to end, then makes it. Returns (how many were running, how many still are)."""
        found = len(self.alive())
        for number, wait in ((signal.SIGTERM, grace), (signal.SIGKILL, 5.0)):
            end = time.time() + wait
            self.signal(number)
            while time.time() < end:
                self.child.poll()
                if not self.alive(): return found, 0
                time.sleep(.1)
                if number == signal.SIGKILL: self.signal(number)
        return found, len(self.alive())


def sample(run, read, most):
    """Every live process's footprint, and the pids that gave none. A pid that ended meanwhile is neither."""
    sizes, highest, bad = {}, {}, []
    for pid in run.alive():
        value = read(pid)
        if value is not None and 0 < value[0] <= most: sizes[pid], highest[pid] = value
        elif run.still(pid): bad.append(pid)
    return sizes, highest, bad


def guard(command, budget_gb, seconds, log=None, every=.25, tries=3, floor=12, gap=20.0, read=read_footprint, level=memory_level, table=process_table, out=print, **popen):
    most = 16 * os.sysconf('SC_PHYS_PAGES') * os.sysconf('SC_PAGE_SIZE')
    run, start, why = Run(command, table, **popen), time.time(), None
    peak, roles, spike, samples, last, misses = 0, {}, 0, 0, time.time(), 0
    asked = []
    before = {s: signal.signal(s, lambda number, _: asked.append(number)) for s in (signal.SIGTERM, signal.SIGINT, signal.SIGHUP)}
    try:
        while run.child.poll() is None and why is None:
            sizes, highest, bad = sample(run, read, most)
            now = time.time()
            if run.child.poll() is not None: break
            if asked: why = f'the guard was told to stop (signal {asked[0]})'; break
            if bad or not sizes:
                misses += 1
                if log: log.write(json.dumps({'s': round(now - start, 2), 'missing': len(bad) or 'all'}) + '\n')
                if misses >= tries: why = f'no valid memory reading for {len(bad) or "any"} live process(es), {misses} times in a row'
                time.sleep(.1); continue
            misses = 0
            total, by = sum(sizes.values()), {}
            for pid, size in sizes.items(): by[r] = by.get(r := run.role(pid), 0) + size
            samples += 1; peak = max(peak, total); spike = max(spike, max(highest.values()))
            for r, size in by.items(): roles[r] = max(roles.get(r, 0), size)
            free = level()
            if log: log.write(json.dumps({'s': round(now - start, 2), 'gb': round(total / GB, 3), **{r: round(v / GB, 3) for r, v in sorted(by.items())}, 'processes': len(sizes), 'macFree': free}) + '\n')
            if total > budget_gb * GB: why = f'{total / GB:.2f} GB is over the budget of {budget_gb:g} GB'
            elif now - last > gap: why = f'no reading for {now - last:.0f} s: the Mac is too busy to guard this run'
            elif free is None: why = "the Mac's free memory could not be read"
            elif free < floor: why = f'the Mac is low on memory ({free}% free)'
            elif now - start > seconds: why = f'time limit of {seconds:g} s'
            last = now
            if why is None: time.sleep(every)
        if why: out(f'MEMORY GUARD stopped this run: {why}')
        # Also after an ordinary end: a browser can outlive the script that opened it.
        found, left = run.clean()
        code = run.child.wait()
    finally:
        for s, handler in before.items(): signal.signal(s, handler)
    report = {'stopped': why, 'exit': code, 'seconds': round(time.time() - start, 1), 'samples': samples, 'peakGB': round(peak / GB, 3),
              'peakByRole': {r: round(v / GB, 3) for r, v in sorted(roles.items())}, 'largestProcessEverGB': round(spike / GB, 3), 'cleaned': found, 'leftBehind': left}
    if log: log.write(json.dumps(report) + '\n'); log.flush()
    out('MEMORY ' + json.dumps(report))
    report['code'] = LEFT_BEHIND if left else STOPPED if why else code if code >= 0 else 128 - code
    return report


if __name__ == '__main__':
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument('--budget-gb', type=float, required=True); p.add_argument('--seconds', type=float, required=True)
    p.add_argument('--log'); p.add_argument('command', nargs=argparse.REMAINDER)
    a = p.parse_args(); command = a.command[1:] if a.command[:1] == ['--'] else a.command
    if not command: p.error('no command to run')
    if not (a.budget_gb > 0 and a.seconds > 0): p.error('the budget and the time must be above zero')
    log = open(a.log, 'w', buffering=1) if a.log else None
    sys.exit(guard(command, a.budget_gb, a.seconds, log, out=lambda line: print(line, flush=True))['code'])
