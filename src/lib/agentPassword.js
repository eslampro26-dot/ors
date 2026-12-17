// Agent password generation — SERVER ONLY.
//
// Passwords are never typed by the admin and never stored in readable form.
// The server generates one, shows it to the admin exactly once, and keeps only
// the bcrypt hash. This file must not be imported by a client component.

import crypto from 'node:crypto';

// No 0/O/1/l/I: these get misread when the password is copied from the screen
// by hand or read out over the phone.
const ALPHABET = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateAgentPassword(length = 12) {
  const bytes = crypto.randomBytes(length);
  let password = '';
  for (let i = 0; i < length; i += 1) {
    password += ALPHABET[bytes[i] % ALPHABET.length];
  }
  return password;
}
