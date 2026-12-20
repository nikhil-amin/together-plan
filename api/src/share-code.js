const { randomInt } = require('node:crypto');

// No 0/O or 1/I/L, so a code read out over the phone can't be mistaken.
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const LENGTH = 6;

function newShareCode() {
    let code = '';
    for (let i = 0; i < LENGTH; i++) code += ALPHABET[randomInt(ALPHABET.length)];
    return code;
}

/** Upper-cases a typed code and drops spaces and dashes. Returns null if it can't be a code. */
function normalizeShareCode(input) {
    if (typeof input !== 'string') return null;
    const code = input.toUpperCase().replace(/[\s-]/g, '');
    return new RegExp(`^[${ALPHABET}]{${LENGTH}}$`).test(code) ? code : null;
}

module.exports = { newShareCode, normalizeShareCode, ALPHABET, LENGTH };
