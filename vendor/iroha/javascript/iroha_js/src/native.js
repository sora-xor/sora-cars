import { createHash } from "node:crypto";
import { Buffer } from "node:buffer";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  chmodSync,
  closeSync,
  constants,
  existsSync,
  fchmodSync,
  fsyncSync,
  lstatSync,
  mkdtempSync,
  openSync,
  readFileSync,
  readdirSync,
  rmdirSync,
  rmSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";

import {
  machOSigningIndependentSHA256,
  peSigningIndependentSHA256,
} from "./nativeArtifactHash.js";

const NATIVE_FILENAME = "iroha_js_host.node";
const CHECKSUM_FILENAME = "iroha_js_host.checksums.json";
const SHA256_PATTERN = /^[0-9a-f]{64}$/u;
const PLATFORM_KEY_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)+$/u;
const PE_DOS_HEADER_BYTES = 64;
const NATIVE_BUILD_SOURCE_STATE_READER = "read-native-build-source-state.mjs";
const NATIVE_SOURCE_VERIFICATION_TIMEOUT_MS = 60_000;
const SNAPSHOT_DIRECTORY_PREFIX = "iroha-js-host-";
// `mkdtemp` appends six alphanumeric characters to the prefix.
const SNAPSHOT_DIRECTORY_PATTERN = /^iroha-js-host-[A-Za-z0-9]{6}$/u;
const SNAPSHOT_FILE_PATTERN = /^[0-9a-f]{64}\.node$/u;
// A load holds its private copy on disk for seconds. An hour leaves a wide
// margin for a loaded host before another loader treats a copy as abandoned.
const ABANDONED_SNAPSHOT_AGE_MS = 60 * 60 * 1000;

let cachedBinding;
let cachedBindingPath;
let cachedSnapshotDir;

function nativeBindingError(reason, status = "unknown") {
  const error = new Error(`Native binding required; ${reason}`);
  Object.defineProperties(error, {
    code: {
      value: "ERR_IROHA_NATIVE_BINDING",
      enumerable: true,
    },
    nativeStatus: {
      value: status,
      enumerable: true,
    },
  });
  return error;
}

function nativeSetupHint(paths) {
  return existsSync(join(paths.jsRoot, "scripts", "build-native.mjs"))
    ? "run `npm run build:native`"
    : "set `IROHA_JS_NATIVE_DIR` to a directory containing a separately built binding and checksum manifest";
}

function formatForceNativeVerificationError(verification, paths) {
  switch (verification.status) {
    case "missing_file":
      return nativeBindingError(
        `binding missing at ${paths.bindingPath}; ${nativeSetupHint(paths)}.`,
        verification.status,
      );
    case "manifest_error":
      return nativeBindingError(
        `checksum manifest at ${paths.checksumPath} is invalid or unreadable: ${
          verification.error?.message ?? verification.error
        }.`,
        verification.status,
      );
    case "missing_manifest":
    case "missing_expected_entry":
      return nativeBindingError(
        `checksum manifest missing entries for ${verification.platform}; ${nativeSetupHint(paths)}.`,
        verification.status,
      );
    case "hash_mismatch":
      return nativeBindingError(
        `checksum mismatch for ${paths.bindingPath}; expected ${verification.expectedSha256}, found ${verification.sha256}.`,
        verification.status,
      );
    case "hash_error":
    default:
      return nativeBindingError(
        `verification failed (${verification.status}).`,
        verification.status,
      );
  }
}

export function nativeSourceProvenanceMatches(
  verification,
  currentSource,
) {
  if (
    typeof verification?.sourceGitRevision !== "string" ||
    typeof verification?.sourceTreeSha256 !== "string"
  ) {
    return false;
  }
  if (verification.sourceTreeClean === true) return true;
  return (
    verification.sourceTreeClean === false &&
    verification.cargoProfile === "debug" &&
    currentSource?.sourceTreeClean === false &&
    currentSource.sourceGitRevision === verification.sourceGitRevision &&
    currentSource.sourceTreeSha256 === verification.sourceTreeSha256
  );
}

/** Select application scheduling for the local macOS debug verifier itself. */
export function nativeVerificationInvocation(args, cargoProfile, platform = process.platform) {
  // Darwin application scheduling is not inherited by a newly spawned child.
  // Use the system launcher directly; callers retain every check and deadline.
  return platform === "darwin" && cargoProfile === "debug"
    ? { file: "/usr/sbin/taskpolicy", args: ["-a", process.execPath, ...args] }
    : { file: process.execPath, args };
}

