import {toastNew} from '@components/toast';
import {copyTextToClipboard} from '@helpers/clipboard';
import {getServerLink} from '@helpers/owpengramLink';

/*
 * Copying the ways to reach a peer — its username, its link, a phone number — each with the
 * toast that says what went to the clipboard.
 */

/** As `@username`. */
export function copyUsername(username: string) {
  copyTextToClipboard('@' + username);
  toastNew({langPackKey: 'UsernameCopied'});
}

/** The server's link to the path — a username, or a `+phone` (`owpg://<host>/…`, or `https://t.me/…`). */
export function copyTmeLink(path: string) {
  copyTextToClipboard(getServerLink(path));
  toastNew({langPackKey: 'LinkCopied'});
}

/** Without the spaces it is shown with, so it pastes as one number. */
export function copyPhoneNumber(phone: string) {
  copyTextToClipboard(phone.replace(/\s/g, ''));
  toastNew({langPackKey: 'PhoneCopied'});
}

export function copyPeerId(id: string) {
  copyTextToClipboard(id);
  toastNew({langPackKey: 'IdCopied'});
}
