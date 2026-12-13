/*
 * Links to the objects of the server this client talks to.
 *
 * An OwpenGram server is not Telegram: a t.me link names an object on Telegram's network, and the
 * other OwpenGram clients send one to the Telegram account. A link the client builds to an object of
 * this server (a username, an invite, a message, a sticker set ...) is `owpg://<link host>/<path>`
 * instead, the path being the one t.me would carry - what the desktop client's `SameServerLink`
 * builds. The link host is the host of the server's `me_url_prefix` (help.getConfig); a server
 * that leaves it at t.me gets t.me links, as there is no host to name.
 *
 * Links that are about Telegram itself (BotFather, the FAQ, Premium) stay t.me: only what the client
 * builds for an object of this server comes from here.
 *
 * The web client reaches one server, the one it is configured for (`@config/owpengram`), whichever
 * account it shows, so the host is one for the page; it is kept in localStorage so that what renders
 * before help.getConfig answers already knows it.
 */

export const OWPG_PROTOCOL = 'owpg:';

const TELEGRAM_LINK_HOSTS = new Set(['t.me', 'telegram.me', 'telegram.dog']);
const STORAGE_KEY = 'owpg_link_host';

let linkHost = readStoredLinkHost();

function readStoredLinkHost() {
  try {
    return localStorage.getItem(STORAGE_KEY) || '';
  } catch(err) {
    // * a worker has no localStorage: it learns the host from its own help.getConfig
    return '';
  }
}

/** The bare host (and port) of a `me_url_prefix`, or '' for Telegram's own or none */
export function getLinkHostFromMeUrlPrefix(prefix: string) {
  const withoutScheme = (prefix || '').trim().replace(/^[a-z][a-z\d+\-.]*:\/\//i, '');
  const host = withoutScheme.split(/[/?#]/)[0].toLowerCase();

  return !host || TELEGRAM_LINK_HOSTS.has(host) ? '' : host;
}

export function setOwpengramLinkHost(host: string) {
  host = (host || '').toLowerCase();
  if(host === linkHost) {
    return;
  }

  linkHost = host;
  try {
    if(host) localStorage.setItem(STORAGE_KEY, host);
    else localStorage.removeItem(STORAGE_KEY);
  } catch(err) {}
}

/** Takes the link host from help.getConfig's answer */
export function applyServerConfigLinkHost(config: {me_url_prefix?: string}) {
  if(config && config.me_url_prefix !== undefined) {
    setOwpengramLinkHost(getLinkHostFromMeUrlPrefix(config.me_url_prefix));
  }
}

/** The server's link host, '' when its links are t.me ones */
export function getOwpengramLinkHost() {
  return linkHost;
}

/** What a link to the server starts with: `owpg://<host>/`, or `https://t.me/` (`t.me/` without the scheme) */
export function getServerLinkPrefix(withScheme = true) {
  return linkHost ? `owpg://${linkHost}/` : (withScheme ? 'https://t.me/' : 't.me/');
}

/**
 * The link to an object of this server, by the path a t.me link would have: `durov`, `+hash`,
 * `addstickers/<set>`, `c/<channel>/<post>`
 */
export function getServerLink(path: string) {
  return getServerLinkPrefix() + (path || '').replace(/^\/+/, '');
}

/** The same link as it is shown: an owpg one whole, a t.me one without `https://` */
export function getServerLinkLabel(path: string) {
  return getServerLinkPrefix(false) + (path || '').replace(/^\/+/, '');
}

/** Whether a parsed url is an `owpg://` one (of any server) */
export function isOwpgUrl(url: URL) {
  return url?.protocol === OWPG_PROTOCOL;
}

function isLinkHostOf(url: URL) {
  if(!linkHost) {
    return false;
  }

  // * the port is part of the host only when the server's prefix names one
  const host = (linkHost.includes(':') ? url.host : url.hostname).toLowerCase();
  return host === linkHost;
}

/**
 * Whether a parsed url names an object of this server: `owpg://<link host>/...`, or the server's own
 * `https://<link host>/...` that its invite links come as. Never one that hides a login.
 */
export function isServerLinkUrl(url: URL) {
  if(!url || url.username || url.password) {
    return false;
  }

  if(!['http:', 'https:', OWPG_PROTOCOL].includes(url.protocol)) {
    return false;
  }

  return isLinkHostOf(url);
}
