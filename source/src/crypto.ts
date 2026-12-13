import { ENC } from './enc';

const te = new TextEncoder();

function fromB64(s: string): Uint8Array {
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export async function openStories(password: string): Promise<string> {
  const subtle = window.crypto && window.crypto.subtle;
  if (!subtle) throw new Error('no-webcrypto');
  const base = await subtle.importKey('raw', te.encode(password) as unknown as BufferSource, 'PBKDF2', false, ['deriveKey']);
  const key = await subtle.deriveKey(
    { name: 'PBKDF2', salt: fromB64(ENC.salt) as unknown as BufferSource, iterations: ENC.iter, hash: 'SHA-256' },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['decrypt'],
  );
  const plain = await subtle.decrypt(
    { name: 'AES-GCM', iv: fromB64(ENC.iv) as unknown as BufferSource },
    key,
    fromB64(ENC.ct) as unknown as BufferSource,
  );
  return new TextDecoder().decode(plain);
}
