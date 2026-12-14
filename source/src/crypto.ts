import { ENC } from './enc';

const te = new TextEncoder();

function fromB64(s: string): Uint8Array {
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function deriveKey(password: string): Promise<CryptoKey> {
  const subtle = window.crypto && window.crypto.subtle;
  if (!subtle) throw new Error('no-webcrypto');
  const base = await subtle.importKey('raw', te.encode(password) as unknown as BufferSource, 'PBKDF2', false, ['deriveKey']);
  return subtle.deriveKey(
    { name: 'PBKDF2', salt: fromB64(ENC.salt) as unknown as BufferSource, iterations: ENC.iter, hash: 'SHA-256' },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['decrypt'],
  );
}

async function decryptWith(key: CryptoKey): Promise<string> {
  const plain = await window.crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: fromB64(ENC.iv) as unknown as BufferSource },
    key,
    fromB64(ENC.ct) as unknown as BufferSource,
  );
  return new TextDecoder().decode(plain);
}

// يفتح الحكايات بالباسورد، وبيرجّع المفتاح عشان يتحفظ ويفضل الموقع مفتوح.
export async function openStories(password: string): Promise<{ text: string; key: CryptoKey }> {
  const key = await deriveKey(password);
  const text = await decryptWith(key);
  return { text, key };
}

export async function openWithSavedKey(key: CryptoKey): Promise<string> {
  return decryptWith(key);
}
