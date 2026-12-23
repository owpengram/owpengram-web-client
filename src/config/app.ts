/*
 * Originally from:
 * https://github.com/zhukov/webogram
 * Copyright (C) 2014 Igor Zhukov <igor.beatle@gmail.com>
 * https://github.com/zhukov/webogram/blob/master/LICENSE
 */

import type {TrueDcId} from '@types';
import {BASE_DC_ID} from '@lib/accounts/authKeyFingerprint';

// Empty for a self-hosted build: nothing it is served from is an official
// Telegram domain, so the "main domain" branch below -- which swaps in
// Webogram's own api_id/hash and push key -- must never fire, whatever host
// this ends up on.
export const MAIN_DOMAINS: string[] = [];
export const DEFAULT_BACKGROUND_SLUG = 'pattern';

const threads = Math.min(4, navigator.hardwareConcurrency ?? 4);

const App = {
  id: +import.meta.env.VITE_API_ID,
  hash: import.meta.env.VITE_API_HASH,
  pushServerKey: import.meta.env.VITE_PUSH_SERVER_KEY,
  version: import.meta.env.VITE_VERSION,
  versionFull: import.meta.env.VITE_VERSION_FULL,
  build: +import.meta.env.VITE_BUILD,
  langPackVersion: +import.meta.env.VITE_LANG_PACK_VERSION,
  langPack: 'webk',
  langPackCode: 'en',
  domains: MAIN_DOMAINS,
  baseDcId: BASE_DC_ID as TrueDcId,
  isMainDomain: MAIN_DOMAINS.includes(location.hostname),
  suffix: 'K',
  threads,
  lottieWorkers: threads,
  cryptoWorkers: threads,
  interclientBroadcastChannel: 'tgweb'
};

// * "OwpenGram Web 2.3_O11 (685)" - how the app names itself under Settings and in Experimental
// * (OwpenGram: was "Telegram WebK 2.2 (681)", upstream's name). The "_O11" is our release
// * (VITE_OWPENGRAM_RELEASE in .env), written after the upstream version as the desktop's
// * "7.4.1_O11" is; a build without it (empty) shows the upstream version alone
export function getAppVersionText(release = import.meta.env.VITE_OWPENGRAM_RELEASE) {
  return `OwpenGram Web ${getAppVersionWithRelease(release)} (${App.build})`;
}

// * "2.3_O11": the upstream version with our release, for every line that names the version
export function getAppVersionWithRelease(release = import.meta.env.VITE_OWPENGRAM_RELEASE) {
  return release ? `${App.version}_${release}` : App.version;
}

if(App.isMainDomain) { // use Webogram credentials then
  App.id = 2496;
  App.hash = '8da85b0d5bfe62527e5b244c209159c3';
  App.pushServerKey = 'BHEbKOXt-GD8MCTTYiAYT3I5R4MB0epIE7Tbbymj1uR0xJRE_7m27eXTVAC_P19TeZnO9413lRz-0oZ87JRPKPM';
}

export default App;
