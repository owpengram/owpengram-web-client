/**
 * Email as an account identity, for a server with `TELESRV_EMAIL_SIGNUP_ENABLE`.
 *
 * Such a server has no SMS to send, so a login is started with an email address
 * instead of a phone number. The address travels as a synthetic "phone number":
 * `888` followed by the address, where letters and digits stay as they are and
 * the few punctuation marks an address may hold become a two-character escape
 * (`q` and a digit). That lets the ordinary `auth.sendCode` / `auth.signIn` /
 * `auth.signUp` calls carry it unchanged -- no new TL constructors.
 *
 * Must stay byte-for-byte identical to the server's `domain.EncodeEmailPhone`
 * and to the Android (`EmailSignupPhone`) and desktop encoders: the server
 * decodes what this produces, and finds an existing account by the decoded
 * address. A change on one side alone silently orphans every account.
 */

export const EMAIL_PHONE_PREFIX = '888';

/** The width of the server's `users.phone` column. */
export const MAX_EMAIL_PHONE_LENGTH = 200;

const ESCAPE = 'q';

const ENCODE: {[char: string]: string} = {
  '@': '0',
  '.': '1',
  '-': '2',
  '_': '3',
  '+': '4',
  [ESCAPE]: '5'
};

const DECODE: {[digit: string]: string} = {};
for(const char in ENCODE) {
  DECODE[ENCODE[char]] = char;
}

/** The same address always encodes to the same number, however it was typed. */
export function normalizeEmail(email: string) {
  return (email || '').trim().toLowerCase();
}

/**
 * The synthetic number for an email address, or undefined when there is none: an
 * address needs an `@`, may only hold `a-z 0-9 @ . - _ +`, and has to fit the
 * server's phone column once encoded.
 */
export function encodeEmailPhone(email: string): string | undefined {
  const normalized = normalizeEmail(email);
  if(!normalized || !normalized.includes('@')) {
    return;
  }

  let body = '';
  for(const char of normalized) {
    if((char >= 'a' && char <= 'z' && char !== ESCAPE) || (char >= '0' && char <= '9')) {
      body += char;
      continue;
    }

    const digit = ENCODE[char];
    if(digit === undefined) {
      return;
    }

    body += ESCAPE + digit;
  }

  const phone = EMAIL_PHONE_PREFIX + body;
  if(phone.length > MAX_EMAIL_PHONE_LENGTH) {
    return;
  }

  return phone;
}

/** The address a synthetic number stands for, or undefined if it is not one. */
export function decodeEmailPhone(phone: string, prefix = EMAIL_PHONE_PREFIX): string | undefined {
  const lower = (phone || '').trim().toLowerCase();
  if(!prefix || !lower.startsWith(prefix) || lower.length === prefix.length) {
    return;
  }

  const body = lower.slice(prefix.length);
  let email = '';
  for(let i = 0; i < body.length; ++i) {
    const char = body[i];
    if(char !== ESCAPE) {
      email += char;
      continue;
    }

    const decoded = DECODE[body[++i]];
    if(decoded === undefined) {
      return;
    }

    email += decoded;
  }

  if(!email.includes('@')) {
    return;
  }

  return email;
}

/**
 * Whether a number is one `encodeEmailPhone` made. Every encoded value holds a
 * letter (the `q` of the `@` escape) and a real phone number never does, so even
 * a real number that happens to start with 888 is not mistaken for one.
 */
export function isEmailSignupPhone(phone: string) {
  const lower = (phone || '').trim().toLowerCase();
  return lower.startsWith(EMAIL_PHONE_PREFIX) && /[a-z]/.test(lower);
}

/**
 * What to show for a number the login is for: the address when it stands for
 * one, the number as it is otherwise. The synthetic form is wire format only and
 * means nothing to a person.
 */
export function getPhoneForDisplay(phone: string) {
  return (isEmailSignupPhone(phone) && decodeEmailPhone(phone)) || phone;
}

/** The app config keys of an OwpenGram server that say how it identifies people. */
export type IdentityAppConfig = {
  owpengram_identity?: string,
  email_signup_enabled?: boolean,
  email_signup_phone_prefixes?: string[],
  owpengram_account_email?: string
};

/**
 * What identifies a person on the account's server (release/EMAIL_IDENTITY_CONTRACT.md):
 * the app config's `owpengram_identity` -- "email" or "phone", later "login" or "mnemonic".
 * A server too old to send it is an email server when `email_signup_enabled` is on, a
 * phone server otherwise. Official Telegram sends neither, so it is always "phone".
 */
export function getIdentityKind(appConfig: IdentityAppConfig | undefined): string {
  const kind = appConfig?.owpengram_identity;
  if(typeof(kind) === 'string' && kind) {
    return kind;
  }

  return appConfig?.email_signup_enabled ? 'email' : 'phone';
}

/**
 * Whether the account's server identifies people by email. Its `888…` phones are then only
 * MTProto stand-ins: never shown, copied, shared or put in a QR code, and people are added
 * and found by their email.
 */
