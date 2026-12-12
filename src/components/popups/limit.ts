import {LangPackKey} from '@lib/langPack';
import {ApiLimitType} from '@appManagers/apiManagerMethods';
import rootScope from '@lib/rootScope';
import showPeerPopup, {PopupPeerButton} from '@components/popups/peer';
import LimitLine from '@components/limit';
import {hotReloadGuard} from '@lib/solidjs/hotReloadGuardProvider';
import formatUploadSizeLimit from '@helpers/files/formatUploadSizeLimit';
import {getUploadSizeLimit, splitTooLargeFiles} from '@helpers/files/uploadSizeLimit';
import getMaxUploadSize from '@helpers/files/getMaxUploadSize';

type LimitStrings = {
  title: LangPackKey,
  description: LangPackKey,
  descriptionPremium: LangPackKey,
  descriptionLocked: LangPackKey,
  icon: Icon,
  /** What Premium does about it, the "Increase Limit" button's page and icon: twice the limit, unless said otherwise */
  feature?: PremiumPromoFeatureType,
  increaseIcon?: Icon,
  /** How a limit reads: its number, unless said otherwise */
  format?: (limit: number) => HTMLElement
};

// * every list of pins says it the same way, with its own numbers
const PIN_LIMIT: LimitStrings = {
  title: 'LimitReached',
  description: 'LimitReachedPinDialogs',
  descriptionPremium: 'LimitReachedPinDialogsPremium',
  descriptionLocked: 'LimitReachedPinDialogsLocked',
  icon: 'limit_pin_filled'
};

const a: {[type in ApiLimitType]?: LimitStrings} = {
  pin: PIN_LIMIT,
  // * the archive's pins: the same box with the archive's numbers (tdesktop's FolderPinsLimitBox)
  folderPin: PIN_LIMIT,
  folders: {
    title: 'LimitReached',
    description: 'LimitReachedFolders',
    descriptionPremium: 'LimitReachedFoldersPremium',
    descriptionLocked: 'LimitReachedFoldersLocked',
    icon: 'limit_folders'
  },
  folderPeers: {
    title: 'LimitReached',
    description: 'LimitReachedChatInFolders',
    descriptionPremium: 'LimitReachedChatInFoldersPremium',
    descriptionLocked: 'LimitReachedChatInFoldersLocked',
    icon: 'limit_folders'
  },
  chatlistInvites: {
    title: 'LimitReached',
    description: 'LimitReachedSharedFolderInvites',
    descriptionPremium: 'LimitReachedSharedFolderInvitesPremium',
    descriptionLocked: 'LimitReachedSharedFolderInvitesLocked',
    icon: 'limit_link'
  },
  savedPin: PIN_LIMIT,
  channels: {
    title: 'LimitReached',
    description: 'LimitReachedCommunities',
    descriptionPremium: 'LimitReachedCommunitiesPremium',
    descriptionLocked: 'LimitReachedCommunitiesLocked',
    icon: 'limit_chat_filled'
  },
  // * a file to send above the upload limit (tdesktop's FileSizeLimitBox): the limits are parts, said as sizes,
  // * and in any ratio the server sets them, so nothing says "double"
  uploadFileParts: {
    title: 'FileTooLarge',
    description: 'LimitReachedFileSize',
    descriptionPremium: 'LimitReachedFileSizePremium',
    descriptionLocked: 'LimitReachedFileSizePremium',
    icon: 'limit_file_filled',
    feature: 'more_upload',
    increaseIcon: 'premium_filesize_filled',
    format: formatUploadSizeLimit
  }
};

/** What `channelsTooMuch` needs to dress the popup: its own body, its buttons and the moment to show. */
export type LimitPopupContext = {
  body: HTMLElement,
  buttons: PopupPeerButton[],
  show: () => void,
  hide: () => void,
  onCloseAfterTimeout: (callback: () => void) => void
};

export type LimitPopupOptions = {
  /** `uploadFileParts`: the size of the file that is too large. Above even Premium's limit, Premium is not offered */
  fileSize?: number,
  onClose?: () => void
};

