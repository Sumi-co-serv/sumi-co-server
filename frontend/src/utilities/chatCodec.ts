import CryptoJS from "crypto-js";

// This public, legacy client key already exists in both original clients.
// Compatibility only: this is NOT end-to-end encryption or an access boundary.
const legacyKey = "mySuperSecret123";
const rawKey = CryptoJS.enc.Utf8.parse(legacyKey);
const blockSize = 16;

function byteAt(value: CryptoJS.lib.WordArray, index: number): number {
  return (value.words[index >>> 2] >>> (24 - (index % 4) * 8)) & 255;
}

function validUnpad(value: CryptoJS.lib.WordArray): string {
  if (value.sigBytes < blockSize || value.sigBytes % blockSize !== 0) {
    throw new Error("Invalid block length");
  }
  const pad = byteAt(value, value.sigBytes - 1);
  if (pad < 1 || pad > blockSize) throw new Error("Invalid padding");
  for (let i = 1; i <= pad; i++) {
    if (byteAt(value, value.sigBytes - i) !== pad) throw new Error("Invalid padding");
  }
  value.sigBytes -= pad;
  value.clamp();
  const text = CryptoJS.enc.Utf8.stringify(value);
  if (!text.trim()) throw new Error("Empty message");
  return text;
}

// Android HandshakeEncryption uses raw AES key, ECB with PKCS5/7 padding,
// Base64 without line breaks. New web messages use the same wire format.
export function encodeChatText(text: string): string {
  if (!text.trim()) throw new Error("Empty message");
  return CryptoJS.AES.encrypt(text, rawKey, {
    mode: CryptoJS.mode.ECB,
    padding: CryptoJS.pad.Pkcs7,
  }).ciphertext.toString(CryptoJS.enc.Base64);
}

// Historical web messages used CryptoJS passphrase/OpenSSL salted CBC.
// Existing Android messages use raw-key AES ECB. Recognize both explicitly.
export function decodeChatText(encoded: unknown): string | null {
  if (typeof encoded !== "string" || !encoded.length || encoded.length > 131072 ||
      encoded.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)) return null;
  try {
    const data = CryptoJS.enc.Base64.parse(encoded);
    if (CryptoJS.enc.Base64.stringify(data) !== encoded || data.sigBytes % blockSize !== 0) return null;
    const isSalted = data.sigBytes >= 32 && data.words[0] === 0x53616c74 && data.words[1] === 0x65645f5f;
    const decoded = isSalted
      ? CryptoJS.AES.decrypt(encoded, legacyKey, { padding: CryptoJS.pad.NoPadding })
      : CryptoJS.AES.decrypt(CryptoJS.lib.CipherParams.create({ ciphertext: data }), rawKey,
          { mode: CryptoJS.mode.ECB, padding: CryptoJS.pad.NoPadding });
    return validUnpad(decoded);
  } catch {
    return null;
  }
}