function assertLoadableSourceProvenance(verification, paths) {
  if (verification.sourceTreeClean === true) return;
  // The longer local checkout budget applies only to already-verified dirty
  // debug provenance. Exact source comparison remains mandatory before loading.
  const localDebug = verification.sourceTreeClean === false && verification.cargoProfile === "debug";
  const timeoutMs = localDebug ? NATIVE_SOURCE_VERIFICATION_TIMEOUT_MS : 15_000;
  try {
    const repoRoot = resolve(paths.jsRoot, "..", "..");
    const invocation = nativeVerificationInvocation(
      [
        join(paths.jsRoot, "scripts", NATIVE_BUILD_SOURCE_STATE_READER),
        "--verify",
        repoRoot,
        JSON.stringify({
          cargoProfile: verification.cargoProfile,
          sourceGitRevision: verification.sourceGitRevision,
          sourceTreeClean: verification.sourceTreeClean,
          sourceTreeSha256: verification.sourceTreeSha256,
        }),
      ],
      localDebug ? "debug" : undefined,
    );
    execFileSync(
      invocation.file,
      invocation.args,
      {
        env: {
          ...process.env,
          NODE_OPTIONS: "",
          // Electron's execPath is an application (or renderer helper). Run
          // this verifier as Node, never as another GUI or renderer process.
          ...(process.versions.electron ? { ELECTRON_RUN_AS_NODE: "1" } : {}),
        },
        maxBuffer: 16 * 1024,
        // Exact source hashing can exceed 15 seconds during concurrent builds.
        timeout: timeoutMs,
      },
    );
    return;
  } catch (cause) {
    // Child-process errors also contain argv and captured output. Retain only
    // bounded scalar diagnostics, never the original error or its output.
    const field = (key) => cause !== null && typeof cause === "object"
      ? Object.getOwnPropertyDescriptor(cause, key)?.value
      : undefined;
    const rawCode = field("code");
    const rawStatus = field("status");
    const rawSignal = field("signal");
    const code = typeof rawCode === "string" && /^[A-Z][A-Z0-9_]{0,63}$/u.test(rawCode)
      ? rawCode : null;
    const status = Number.isInteger(rawStatus) && rawStatus >= 0 && rawStatus <= 255
      ? rawStatus : null;
    const signal = typeof rawSignal === "string" && /^SIG[A-Z0-9]{1,16}$/u.test(rawSignal)
      ? rawSignal : null;
    const timedOut = code === "ETIMEDOUT";
    const outcome = timedOut
      ? `timed out after ${timeoutMs} ms`
      : "failed";
    const error = nativeBindingError(
      `source verification ${outcome} for ${paths.bindingPath}.`,
      "source_provenance_error",
    );
    Object.defineProperty(error, "sourceVerification", {
      value: Object.freeze({
        kind: timedOut ? "timeout" : "verifier_failure",
        code,
        status,
        signal,
        timeoutMs,
      }),
      enumerable: true,
    });
    throw error;
  }
}

/**
 * Load the required native `iroha_js_host` binding.
 */
export function getNativeBinding() {
  const paths = resolveNativePaths();
  if (cachedBindingPath !== paths.bindingPath) {
    cachedBinding = undefined;
    cleanupSnapshotDirectory(cachedSnapshotDir);
    cachedSnapshotDir = undefined;
  }
  if (cachedBinding !== undefined) {
    return cachedBinding;
  }

  const verification = verifyNativeBindingInternal(
    paths.bindingPath,
    { manifestPath: paths.checksumPath },
    true,
  );
  if (!verification.ok) {
    throw formatForceNativeVerificationError(verification, paths);
  }
  assertLoadableSourceProvenance(verification, paths);

  removeAbandonedSnapshots();
  let snapshot;
  try {
    snapshot = materializeVerifiedSnapshot(verification);
    const require = createRequire(import.meta.url);
    cachedBinding = require(snapshot.path);
  } catch (error) {
    cleanupSnapshotDirectory(snapshot?.directory);
    throw nativeBindingError(
      `failed to load verified binding from ${paths.bindingPath}: ${error?.message ?? error}.`,
      "load_error",
    );
  }
  cachedBindingPath = paths.bindingPath;
  cachedSnapshotDir = releaseLoadedSnapshot(snapshot.directory);
  return cachedBinding;
}

