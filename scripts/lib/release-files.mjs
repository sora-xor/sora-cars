// Copying and hashing for release directories, which hold more than 3 GB of media.
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { constants, createReadStream } from 'node:fs';
import { copyFile, cp, mkdir } from 'node:fs/promises';
import { availableParallelism } from 'node:os';
import { dirname, join } from 'node:path';
import { promisify } from 'node:util';
import { Blake3 } from './blake3.mjs';

const run = promisify(execFile);
// Enough to keep a fast disk busy between small files without crowding a shared machine.
const PARALLEL = Math.max(1, Math.min(4, Math.floor(availableParallelism() / 2)));

/** Like Promise.all(items.map(work)), but with few running at once. Starts no new work after a failure and settles only when all started work has. */
export async function mapParallel(items, work, limit = PARALLEL) {
  const results = new Array(items.length);
  let next = 0, failure;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (!failure && next < items.length) {
      const index = next++;
      try { results[index] = await work(items[index], index); } catch (error) { failure ??= { error }; }
    }
  }));
  if (failure) throw failure.error;
  return results;
}

/** Hex digest of a file read as a stream. */
export async function digestFile(path, algorithm = 'sha256') {
  const hash = algorithm === 'blake3' ? new Blake3() : createHash(algorithm);
  for await (const bytes of createReadStream(path, { highWaterMark: 1024 * 1024 })) hash.update(bytes);
  return hash.digest().toString('hex');
}

// Node cannot make APFS clones: COPYFILE_FICLONE quietly copies every byte on macOS, and
// COPYFILE_FICLONE_FORCE fails with ENOSYS. The system cp clones, and copies where it cannot.
const systemClone = process.platform === 'darwin';

/** Copies a directory tree into destination, sharing disk blocks where the filesystem can. Replaces files of the same name. */
export async function cloneTree(source, destination) {
  await mkdir(destination, { recursive: true });
  if (systemClone) await run('/bin/cp', ['-cRL', `${source}/.`, destination]);
  else await cp(source, destination, { recursive: true, dereference: true, mode: constants.COPYFILE_FICLONE });
}

/** Copies { source, target } files into a new directory tree. Each target keeps its source's file name. Callers verify the result. */
export async function cloneFiles(files) {
  const byDirectory = Map.groupBy(files, file => dirname(file.target));
  for (const directory of byDirectory.keys()) await mkdir(directory, { recursive: true });
  if (!systemClone) { await mapParallel(files, file => copyFile(file.source, file.target, constants.COPYFILE_EXCL | constants.COPYFILE_FICLONE)); return; }
  const batches = [];
  for (const [directory, group] of byDirectory) for (let i = 0; i < group.length; i += 200) {
    const batch = group.slice(i, i + 200);
    for (const file of batch) if (join(directory, file.source.slice(dirname(file.source).length + 1)) !== file.target) throw new Error(`A cloned file must keep its name: ${file.target}`);
    batches.push([directory, batch.map(file => file.source)]);
  }
  await mapParallel(batches, ([directory, sources]) => run('/bin/cp', ['-c', '--', ...sources, `${directory}/`]));
}
