// "Generate" for temporary passwords (F04): 10 random characters, always with a letter and a
// digit, and without the look-alikes i, l, o, 0 and 1. Uses the secure random generator that
// browsers and Node share.
const CHARS = 'abcdefghjkmnpqrstuvwxyz23456789'; // 31 characters
const LENGTH = 10;

function randomChar() {
  for (;;) {
    const [byte] = globalThis.crypto.getRandomValues(new Uint8Array(1));
    if (byte < 248) return CHARS[byte % CHARS.length]; // 248 = 8 x 31: every character equally likely
  }
}

export function generateTempPassword() {
  for (;;) {
    const password = Array.from({ length: LENGTH }, randomChar).join('');
    if (/[a-z]/.test(password) && /[0-9]/.test(password)) return password;
  }
}