/**
 * Remove the private copy as soon as the addon is loaded.
 *
 * No process-exit path runs for a killed process, and none ran here before, so
 * every loader used to leave its copy behind. Outside Windows the loaded image
 * stays mapped after its file is unlinked, so the copy need not outlive the
 * load. Windows keeps a loaded addon locked; that copy stays tracked for the
 * existing reset path and is removed by a later load once it is abandoned.
 *
 * @returns the directory when it is still on disk, otherwise `undefined`.
 */
function releaseLoadedSnapshot(directory) {
  if (process.platform === "win32") {
    return directory;
  }
  cleanupSnapshotDirectory(directory);
  return existsSync(directory) ? directory : undefined;
}

/**
 * Remove private copies that their loaders could not remove: a process killed
 * between writing its copy and loading it, or a Windows host that has exited.
 *
 * This only deletes. Nothing is ever loaded from another loader's directory.
 * A directory is removed only when it has this loader's exact shape, belongs
 * to the current user, and is far older than any load keeps its copy on disk.
 * It is best-effort and never decides whether the binding loads.
 */
function removeAbandonedSnapshots() {
  try {
    const root = tmpdir();
    const now = Date.now();
    const uid = typeof process.getuid === "function" ? process.getuid() : undefined;
    const abandoned = (metadata) =>
      now - metadata.mtimeMs >= ABANDONED_SNAPSHOT_AGE_MS;
    for (const name of readdirSync(root)) {
      if (!SNAPSHOT_DIRECTORY_PATTERN.test(name)) continue;
      try {
        const directory = join(root, name);
        const metadata = lstatSync(directory);
        if (
          !metadata.isDirectory() ||
          (uid !== undefined && metadata.uid !== uid) ||
          !abandoned(metadata)
        ) {
          continue;
        }
        const entries = readdirSync(directory);
        if (entries.length > 1) continue;
        if (entries.length === 1) {
          if (!SNAPSHOT_FILE_PATTERN.test(entries[0])) continue;
          const path = join(directory, entries[0]);
          const fileMetadata = lstatSync(path);
          if (!fileMetadata.isFile() || !abandoned(fileMetadata)) continue;
          unlinkSync(path);
        }
        rmdirSync(directory);
      } catch {
        // Another loader removed it first, or a live Windows host still holds it.
      }
    }
  } catch {
    // An unreadable temporary directory leaves nothing to sweep.
  }
}

/** Verify a native binding against the checksum manifest. */
export function verifyNativeBinding(
  bindingPath,
  options = {},
) {
  return verifyNativeBindingInternal(bindingPath, options, false);
}

