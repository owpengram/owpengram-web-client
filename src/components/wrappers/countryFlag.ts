import wrapEmojiText from '@lib/richTextProcessor/wrapEmojiText';
import {getCountryEmoji} from '@vendor/emoji';

// * OwpenGram's anonymous numbers: "+0" and eight digits, listed by the server as the virtual
// * country XO ("Anonymous Numbers"). Unlike Fragment's FT there is no emoji to stand for it,
// * and XO's regional indicators would just read as the letters "XO", so its flag is our own image.
export const ANONYMOUS_NUMBERS_ISO2 = 'XO';
export const ANONYMOUS_NUMBERS_COUNTRY_CODE = '0';

const COUNTRY_FLAG_IMAGES: Map<string, string> = new Map([
  [ANONYMOUS_NUMBERS_ISO2, 'assets/img/flags/anonymous-numbers.svg']
]);

/** The image a country's flag is drawn with instead of an emoji, if it has one */
export function getCountryFlagImageUrl(iso2: string) {
  return iso2 ? COUNTRY_FLAG_IMAGES.get(iso2.toUpperCase()) : undefined;
}

/** Whether a phone number (digits, with or without '+') is one of the anonymous "+0" numbers */
export function isAnonymousNumbersPhone(phone: string) {
  return !!phone && phone.replace(/\D/g, '').startsWith(ANONYMOUS_NUMBERS_COUNTRY_CODE);
}

/**
 * A country's flag where its emoji would go: the emoji as `wrapEmojiText` draws it, or, for a
 * country of our own, its image. The image takes the classes an emoji drawn as an image has, so
 * it is sized by the same rules wherever it is put.
 */
export default function wrapCountryFlag(iso2: string): DocumentFragment | HTMLImageElement {
  const url = getCountryFlagImageUrl(iso2);
  if(!url) {
    return wrapEmojiText(getCountryEmoji(iso2));
  }

  const img = document.createElement('img');
  img.src = url;
  // * the country's name is always written next to it
  img.alt = '';
  img.draggable = false;
  img.className = 'emoji emoji-image country-flag-image';
  return img;
}
