export function committeeShape(committee) {
  // Sumeragi production committees have 3f + 1 seats, with 1 <= f <= 10.
  if (!Array.isArray(committee) || committee.length < 4 || committee.length > 31
      || (committee.length - 1) % 3 !== 0) return null;
  const keys = committee.map(member => member?.public_key);
  if (new Set(keys).size !== keys.length || keys.some(key => typeof key !== 'string')) return null;
  // Canonical multicodec and varint length, followed by uppercase payload hex.
  if (keys.every(key => /^ee01a00f[0-9A-F]{3904}$/u.test(key) && /[1-9A-F]/u.test(key.slice(8)))) return 'ML-DSA-65';
  if (keys.every(key => /^ea0130[0-9A-F]{96}$/u.test(key) && /[1-9A-F]/u.test(key.slice(6)))) return 'BLS-normal';
  return null;
}

// Public observations cannot authenticate an epoch change. Keep the current
// signing algorithm separate from the original wallet trust anchors.
export function votingObservation(proof, height) {
  if (typeof height !== 'string' || !/^[1-9][0-9]{0,15}$/u.test(height)
      || !Number.isSafeInteger(Number(height)) || proof?.block_header?.height !== Number(height)) return null;
  const suite = committeeShape(proof.committee);
  return suite ? { height, seats: proof.committee.length, suite } : null;
}
