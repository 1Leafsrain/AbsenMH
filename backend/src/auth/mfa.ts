// Time-based one-time passwords (RFC 6238, SHA-1, 6 digits, 30 seconds) built on node:crypto, so signing in needs no new
// dependency and no third-party service. The secret is stored encrypted; recovery codes are stored hashed.
import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes } from 'node:crypto';
import { loadConfig } from '../config.js';

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const PERIOD_SECONDS = 30;
const DIGITS = 6;
/** One step either side of now, for a phone clock that is a little off. */
const WINDOW = 1;
export const ISSUER = 'Sistem Informasi Sekolah';

export function base32(bytes: Buffer): string {
  let bits = 0;
  let value = 0;
  let out = '';
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += ALPHABET[(value << (5 - bits)) & 31];
  return out;
}

export function fromBase32(text: string): Buffer {
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const char of text.toUpperCase().replace(/[^A-Z2-7]/g, '')) {
    value = (value << 5) | ALPHABET.indexOf(char);
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

export const newSecret = () => randomBytes(20);

export function codeAt(secret: Buffer, step: number): string {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const mac = createHmac('sha1', secret).update(counter).digest();
  const offset = mac[mac.length - 1] & 15;
  const binary = mac.readUInt32BE(offset) & 0x7fffffff;
  return String(binary % 10 ** DIGITS).padStart(DIGITS, '0');
}

export const stepOf = (now = Date.now()) => Math.floor(now / 1000 / PERIOD_SECONDS);

/** The step the code belongs to, or null. A step at or before `lastUsedStep` is refused, so a code works once. */
export function checkTotp(secret: Buffer, code: string, lastUsedStep: number | null, now = Date.now()): number | null {
  if (!/^\d{6}$/.test(code)) return null;
  const current = stepOf(now);
  let found: number | null = null;
  // Compare every candidate so the time taken does not reveal which step matched.
  for (let step = current - WINDOW; step <= current + WINDOW; step++) {
    if (codeAt(secret, step) === code && found === null) found = step;
  }
  if (found === null || (lastUsedStep !== null && found <= lastUsedStep)) return null;
  return found;
}

export function otpauthUri(email: string, secret: Buffer): string {
  const label = encodeURIComponent(`${ISSUER}:${email}`);
  const query = new URLSearchParams({ secret: base32(secret), issuer: ISSUER, algorithm: 'SHA1', digits: String(DIGITS), period: String(PERIOD_SECONDS) });
  return `otpauth://totp/${label}?${query}`;
}

// -- Secret at rest -------------------------------------------------------------------------------

/** Development and tests use a fixed key because their data is synthetic. Production must set its own. */
function key(): Buffer {
  const configured = loadConfig().mfaEncryptionKey;
  if (configured) {
    const bytes = Buffer.from(configured, 'base64');
    if (bytes.length !== 32) throw new Error('MFA_ENCRYPTION_KEY must be 32 bytes in base64.');
    return bytes;
  }
  if (loadConfig().production) throw new Error('Missing environment variable MFA_ENCRYPTION_KEY');
  return createHash('sha256').update('school-platform development mfa key').digest();
}

/** The user id is authenticated with the secret, so a ciphertext cannot be moved to another account. */
export function seal(secret: Buffer, userId: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key(), iv);
  cipher.setAAD(Buffer.from(userId));
  const body = Buffer.concat([cipher.update(secret), cipher.final()]);
  return ['v1', iv.toString('base64url'), cipher.getAuthTag().toString('base64url'), body.toString('base64url')].join('.');
}

export function open(sealed: string, userId: string): Buffer {
  const [version, iv, tag, body] = sealed.split('.');
  if (version !== 'v1' || !iv || !tag || !body) throw new Error('Unknown secret format.');
  const decipher = createDecipheriv('aes-256-gcm', key(), Buffer.from(iv, 'base64url'));
  decipher.setAAD(Buffer.from(userId));
  decipher.setAuthTag(Buffer.from(tag, 'base64url'));
  return Buffer.concat([decipher.update(Buffer.from(body, 'base64url')), decipher.final()]);
}

// -- Recovery codes -------------------------------------------------------------------------------

export const RECOVERY_CODES = 8;

/** Ten letters and digits shown as `ABCDE-FGHIJ`. */
export function newRecoveryCode(): string {
  const text = base32(randomBytes(7)).slice(0, 10);
  return `${text.slice(0, 5)}-${text.slice(5)}`;
}

export const normalizeRecovery = (code: string) => code.toUpperCase().replace(/[^A-Z2-7]/g, '');
export const hashRecovery = (code: string) => createHash('sha256').update(normalizeRecovery(code)).digest('hex');
export const looksLikeRecovery = (code: string) => normalizeRecovery(code).length === 10;
