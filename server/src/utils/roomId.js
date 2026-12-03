import { randomInt } from 'node:crypto';

// No i, l, o to avoid look-alikes when read aloud or typed.
const ALPHABET = 'abcdefghjkmnpqrstuvwxyz';
const group = (n) => Array.from({ length: n }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');

export const generateRoomId = () => `${group(3)}-${group(4)}-${group(3)}`;
