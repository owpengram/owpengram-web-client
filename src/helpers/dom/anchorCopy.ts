import cancelEvent from '@helpers/dom/cancelEvent';
import {attachClickEvent} from '@helpers/dom/clickEvent';
import {copyTmeLink, copyUsername} from '@helpers/copyContact';
import {getServerLink} from '@helpers/owpengramLink';

export default function anchorCopy(options: Partial<{
  // href: string,
  mePath: string,
  username: string,
  /** Takes over the click; `copy` is what it would have done. */
  onClick: (copy: () => void) => void
}> = {}) {
  const anchor = document.createElement('a');
  anchor.classList.add('anchor-copy');
  // * a link or an @username reads left to right in any language
  anchor.dir = 'ltr';

  let copy: () => void;
  if(options.mePath) {
    anchor.href = anchor.innerText = getServerLink(options.mePath);
    copy = () => copyTmeLink(options.mePath);
  }

  if(options.username) {
    anchor.href = getServerLink(options.username);
    anchor.innerText = '@' + options.username;
    copy = () => copyUsername(options.username);
  }

  attachClickEvent(anchor, (e) => {
    cancelEvent(e);
    if(options.onClick) options.onClick(copy);
    else copy();
  });

  return anchor;
}
