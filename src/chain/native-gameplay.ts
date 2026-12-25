import { bytesToHex, hexToBytes } from '@noble/hashes/utils';
import { ml_dsa65 } from '@noble/post-quantum/ml-dsa.js';

// A native Stock gameplay key is scoped to a single network and session.
// The signing wallet and the requester receive only the public key. Losing
// browser storage must not make a driver's encrypted backup unrecoverable.
const version = 'sora-cars/scp1/gameplay/v1';
const encoder = new TextEncoder();
const iterations = 600_000;
const random = (size: number) => crypto.getRandomValues(new Uint8Array(size));

interface Backup {
  version: string;
  network: string;
  sessionId: string;
  salt: string;
  iv: string;
  ciphertext: string;
}
export class GameplayKeyError extends Error {}
function check(valid: unknown): asserts valid {
  if (!valid) throw new GameplayKeyError('Check the gameplay passphrase, backup and session ID.');
}
function parse(text: string, network: string, sessionId: string): Backup {
  check(text.length <= 2048);
  const data = JSON.parse(text) as Backup;
  check(data?.version === version && data.network === network && data.sessionId === sessionId
    && Object.keys(data).sort().join(',') === 'ciphertext,iv,network,salt,sessionId,version'
    && typeof data.salt === 'string' && /^[0-9a-f]{32}$/u.test(data.salt)
    && typeof data.iv === 'string' && /^[0-9a-f]{24}$/u.test(data.iv)
    && typeof data.ciphertext === 'string' && /^[0-9a-f]{96}$/u.test(data.ciphertext));
  return data;
}

export async function gameplayKey(network: string, sessionId: string, passphrase: string, restore?: string, drive = false) {
  if (!globalThis.isSecureContext || !crypto.subtle || !navigator.locks) {
    throw new GameplayKeyError('Use an HTTPS browser with private local storage and Web Locks.');
  }
  if (passphrase.length < 12 || passphrase.length > 256 || !passphrase.trim()) {
    throw new GameplayKeyError('Choose a separate gameplay passphrase of 12 to 256 characters.');
  }
  const context = [version, network, sessionId].join('/');
  return navigator.locks.request(context, async () => {
    try {
      const stored = localStorage.getItem(context);
      if (stored !== null && restore !== undefined && restore.trim() !== stored) {
        throw new GameplayKeyError('A different gameplay key is already stored for this race.');
      }
      const existing = stored ?? restore;
      if (drive && existing === undefined) throw new GameplayKeyError('Restore the original encrypted gameplay backup for this race.');
      const backup = existing !== undefined ? parse(existing, network, sessionId) : null;
      const salt = backup ? new Uint8Array(hexToBytes(backup.salt)) : random(16);
      const iv = backup ? new Uint8Array(hexToBytes(backup.iv)) : random(12);
      const password = encoder.encode(passphrase);
      const material = await crypto.subtle.importKey('raw', password, 'PBKDF2', false, ['deriveKey'])
        .finally(() => password.fill(0));
      const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', iterations, salt }, material,
        { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
      const algorithm = { name: 'AES-GCM', iv, additionalData: encoder.encode(context) };
      const seed = backup ? new Uint8Array(await crypto.subtle.decrypt(algorithm, key, new Uint8Array(hexToBytes(backup.ciphertext)))) : random(32);
      try {
        check(seed.length === 32);
        const ciphertext = backup?.ciphertext ?? bytesToHex(new Uint8Array(await crypto.subtle.encrypt(algorithm, key, seed)));
        const encrypted = JSON.stringify({ version, network, sessionId, salt: bytesToHex(salt), iv: bytesToHex(iv), ciphertext });
        if (stored === null) localStorage.setItem(context, encrypted);
        check(localStorage.getItem(context) === encrypted);
        const { publicKey, secretKey } = ml_dsa65.keygen(seed);
        if (!drive) secretKey.fill(0);
        // Recover the same opening on a different device from the encrypted
        // gameplay backup and the six original controls. Never send this key.
        let openingKey = drive ? await crypto.subtle.importKey('raw', seed,
          { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']) : null;
        let closed = !drive;
        const sign = (digest: Uint8Array) => {
          check(!closed && digest.length === 48);
          return ml_dsa65.sign(digest, secretKey);
        };
        return { publicKey, encrypted, driver: drive ? {
          signSignal: sign,
          signRecovery(digest: Uint8Array) {
            check(!closed && digest.length === 32);
            return ml_dsa65.sign(digest, secretKey);
          },
          async opening(epoch: string, tick: number, slot: number, selected?: readonly number[], commitment?: string) {
            const scope = JSON.stringify(['sora-cars/scp1/forced/v1', network, sessionId,
              bytesToHex(publicKey), epoch, tick, slot]);
            const name = context + '/controls/' + epoch + '/' + tick + '/' + slot;
            const additionalData = encoder.encode(scope);
            return navigator.locks.request(name, async () => {
              check(!closed && openingKey);
              let controls = selected && [...selected];
              // A second review must never destroy a previously signed opening.
              // Index by the ledger commitment so both can survive a lost response.
              const saved = commitment && localStorage.getItem(name + '/' + commitment);
              if (!controls) {
                if (!saved || !/^[a-f0-9]{68}$/u.test(saved)) {
                  throw new GameplayKeyError('Enter the same six controls used for the commitment on your original device.');
                }
                const bytes = new Uint8Array(hexToBytes(saved));
                controls = Array.from(new Uint8Array(await crypto.subtle.decrypt(
                  { name: 'AES-GCM', iv: bytes.slice(0, 12), additionalData }, key, bytes.slice(12))));
              }
              check(controls.length === 6 && controls.every(n => Number.isInteger(n) && n >= 0 && n < 64));
              const salt = new Uint8Array(await crypto.subtle.sign('HMAC', openingKey,
                encoder.encode(JSON.stringify([scope, controls]))));
              check(!closed);
              salt[31] |= 1;
              return { controls, salt, async retain(digest: string) {
                check(!closed);
                const iv = random(12);
                const bytes = new Uint8Array(await crypto.subtle.encrypt(
                  { name: 'AES-GCM', iv, additionalData }, key, Uint8Array.from(controls)));
                check(!closed);
                const ciphertext = bytesToHex(iv) + bytesToHex(bytes);
                localStorage.setItem(name + '/' + digest, ciphertext);
                check(localStorage.getItem(name + '/' + digest) === ciphertext);
              } };
            });
          },
          async signTerminal(digest: Uint8Array) {
            const bytes = digest.slice();
            return navigator.locks.request(context, () => {
              const name = context + '/terminal/' + bytesToHex(publicKey);
              const previous = localStorage.getItem(name);
              if (previous && previous !== bytesToHex(bytes)) throw new GameplayKeyError('A different terminal replay was signed on this device.');
              check(!closed);
              localStorage.setItem(name, bytesToHex(bytes));
              return sign(bytes);
            });
          },
          close() { closed = true; openingKey = null; secretKey.fill(0); },
        } : null };
      } finally { seed.fill(0); }
    } catch (error) {
      if (error instanceof GameplayKeyError) throw error;
      throw new GameplayKeyError('Unable to unlock or save the gameplay key. Check the passphrase and browser storage.');
    }
  });
}