export function isEmailIdentityServer(appConfig: IdentityAppConfig | undefined) {
  return getIdentityKind(appConfig) === 'email';
}

/**
 * The email a "share my contact" really gives on an email server (the server rewrites the
 * stand-in into it), or undefined on any other server or when the server has not said it.
 */
export function getOwnIdentityEmail(appConfig: IdentityAppConfig | undefined) {
  return isEmailIdentityServer(appConfig) ? appConfig.owpengram_account_email || undefined : undefined;
}

/**
 * Whether an account's phone is no phone number at all on an email server: it has one of the
 * prefixes `email_signup_phone_prefixes` ("888" when the server names none). That is either the
 * random stand-in an email server gives every account, or (v2) a peer's encoded email. Neither is
 * ever shown, dialled, copied or exported as a number; `getPeerEmail` tells which of the two it is,
 * and the own account shows its email (`owpengram_account_email`).
 */
export function isEmailSignupStandInPhone(
  appConfig: IdentityAppConfig | undefined,
  phone: string
) {
  if(!phone || !isEmailIdentityServer(appConfig)) {
    return false;
  }

  // * a vCard writes the number as people do: "+888 123-45 67"
  const digits = phone.replace(/[\s+\-()]/g, '');
  return (appConfig.email_signup_phone_prefixes ?? [EMAIL_PHONE_PREFIX]).some((prefix) => prefix && digits.startsWith(prefix));
}

function getStandInPrefixes(appConfig: IdentityAppConfig | undefined) {
  const prefixes = appConfig?.email_signup_phone_prefixes?.filter(Boolean);
  return prefixes?.length ? prefixes : [EMAIL_PHONE_PREFIX];
}

/**
 * The email an encoded value of `user.phone` stands for (release/EMAIL_IDENTITY_CONTRACT.md, v2):
 * one of the stand-in prefixes, at least one letter `a-z`, and an address with exactly one `@` once
 * decoded. A prefix followed by digits only is a stand-in and gives undefined, as does any real
 * number -- a phone never holds a letter, so this needs no server check.
 */
export function decodeIdentityEmail(phone: string, prefixes: string[] = [EMAIL_PHONE_PREFIX]): string | undefined {
  const lower = (phone || '').trim().toLowerCase();
  if(!/[a-z]/.test(lower)) {
    return;
  }

  for(const prefix of prefixes) {
    const email = decodeEmailPhone(lower, prefix);
    if(email && email.indexOf('@') === email.lastIndexOf('@') && email.indexOf('@') > 0 && !email.endsWith('@')) {
      return email;
    }
  }
}

/**
 * What a user's `phone` is on the account's server, decoded first (release/EMAIL_IDENTITY_CONTRACT.md, v2):
 * - `email`: on an email server, a peer's encoded email -- shown as their email, as Telegram shows a number;
 * - `stand-in`: on an email server, a prefix and digits only -- never shown;
 * - `phone`: a real number (phone servers, Telegram), shown as stock does;
 * - undefined: no phone at all.
 */
export function getIdentityPhone(
  appConfig: IdentityAppConfig | undefined,
  phone: string
): {kind: 'email', email: string} | {kind: 'stand-in'} | {kind: 'phone', phone: string} | undefined {
  if(!phone) {
    return;
  }

  if(!isEmailIdentityServer(appConfig)) {
    return {kind: 'phone', phone};
  }

  const email = decodeIdentityEmail(phone, getStandInPrefixes(appConfig));
  if(email) {
    return {kind: 'email', email};
  }

  return isEmailSignupStandInPhone(appConfig, phone) ? {kind: 'stand-in'} : {kind: 'phone', phone};
}

/** A peer's email on an email server, decoded from their `user.phone`; undefined anywhere else. */
export function getPeerEmail(appConfig: IdentityAppConfig | undefined, phone: string) {
  const identity = getIdentityPhone(appConfig, phone);
  return identity?.kind === 'email' ? identity.email : undefined;
}

/**
 * Whether a search query is a whole email address (`name@host.tld`), the only kind an email server
 * looks a person up by: never by a part of one, as Telegram never matches a part of a number.
 */
export function isFullEmailQuery(query: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@.]{2,}$/.test((query || '').trim()) && encodeEmailPhone(query) !== undefined;
}

function escapeVcardValue(value: string) {
  return (value || '').replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([,;])/g, '\\$1');
}

/**
 * The vCard a contact of an email server goes with, its email in place of a number: shared with
 * `phone_number` "" (release/EMAIL_IDENTITY_CONTRACT.md, v2), as the server does for one's own.
 */
export function buildEmailVcard(firstName: string, lastName: string, email: string) {
  // * the name goes as FN only: the message carries it already, and an N would be listed again under it
  return [
    'BEGIN:VCARD',
    'VERSION:3.0',
    `FN:${escapeVcardValue([firstName, lastName].filter(Boolean).join(' '))}`,
    `EMAIL:${email}`,
    'END:VCARD'
  ].join('\r\n');
}
