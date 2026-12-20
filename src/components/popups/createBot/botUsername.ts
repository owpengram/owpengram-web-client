export const BOT_USERNAME_SUFFIX = 'bot';
export const MAX_FULL_BOT_USERNAME_LENGTH = 32; // the typed part and the ending added to it

/**
 * What has to be added to a typed username for it to end the way a bot's does: `bot`, or one of the
 * server's `bot_allowed_suffixes`. What the field already ends with counts, so `my_bo` takes `t`
 * and `mybot` (a link's suggested username, say) takes nothing - not a second `bot`. The shortest
 * completion wins, `..a` becoming `..ai`, not `..agent` (tdesktop's `MissingBotUsernameEnding`).
 */
export function getMissingBotUsernameEnding(value: string, endings: string[] = [BOT_USERNAME_SUFFIX]) {
  let result: string, resultOverlap = 0;
  const lower = value.toLowerCase();
  for(const ending of endings) {
    for(let k = Math.min(lower.length, ending.length); k > 0; --k) {
      if(lower.slice(-k) !== ending.slice(0, k)) {
        continue;
      }

      const rest = ending.slice(k);
      if(
        result === undefined ||
        rest.length < result.length ||
        (rest.length === result.length && k > resultOverlap)
      ) {
        result = rest;
        resultOverlap = k;
      }
      break;
    }
  }

  return result ?? endings[0];
}

/**
 * As much of the typed username as fits together with the ending it still needs: `..b` leaves room
 * for `ot`, `..bot` for nothing - a fixed limit for the whole `bot` would block typing the very `b`
 * that shortens it
 */
export function fitBotUsername(value: string, endings: string[]) {
  while(value && value.length + getMissingBotUsernameEnding(value, endings).length > MAX_FULL_BOT_USERNAME_LENGTH) {
    value = value.slice(0, -1);
  }

  return value;
}

/** A suggested username as the field holds it: without the `@` a link may put before it */
export function cleanSuggestedBotUsername(username?: string) {
  return (username || '').replace(/^@+/, '').replace(/[^a-zA-Z0-9_]/g, '');
}