export default async function showLimitPopup(
  type: keyof typeof a,
  popupRef?: (context: LimitPopupContext) => void,
  options: LimitPopupOptions = {}
) {
  const strings = a[type];
  const feature: PremiumPromoFeatureType = strings.feature ?? 'double_limits';

  const [appConfig, limit, limitPremium] = await Promise.all([
    rootScope.managers.apiManager.getAppConfig(),
    ...[false, true].map((v) => rootScope.managers.apiManager.getLimit(type, v))
  ]);
  const isLocked = appConfig.premium_purchase_blocked;
  // * the limit that was hit is Premium's for a Premium account, and for a file above even that, which Premium
  // * would not let through either
  const isAtPremiumLimit = rootScope.premium ||
    (type === 'uploadFileParts' && options.fileSize > getUploadSizeLimit(limitPremium));
  const isPremium = isLocked ? undefined : isAtPremiumLimit;
  // * an element goes in one place only: each place gets its own
  const formatLimit = (value: number) => strings.format ? strings.format(value) : value;

  const buttons: PopupPeerButton[] = isPremium === undefined ? [{
    langKey: 'LimitReached.Ok',
    isCancel: true
  }] : (isPremium ? [{
    langKey: 'OK',
    isCancel: true
  }] : [{
    langKey: 'IncreaseLimit',
    callback: () => {
      hotReloadGuard.showPremiumPopup({feature});
    },
    iconRight: strings.increaseIcon ?? 'premium_double_filled'
  }, {
    langKey: 'Cancel',
    isCancel: true
  }]);

  const hintLimit = formatLimit(isAtPremiumLimit ? limitPremium : limit);
  const limitLine = new LimitLine({
    limitPremium: formatLimit(limitPremium),
    hint: {
      icon: strings.icon,
      content: typeof(hintLimit) === 'number' ? '' + hintLimit : hintLimit
    }
  });

  if(isPremium !== undefined) {
    limitLine.setProgress(isPremium ? 1 : 0.5);
  } else {
    limitLine.container.querySelector('.limit-line')?.remove();
  }

  // the picker `channelsTooMuch` builds lives here, where the popup body used to be
  const body = popupRef ? document.createElement('div') : undefined;
  body?.classList.add('popup-body');

  let onCloseAfterTimeout: () => void;
  const handle = showPeerPopup('popup-limit', {
    buttons,
    descriptionLangKey: isPremium === undefined ? strings.descriptionLocked : (isPremium ? strings.descriptionPremium : strings.description),
    descriptionLangArgs: isAtPremiumLimit ? [formatLimit(limitPremium)] : [formatLimit(limit), formatLimit(limitPremium)],
    titleLangKey: strings.title,
    contentBefore: limitLine.container,
    content: body,
    deferShow: !!popupRef,
    onCloseAfterTimeout: () => {
      onCloseAfterTimeout?.();
      options.onClose?.();
    }
  });

  limitLine._setHintActive();

  popupRef?.({
    body,
    buttons,
    show: handle.show,
    hide: handle.hide,
    onCloseAfterTimeout: (callback) => onCloseAfterTimeout = callback
  });
}

/**
 * The files the account may upload. One above its limit is left out, as an empty one is, and the limit box says why,
 * of the largest such file — once `showAfter` settles, when given and anything is left: the box of what is left opens
 * first, and this one goes on top of it. Its upload would be refused (`FILE_TOO_BIG`) and the message would vanish.
 */
export function dropTooLargeFiles<T extends Blob>(files: T[], showAfter?: Promise<unknown>): T[] {
  const {files: uploadable, tooLargeSize} = splitTooLargeFiles(files, getMaxUploadSize());
  if(tooLargeSize !== undefined) {
    const show = () => showLimitPopup('uploadFileParts', undefined, {fileSize: tooLargeSize});
    if(showAfter && uploadable.length) showAfter.then(show);
    else show();
  }

  return uploadable;
}
