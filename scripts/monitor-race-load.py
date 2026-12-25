"""Record Apple GPU utilization in JSON lines alongside test-live-cadence.mjs.

Start before launching the browser to measure background load, then use Ctrl-C
after the last race. Align epochMs with info.timeOrigin + frame.at. Only
--clients includes process names. Client deltas are accumulated GPU time per
wall second. Queues can overlap. Do not add them or subtract them from busyPct.
"""
import argparse
import collections
import json
import os
import re
import subprocess
import sys
import time


def snapshot(raw):
    device = re.search(r'"Device Utilization %"=(\d+)', raw)
    if not device:
        raise ValueError('No Apple AGX device utilization counter available.')
    totals = collections.defaultdict(int)
    for block in raw.split('+-o '):
        creator = re.search(r'"IOUserClientCreator" = "pid (\d+, [^"]+)', block)
        if creator:
            totals[creator[1]] += sum(map(int, re.findall(r'"accumulatedGPUTime"=(\d+)', block)))
    return int(device[1]), totals


def sample():
    raw = subprocess.check_output(['ioreg', '-l', '-w', '0', '-r', '-c', 'AGXAccelerator'])
    return time.monotonic_ns(), *snapshot(raw.decode(errors='replace'))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--clients', action='store_true', help='Include local process names and PIDs')
    parser.add_argument('--interval', type=float, default=2.0)
    parser.add_argument('--samples', type=int, default=0, help='Zero samples continuously')
    args = parser.parse_args()
    if sys.platform != 'darwin' or args.interval < 1 or args.samples < 0:
        parser.error('Requires macOS, interval >= 1 s and samples >= 0.')
    last, _, previous = sample()
    count = 0
    while not args.samples or count < args.samples:
        time.sleep(args.interval)
        now, busy, current = sample()
        entry = dict(epochMs=round(time.time()*1000), busyPct=busy, load1m=round(os.getloadavg()[0], 2))
        if args.clients:
            # Discard the first reading for each new process. Its accumulated
            # time may include work from before the observation interval.
            rates = {name: round(1000*(total - previous[name])/(now - last), 1)
                     for name, total in current.items() if name in previous and total > previous[name]}
            entry['clientMsPerSecond'] = dict(collections.Counter(rates).most_common(10))
        print(json.dumps(entry), flush=True)
        last, previous = now, current
        count += 1


if __name__ == '__main__':
    try:
        main()
    except KeyboardInterrupt:
        pass
