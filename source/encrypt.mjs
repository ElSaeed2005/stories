// يحوّل ملف stories.txt إلى نسخة مشفّرة (source/src/enc.ts) بالباسورد.
// الاستخدام:  node source/encrypt.mjs stories.txt "الباسورد"
import { readFileSync, writeFileSync } from 'node:fs';
import { webcrypto as crypto } from 'node:crypto';

const [, , file, pass] = process.argv;
if (!file || !pass) {
  console.error('الاستخدام: node source/encrypt.mjs stories.txt "الباسورد"');
  process.exit(1);
}
const enc = new TextEncoder();
const salt = crypto.getRandomValues(new Uint8Array(16));
const iv = crypto.getRandomValues(new Uint8Array(12));
const base = await crypto.subtle.importKey('raw', enc.encode(pass), 'PBKDF2', false, ['deriveKey']);
const key = await crypto.subtle.deriveKey(
  { name: 'PBKDF2', salt, iterations: 310000, hash: 'SHA-256' },
  base, { name: 'AES-GCM', length: 256 }, false, ['encrypt']
);
const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(readFileSync(file, 'utf8')));
const b64 = (u8) => Buffer.from(u8).toString('base64');
const out = { v: 1, iter: 310000, salt: b64(salt), iv: b64(iv), ct: b64(new Uint8Array(ct)) };
writeFileSync('source/src/enc.ts', `export const ENC = ${JSON.stringify(out)};\n`);
console.log('اتكتب source/src/enc.ts');