function verifyNativeBindingInternal(
  bindingPath,
  { manifestPath, expectedChecksums, platformKey } = {},
  retainBytes,
) {
  if (!existsSync(bindingPath)) {
    return {
      ok: false,
      status: "missing_file",
      path: bindingPath,
      manifestPath,
    };
  }

  const hash = hashFile(bindingPath, retainBytes);
  if (!hash.ok) {
    return {
      ok: false,
      status: "hash_error",
      path: bindingPath,
      manifestPath,
      error: hash.error,
    };
  }

  const platform = platformKey ?? `${process.platform}-${process.arch}`;
  const checksumEntries =
    expectedChecksums === undefined
      ? loadChecksumEntries(manifestPath ?? resolveNativePaths().checksumPath)
      : normalizeExpectedChecksums(expectedChecksums);

  if (checksumEntries.error) {
    return {
      ok: false,
      status: "manifest_error",
      path: bindingPath,
      manifestPath,
      platform,
      sha256: hash.sha256,
      error: checksumEntries.error,
    };
  }

  if (!checksumEntries.entries) {
    return {
      ok: false,
      status: "missing_manifest",
      path: bindingPath,
      manifestPath,
      platform,
      sha256: hash.sha256,
    };
  }

  if (
    typeof platform !== "string" ||
    !PLATFORM_KEY_PATTERN.test(platform) ||
    platform !== platform.toLowerCase()
  ) {
    return {
      ok: false,
      status: "manifest_error",
      path: bindingPath,
      manifestPath,
      platform,
      sha256: hash.sha256,
      error: new TypeError(
        "native platform key must be a canonical lowercase platform-architecture pair",
      ),
    };
  }
  const entries = checksumEntries.entries;
  if (!Object.hasOwn(entries, platform)) {
    return {
      ok: false,
      status: "missing_expected_entry",
      path: bindingPath,
      manifestPath,
      platform,
      sha256: hash.sha256,
    };
  }
  const expectedEntry = entries[platform];
  const expectedSha256 = expectedEntry?.sha256;
  const expectedMachOSigningIndependentSha256 =
    expectedEntry?.mach_o_signing_independent_sha256;
  const expectedCargoProfile = expectedEntry?.cargo_profile;
  const expectedPeSigningIndependentSha256 =
    expectedEntry?.pe_signing_independent_sha256;
  const expectedPeUnsignedSize = expectedEntry?.pe_unsigned_size;
  const expectedSourceGitRevision = expectedEntry?.source_git_revision;
  const expectedSourceTreeClean = expectedEntry?.source_tree_clean;
  const expectedSourceTreeSha256 = expectedEntry?.source_tree_sha256;
  const expectedBuildExecutionPolicy = expectedEntry?.build_execution_policy;
  const expectedBuildProvenanceVersion = expectedEntry?.build_provenance_version;
  if (!validChecksumEntry(expectedEntry, platform)) {
    return {
      ok: false,
      status: "manifest_error",
      path: bindingPath,
      manifestPath,
      platform,
      sha256: hash.sha256,
      error: new TypeError(
        `checksum entry for ${platform} has an invalid platform checksum profile`,
      ),
    };
  }

  let verificationStatus = "verified";
  let machOSigningIndependentSha256;
  let peSigningIndependentSha256;
  if (expectedSha256 !== hash.sha256 && platform.startsWith("darwin-")) {
    try {
      machOSigningIndependentSha256 = machOSigningIndependentSHA256(hash.fileBytes);
    } catch (error) {
      return {
        ok: false,
        status: "hash_error",
        path: bindingPath,
        manifestPath,
        platform,
        sha256: hash.sha256,
        expectedSha256,
        error,
      };
    }
    if (machOSigningIndependentSha256 === expectedMachOSigningIndependentSha256) {
      verificationStatus = "verified_resigned_macho";
    }
  }

  if (
    expectedSha256 !== hash.sha256 &&
    platform.startsWith("win32-") &&
    typeof expectedPeSigningIndependentSha256 === "string"
  ) {
    try {
      peSigningIndependentSha256 = peSigningIndependentSHA256(
        hash.fileBytes,
        expectedPeUnsignedSize,
        { requireSigned: true },
      );
    } catch (error) {
      return {
        ok: false,
        status: "hash_error",
        path: bindingPath,
        manifestPath,
        platform,
        sha256: hash.sha256,
        expectedSha256,
        error,
      };
    }
    if (peSigningIndependentSha256 === expectedPeSigningIndependentSha256) {
      verificationStatus = "verified_resigned_pe";
    }
  }

  if (
    expectedSha256 !== hash.sha256 &&
    verificationStatus !== "verified_resigned_macho" &&
    verificationStatus !== "verified_resigned_pe"
  ) {
    return {
      ok: false,
      status: "hash_mismatch",
      path: bindingPath,
      manifestPath,
      platform,
      sha256: hash.sha256,
      expectedSha256,
    };
  }

  const result = {
    ok: true,
    status: verificationStatus,
    path: bindingPath,
    manifestPath,
    platform,
    sha256: hash.sha256,
    expectedSha256,
    ...(expectedCargoProfile === undefined
      ? {}
      : { cargoProfile: expectedCargoProfile }),
    ...(expectedMachOSigningIndependentSha256 === undefined
      ? {}
      : { expectedMachOSigningIndependentSha256 }),
    ...(machOSigningIndependentSha256 === undefined
      ? {}
      : {
          machOSigningIndependentSha256,
          expectedMachOSigningIndependentSha256,
        }),
    ...(expectedPeSigningIndependentSha256 === undefined
      ? {}
      : {
          expectedPeSigningIndependentSha256,
          expectedPeUnsignedSize,
        }),
    ...(peSigningIndependentSha256 === undefined
      ? {}
      : {
          peSigningIndependentSha256,
          expectedPeSigningIndependentSha256,
          expectedPeUnsignedSize,
        }),
    ...(expectedSourceGitRevision === undefined
      ? {}
      : {
          buildExecutionPolicy: expectedBuildExecutionPolicy,
          buildProvenanceVersion: expectedBuildProvenanceVersion,
          sourceGitRevision: expectedSourceGitRevision,
          sourceTreeClean: expectedSourceTreeClean,
          sourceTreeSha256: expectedSourceTreeSha256,
        }),
  };
  if (retainBytes) {
    result.verifiedBytes = hash.bytes;
  }
  return result;
}

/**
 * Materialize a verified snapshot while a test replaces the original path.
 * @internal
 */
