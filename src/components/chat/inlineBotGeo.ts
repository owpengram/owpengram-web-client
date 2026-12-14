import type {GeoPoint} from '@layer';
import type {AppManagers} from '@lib/managers';
import confirmationPopup from '@components/confirmationPopup';

// * a position this fresh is good for the next query: the results are of a place, not of a step
const POSITION_MAX_AGE = 60_000;
const POSITION_TIMEOUT = 10_000;

// * the bots told no in this tab: not asked again until a reload — Android asks each time it meets the bot again,
// * and a query must never wait on a popup per keystroke
const declinedBots = new Set<BotId>();
const askingBots = new Map<BotId, Promise<boolean>>();
let lastPosition: {promise: Promise<GeoPoint.geoPoint | undefined>, time: number};

async function isGeolocationBlocked() {
  if(!navigator.geolocation) {
    return true;
  }

  try {
    const status = await navigator.permissions?.query({name: 'geolocation'});
    return status?.state === 'denied';
  } catch{
    return false;
  }
}

function getPosition() {
  if(lastPosition && (Date.now() - lastPosition.time) < POSITION_MAX_AGE) {
    return lastPosition.promise;
  }

  const entry: typeof lastPosition = lastPosition = {promise: undefined, time: Date.now()};
  return entry.promise = new Promise<GeoPoint.geoPoint | undefined>((resolve) => {
    navigator.geolocation.getCurrentPosition((position) => {
      const {latitude: lat, longitude: long, accuracy} = position.coords;
      resolve({
        _: 'geoPoint',
        lat,
        long,
        access_hash: 0,
        accuracy_radius: accuracy ? Math.round(accuracy) : undefined
      });
    }, () => {
      // * no position this time: the next query tries again
      if(lastPosition === entry) {
        lastPosition = undefined;
      }

      resolve(undefined);
    }, {
      enableHighAccuracy: false,
      maximumAge: POSITION_MAX_AGE,
      timeout: POSITION_TIMEOUT
    });
  });
}

function askPermission(managers: AppManagers, botId: BotId) {
  let promise = askingBots.get(botId);
  if(promise) {
    return promise;
  }

  promise = managers.appBotsManager.readBotInternalStorage(botId, 'inlineGeoPermission').then(async(stored) => {
    if(stored === 'true') {
      return true;
    }

    try {
      await confirmationPopup({
        peerId: botId.toPeerId(false),
        titleLangKey: 'ShareYouLocationTitle',
        descriptionLangKey: 'ShareYouLocationInline',
        button: {
          langKey: 'OK'
        }
      });
    } catch{
      declinedBots.add(botId);
      return false;
    }

    await managers.appBotsManager.writeBotInternalStorage(botId, 'inlineGeoPermission', 'true');
    return true;
  }).finally(() => {
    askingBots.delete(botId);
  });

  askingBots.set(botId, promise);
  return promise;
}

/**
 * Where the user is, for the inline query of a bot that asks for it (`bot_inline_geo`), as the official apps send it:
 * once the user allows it for the bot — asked once, the answer kept for the account. Nothing when the browser has no
 * position to give, the user said no, or the position does not come in time: the query goes without it.
 */
export default async function getInlineBotGeoPoint(managers: AppManagers, botId: BotId): Promise<GeoPoint.geoPoint | undefined> {
  if(declinedBots.has(botId) || await isGeolocationBlocked()) {
    return;
  }

  if(!(await askPermission(managers, botId))) {
    return;
  }

  return getPosition();
}

/** Forget what this tab remembered: for the tests. */
export function resetInlineBotGeo() {
  declinedBots.clear();
  askingBots.clear();
  lastPosition = undefined;
}
