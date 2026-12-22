import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCipheriv, createDecipheriv } from 'node:crypto';
import { readFileSync } from 'node:fs';
import CryptoJS from 'crypto-js';
import { encodeChatText, decodeChatText } from '../src/utilities/chatCodec.ts';

// Existing public legacy key, used only for synthetic compatibility fixtures.
const source = readFileSync(new URL('../src/utilities/chatCodec.ts', import.meta.url), 'utf8');
const key = source.match(/const legacyKey = "([^"]+)";/)[1];
const raw = Buffer.from(key, 'utf8');
const examples = ['Привет, Бико!', 'Сәлем, әлем! 👋', 'One two three', 'Строка\nНовая строка', '1234567890123456'];
test('web can read legacy Android (AES-128-ECB / PKCS padding / Base64)', () => {
  for (const text of examples) {
    const cipher = createCipheriv('aes-128-ecb', raw, null);
    const encrypted = Buffer.concat([cipher.update(text, 'utf8'), cipher.final()]).toString('base64');
    assert.equal(decodeChatText(encrypted), text);
  }
});
test('new web messages are readable by original Android format', () => {
  for (const text of examples) {
    const encrypted = encodeChatText(text);
    const decipher = createDecipheriv('aes-128-ecb', raw, null);
    assert.equal(Buffer.concat([decipher.update(Buffer.from(encrypted, 'base64')), decipher.final()]).toString('utf8'), text);
  }
});
test('existing web messages still read with original salted format', () => {
  for (const text of examples) assert.equal(decodeChatText(CryptoJS.AES.encrypt(text, key).toString()), text);
});
test('malformed/unsupported messages fail closed without exposing raw text', () => {
  for (const input of [null, undefined, {}, [], '', 'plain text', 'YWJjZA==', 'AAAAAAAAAAAAAAAAAAAAAA==', 'A'.repeat(131076)]) {
    assert.equal(decodeChatText(input), null);
  }
  assert.throws(() => encodeChatText('   '));
});