export function __snapshotNativeBindingForTests(
  bindingPath,
  options = {},
  afterVerification,
) {
  const verification = verifyNativeBindingInternal(bindingPath, options, true);
  if (!verification.ok) {
    return verification;
  }
  if (afterVerification !== undefined) {
    if (typeof afterVerification !== "function") {
      throw new TypeError("afterVerification must be a function");
    }
    afterVerification();
  }
  const snapshot = materializeVerifiedSnapshot(verification);
  return {
    ok: true,
    status: "snapshotted",
    sha256: verification.sha256,
    path: snapshot.path,
    directory: snapshot.directory,
  };
}

/**
 * Reset cached native state (test helper).
 * @internal
 */
export function __resetNativeStateForTests() {
  cachedBinding = undefined;
  cachedBindingPath = undefined;
  cleanupSnapshotDirectory(cachedSnapshotDir);
  cachedSnapshotDir = undefined;
}

function materializeVerifiedSnapshot(verification) {
  if (!Buffer.isBuffer(verification.verifiedBytes)) {
    throw new TypeError("verified native bytes are unavailable");
  }
  const directory = mkdtempSync(join(tmpdir(), SNAPSHOT_DIRECTORY_PREFIX));
  let descriptor;
  try {
    if (process.platform !== "win32") {
      chmodSync(directory, 0o700);
    }
    const path = join(directory, `${verification.sha256}.node`);
    const noFollow = constants.O_NOFOLLOW ?? 0;
    descriptor = openSync(
      path,
      constants.O_CREAT | constants.O_EXCL | constants.O_WRONLY | noFollow,
      0o500,
    );
    writeFileSync(descriptor, verification.verifiedBytes);
    fsyncSync(descriptor);
    if (process.platform !== "win32") {
      fchmodSync(descriptor, 0o500);
    }
    closeSync(descriptor);
    descriptor = undefined;

    const metadata = lstatSync(path);
    if (
      !metadata.isFile() ||
      metadata.size !== verification.verifiedBytes.byteLength
    ) {
      throw new Error("verified native snapshot is not the expected regular file");
    }
    const finalHash = hashFile(path, false);
    if (!finalHash.ok || finalHash.sha256 !== verification.sha256) {
      throw new Error("verified native snapshot changed before module loading");
    }
    return { path, directory };
  } catch (error) {
    if (descriptor !== undefined) {
      try {
        closeSync(descriptor);
      } catch {
        // The primary snapshot error remains authoritative.
      }
    }
    cleanupSnapshotDirectory(directory);
    throw error;
  }
}

function cleanupSnapshotDirectory(directory) {
  if (!directory) {
    return;
  }
  try {
    rmSync(directory, { recursive: true, force: true });
  } catch {
    // A loaded Windows addon can remain locked until process exit. The random,
    // owner-only directory is safe to leave for a later load to remove.
  }
}

function resolveNativePaths() {
  const baseDir = dirname(fileURLToPath(import.meta.url));
  const jsRoot = resolve(baseDir, "..");
  const nativeDirOverride = process.env.IROHA_JS_NATIVE_DIR;
  const nativeDir = nativeDirOverride ? resolve(nativeDirOverride) : join(jsRoot, "native");
  return {
    bindingPath: join(nativeDir, NATIVE_FILENAME),
    checksumPath: join(nativeDir, CHECKSUM_FILENAME),
    jsRoot,
    nativeDir,
    hasOverride: Boolean(nativeDirOverride),
  };
}

function loadChecksumEntries(manifestPath) {
  if (!manifestPath || !existsSync(manifestPath)) {
    return { entries: null, error: null };
  }

  try {
    const raw = readFileSync(manifestPath, "utf8");
    const parsed = JSON.parse(raw);
    if (
      !isPlainObject(parsed) ||
      Object.keys(parsed).length !== 1 ||
      !isPlainObject(parsed.entries)
    ) {
      throw new TypeError(
        "checksum manifest must be an object containing only an entries object",
      );
    }
    return validateChecksumEntries(parsed.entries);
  } catch (error) {
    return { entries: null, error };
  }
}

function normalizeExpectedChecksums(expectedChecksums) {
  return validateChecksumEntries(expectedChecksums);
}

