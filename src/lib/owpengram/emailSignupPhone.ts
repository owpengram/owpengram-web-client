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
export function decodeEmailPhone(phone: string): string | undefined {
  const lower = (phone || '').trim().toLowerCase();
  if(!lower.startsWith(EMAIL_PHONE_PREFIX) || lower.length === EMAIL_PHONE_PREFIX.length) {
    return;
  }

  const body = lower.slice(EMAIL_PHONE_PREFIX.length);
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
 * Whether an account's phone is the random stand-in an email server gives every account
 * (prefixes `email_signup_phone_prefixes`, "888" when the server names none). Such a
 * number means nothing to people: the own account shows its email
 * (`owpengram_account_email`) and other people's are not shown.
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
