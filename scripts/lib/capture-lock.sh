#!/bin/sh
# capture-lock.sh: runs a command while holding the machine-wide capture lock, so GPU timings of one worktree are not
# taken while another worktree's capture or measurement runs (round 27; the lock is shared by every checkout).
#   scripts/lib/capture-lock.sh node scripts/real-picture-perf.mjs --url ...
# Still frames for a look do not need it; timings do. Keep each locked run short (under ten minutes).
exec perl -MFcntl=:flock -e '
  open(my $lock, ">>", "/tmp/sora-cars-capture.lock") or die "capture lock: $!";
  flock($lock, LOCK_EX) or die "capture lock: $!";
  my $status = system(@ARGV);
  exit 127 if $status == -1;
  # A timeout kills the child with SIGALRM, leaving the normal exit code at zero.
  my $signal = $status & 127;
  exit(128 + $signal) if $signal;
  exit($status >> 8);
' -- "$@"
