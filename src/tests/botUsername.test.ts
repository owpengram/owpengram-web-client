import {describe, expect, test} from 'vitest';
import {
  cleanSuggestedBotUsername,
  fitBotUsername,
  getMissingBotUsernameEnding
} from '@components/popups/createBot/botUsername';

describe('a managed bot\'s username', () => {
  test('gets `bot` added only as far as it does not end with it already', () => {
    expect(getMissingBotUsernameEnding('')).toBe('bot');
    expect(getMissingBotUsernameEnding('weather')).toBe('bot');
    expect(getMissingBotUsernameEnding('weather_b')).toBe('ot');
    expect(getMissingBotUsernameEnding('weather_bo')).toBe('t');
    expect(getMissingBotUsernameEnding('weatherbot')).toBe('');
    expect(getMissingBotUsernameEnding('WeatherBot')).toBe('');
  });

  test('takes the shortest completion of the endings the server allows', () => {
    const endings = ['bot', 'ai', 'agent'];
    expect(getMissingBotUsernameEnding('weathera', endings)).toBe('i');
    expect(getMissingBotUsernameEnding('weather_ai', endings)).toBe('');
    expect(getMissingBotUsernameEnding('weather', endings)).toBe('bot'); // nothing begun: the first, `bot`
  });

  test('keeps what fits with the ending it still needs', () => {
    expect(fitBotUsername('a'.repeat(40), ['bot'])).toBe('a'.repeat(29));
    expect(fitBotUsername('a'.repeat(29) + 'bot', ['bot'])).toBe('a'.repeat(29) + 'bot');
  });

  test('comes from a link without its `@` or what a username cannot hold', () => {
    expect(cleanSuggestedBotUsername('@weatherbot')).toBe('weatherbot');
    expect(cleanSuggestedBotUsername('weather.bot')).toBe('weatherbot');
    expect(cleanSuggestedBotUsername(undefined)).toBe('');
  });
});