function validateChecksumEntries(entries) {
  if (!isPlainObject(entries) || Object.keys(entries).length === 0) {
    return {
      entries: null,
      error: new TypeError(
        "checksum entries must be a non-empty platform-entry object",
      ),
    };
  }
  const normalizedKeys = new Set();
  for (const [platform, entry] of Object.entries(entries)) {
    const normalized = platform.toLowerCase();
    if (normalizedKeys.has(normalized)) {
      return {
        entries: null,
        error: new TypeError(
          `checksum entries contain a case-colliding platform key: ${platform}`,
        ),
      };
    }
    normalizedKeys.add(normalized);
    if (platform !== normalized || !PLATFORM_KEY_PATTERN.test(platform)) {
      return {
        entries: null,
        error: new TypeError(
          `checksum platform key must be canonical lowercase: ${platform}`,
        ),
      };
    }
    if (!validChecksumEntry(entry, platform)) {
      return {
        entries: null,
        error: new TypeError(
          `checksum entry for ${platform} has an invalid platform checksum profile`,
        ),
      };
    }
  }
  return { entries, error: null };
}

function validChecksumEntry(entry, platform) {
  if (
    !isPlainObject(entry) ||
    typeof entry.sha256 !== "string" ||
    !SHA256_PATTERN.test(entry.sha256)
  ) {
    return false;
  }
  const allowed = new Set([
    "build_execution_policy",
    "build_provenance_version",
    "cargo_profile",
    "sha256",
    "source_git_revision",
    "source_tree_clean",
    "source_tree_sha256",
  ]);
  const hasMachO = Object.hasOwn(entry, "mach_o_signing_independent_sha256");
  const hasPeHash = Object.hasOwn(entry, "pe_signing_independent_sha256");
  const hasPeSize = Object.hasOwn(entry, "pe_unsigned_size");
  if (hasMachO) allowed.add("mach_o_signing_independent_sha256");
  if (hasPeHash) allowed.add("pe_signing_independent_sha256");
  if (hasPeSize) allowed.add("pe_unsigned_size");
  if (Object.keys(entry).some((key) => !allowed.has(key))) return false;
  if (
    entry.cargo_profile !== undefined &&
    entry.cargo_profile !== "debug" &&
    entry.cargo_profile !== "release" &&
    entry.cargo_profile !== "deploy"
  ) {
    return false;
  }
  const hasSourceRevision = Object.hasOwn(entry, "source_git_revision");
  const hasSourceClean = Object.hasOwn(entry, "source_tree_clean");
  const hasSourceTreeSha256 = Object.hasOwn(entry, "source_tree_sha256");
  const hasBuildExecutionPolicy = Object.hasOwn(
    entry,
    "build_execution_policy",
  );
  const hasBuildProvenanceVersion = Object.hasOwn(
    entry,
    "build_provenance_version",
  );
  if (
    !hasBuildExecutionPolicy ||
    !hasBuildProvenanceVersion ||
    !hasSourceRevision ||
    !hasSourceClean ||
    !hasSourceTreeSha256 ||
    entry.build_execution_policy !== "trusted-local-cargo-v1" ||
    entry.build_provenance_version !== 3 ||
    typeof entry.source_git_revision !== "string" ||
    !/^[0-9a-f]{40}$/u.test(entry.source_git_revision) ||
    typeof entry.source_tree_clean !== "boolean" ||
    typeof entry.source_tree_sha256 !== "string" ||
    !SHA256_PATTERN.test(entry.source_tree_sha256)
  ) {
    return false;
  }
  if (
    hasMachO &&
    (!platform.startsWith("darwin-") ||
      hasPeHash ||
      hasPeSize ||
      typeof entry.mach_o_signing_independent_sha256 !== "string" ||
      !SHA256_PATTERN.test(entry.mach_o_signing_independent_sha256))
  ) {
    return false;
  }
  if (
    hasPeHash !== hasPeSize ||
    (hasPeHash &&
      (!platform.startsWith("win32-") ||
        hasMachO ||
        typeof entry.pe_signing_independent_sha256 !== "string" ||
        !SHA256_PATTERN.test(entry.pe_signing_independent_sha256) ||
        !Number.isSafeInteger(entry.pe_unsigned_size) ||
        entry.pe_unsigned_size < PE_DOS_HEADER_BYTES))
  ) {
    return false;
  }
  return true;
}

function isPlainObject(value) {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    return false;
  }
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function hashFile(filePath, retainBytes = false) {
  try {
    const file = readFileSync(filePath);
    const sha256 = createHash("sha256").update(file).digest("hex");
    return {
      ok: true,
      sha256,
      fileBytes: file,
      bytes: retainBytes ? file : undefined,
    };
  } catch (error) {
    return { ok: false, error };
  }
}
