import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

let ephemeralFallbackKey: Buffer | null = null;

function readOrCreatePersistedSecret(): string | null {
  const candidates = [
    path.resolve(process.cwd(), '../../ws-content/.bridge_secret'),
    path.resolve(process.cwd(), 'ws-content/.bridge_secret'),
  ];
  for (const p of candidates) {
    try {
      if (fs.existsSync(p)) {
        const val = fs.readFileSync(p, 'utf8').trim();
        if (val.length >= 16) return val;
      }
    } catch {
      // ignore
    }
  }
  const generated = crypto.randomBytes(32).toString('hex');
  for (const p of candidates) {
    try {
      if (fs.existsSync(path.dirname(p))) {
        fs.writeFileSync(p, generated, { mode: 0o600 });
        return generated;
      }
    } catch {
      // ignore
    }
  }
  return null;
}

function getEncryptionKey(): Buffer {
  const secret =
    process.env.API_ENCRYPTION_SECRET?.trim() ||
    process.env.WORKSHOP_ADMIN_BRIDGE_SECRET?.trim() ||
    process.env.WS_SECRET_KEY?.trim() ||
    readOrCreatePersistedSecret() ||
    '';

  if (secret) {
    return crypto.scryptSync(secret, 'bk-scanai-api-key-salt-v1', 32);
  }
  if (!ephemeralFallbackKey) {
    ephemeralFallbackKey = crypto.randomBytes(32);
  }
  return ephemeralFallbackKey;
}

export function encryptSecret(plaintext: string): string {
  const iv = crypto.randomBytes(12);
  const key = getEncryptionKey();
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1:${iv.toString('base64')}:${tag.toString('base64')}:${encrypted.toString('base64')}`;
}

export function decryptSecret(payload: string | null | undefined): string | null {
  if (!payload || typeof payload !== 'string') return null;
  const parts = payload.split(':');
  if (parts.length !== 4 || parts[0] !== 'v1') return null;
  try {
    const iv = Buffer.from(parts[1], 'base64');
    const tag = Buffer.from(parts[2], 'base64');
    const ciphertext = Buffer.from(parts[3], 'base64');
    const key = getEncryptionKey();
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
    return decrypted.toString('utf8');
  } catch {
    return null;
  }
}

export function maskSecretKey(rawKey: string | null | undefined): string | null {
  if (!rawKey) return null;
  const clean = rawKey.trim();
  if (!clean) return null;
  if (clean.length <= 4) return '••••';
  return `••••${clean.slice(-4)}`;
}
