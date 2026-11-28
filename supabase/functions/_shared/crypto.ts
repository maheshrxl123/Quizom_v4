/**
 * AES-256-GCM encryption/decryption helpers for Quizom Credential Vault.
 * Accepts either 64-char hex or base64-encoded 32-byte key material.
 */

function decodeKeyBytes(rawKey: string): Uint8Array {
  const trimmed = rawKey.trim();
  if (/^[0-9a-fA-F]{64}$/.test(trimmed)) {
    const out = new Uint8Array(32);
    for (let i = 0; i < 32; i++) {
      out[i] = parseInt(trimmed.slice(i * 2, i * 2 + 2), 16);
    }
    return out;
  }
  const binary = atob(trimmed);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  if (bytes.length !== 32) {
    throw new Error('APP_ENCRYPTION_KEY must decode to exactly 32 bytes (256 bits).');
  }
  return bytes;
}

function toBase64(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin);
}

function fromBase64(b64: string): Uint8Array {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

async function importAesKey(rawKey: string, usages: KeyUsage[]): Promise<CryptoKey> {
  const keyBytes = decodeKeyBytes(rawKey);
  return await crypto.subtle.importKey('raw', keyBytes.buffer as ArrayBuffer, { name: 'AES-GCM' }, false, usages);
}

export async function encryptSecret(plaintext: string, rawKey: string): Promise<{ ciphertext: string; nonce: string }> {
  const key = await importAesKey(rawKey, ['encrypt']);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encoded = new TextEncoder().encode(plaintext);
  const encrypted = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, encoded);
  return {
    ciphertext: toBase64(new Uint8Array(encrypted)),
    nonce: toBase64(iv),
  };
}

export async function decryptSecret(
  ciphertextB64: string,
  nonceB64: string,
  rawKey: string,
  previousRawKey?: string,
): Promise<string> {
  const ciphertext = fromBase64(ciphertextB64);
  const iv = fromBase64(nonceB64);

  try {
    const key = await importAesKey(rawKey, ['decrypt']);
    const decrypted = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: iv.buffer as ArrayBuffer },
      key,
      ciphertext.buffer as ArrayBuffer,
    );
    return new TextDecoder().decode(decrypted);
  } catch (err) {
    if (previousRawKey && previousRawKey.trim().length > 0) {
      const prevKey = await importAesKey(previousRawKey, ['decrypt']);
      const decrypted = await crypto.subtle.decrypt(
        { name: 'AES-GCM', iv: iv.buffer as ArrayBuffer },
        prevKey,
        ciphertext.buffer as ArrayBuffer,
      );
      return new TextDecoder().decode(decrypted);
    }
    throw err;
  }
}

export function maskLast4(secret: string): string {
  const trimmed = secret.trim();
  if (trimmed.length <= 4) return '****';
  return trimmed.slice(-4);
}
