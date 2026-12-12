import I18n, {LangPackKey} from '@lib/langPack';
import lang from '@/lang';
import {getUploadPartsLimit, UPLOAD_PART_SIZE} from '@config/limitDefaults';
import {getUploadSizeLimit, splitTooLargeFiles} from '@helpers/files/uploadSizeLimit';
import formatUploadSizeLimit from '@helpers/files/formatUploadSizeLimit';
import showLimitPopup, {dropTooLargeFiles} from '@components/popups/limit';

/*
 * A file above the account's upload limit used to be sent anyway: the worker refused its upload (`FILE_TOO_BIG`)
 * and the message vanished without a word. The size is checked before the send now, the limit box says why a file
 * was left out, and an upload refused all the same says so too. The limits are parts, set by the server in any
 * number and ratio (OwpenGram's: 512 parts, 256 MB, and 2048 with Premium, 1 GB), said as sizes.
 */

const MB = 1024 * 1024;
const GB = 1024 * MB;

const mocks = vi.hoisted(() => ({
  rootScope: {
    premium: false,
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => {},
    managers: {
      apiManager: {
        getAppConfig: vi.fn(),
        getLimit: vi.fn()
      }
    }
  },
  appConfig: undefined as any,
  showPeerPopup: vi.fn((..._args: any[]) => ({show: () => {}, hide: () => {}})),
  showPremiumPopup: vi.fn()
}));

vi.mock('@lib/rootScope', () => ({default: mocks.rootScope}));
vi.mock('@lib/apiManagerProxy', () => ({default: {getAppConfig: () => mocks.appConfig}}));
vi.mock('@components/popups/peer', () => ({default: mocks.showPeerPopup}));
vi.mock('@lib/solidjs/hotReloadGuardProvider', () => ({hotReloadGuard: {showPremiumPopup: mocks.showPremiumPopup}}));
vi.mock('@components/limit', () => ({
  default: class {
    public container = document.createElement('div');
    constructor(public options: any) {}
    public setProgress() {}
    public _setHintActive() {}
  }
}));

// * OwpenGram's limits
const SERVER_CONFIG = {upload_max_fileparts_default: 512, upload_max_fileparts_premium: 2048, premium_purchase_blocked: false};

function useServer(appConfig: Partial<MTAppConfig>, premium: boolean) {
  mocks.appConfig = appConfig;
  mocks.rootScope.premium = premium;
  mocks.rootScope.managers.apiManager.getAppConfig.mockImplementation(() => Promise.resolve(appConfig));
  mocks.rootScope.managers.apiManager.getLimit.mockImplementation((_type: string, isPremium: boolean) => {
    return Promise.resolve(getUploadPartsLimit(appConfig as MTAppConfig, isPremium));
  });
}

/** A file of `size` bytes without holding them */
function fileOfSize(size: number, name = 'file.bin') {
  const file = new File([], name);
  Object.defineProperty(file, 'size', {value: size});
  return file;
}

function text(node: unknown) {
  return typeof(node) === 'object' ? (node as Node).textContent : String(node);
}

/** What the limit box shows: its strings, its arguments as read, its buttons */
function lastPopup() {
  const [className, options] = mocks.showPeerPopup.mock.lastCall as [string, any];
  return {
    className,
    titleLangKey: options.titleLangKey as LangPackKey,
    descriptionLangKey: options.descriptionLangKey as LangPackKey,
    args: (options.descriptionLangArgs as unknown[]).map(text),
    buttons: options.buttons as Array<{langKey: LangPackKey, iconRight?: Icon, callback?: () => void}>,
    options
  };
}

beforeAll(() => {
  // * the client's own English, as the formatter reads it
  for(const key of ['FileSize.B', 'FileSize.KB', 'FileSize.MB', 'FileSize.GB'] as const) {
    I18n.strings.set(key, {_: 'langPackString', key, value: lang[key]});
  }
});

beforeEach(() => {
  mocks.showPeerPopup.mockClear();
  mocks.showPremiumPopup.mockClear();
});

describe('upload limit math', () => {
  it('is the app config\'s parts for the account, with Premium or without', () => {
    expect(getUploadPartsLimit(SERVER_CONFIG as MTAppConfig, false)).toBe(512);
    expect(getUploadPartsLimit(SERVER_CONFIG as MTAppConfig, true)).toBe(2048);
    expect(getUploadPartsLimit({upload_max_fileparts_default: 3000, upload_max_fileparts_premium: 8000} as MTAppConfig, false)).toBe(3000);
  });

  it('is tdesktop\'s default without the app config, or without the limit in it', () => {
    expect(getUploadPartsLimit(undefined, false)).toBe(4000);
    expect(getUploadPartsLimit(undefined, true)).toBe(8000);
    expect(getUploadPartsLimit({} as MTAppConfig, true)).toBe(8000);
  });

  it('carries 512 KB a part', () => {
    expect(UPLOAD_PART_SIZE).toBe(512 * 1024);
    expect(getUploadSizeLimit(512)).toBe(256 * MB);
    expect(getUploadSizeLimit(2048)).toBe(1 * GB);
  });

  it('says a limit as the size it is, whatever the number of parts', () => {
    expect(text(formatUploadSizeLimit(512))).toBe('256 MB');
    expect(text(formatUploadSizeLimit(2048))).toBe('1 GB');
    expect(text(formatUploadSizeLimit(3000))).toBe('1.5 GB');
    expect(text(formatUploadSizeLimit(4000))).toBe('2 GB');
  });
});

describe('the size check before a send', () => {
  it('keeps a file of the limit to the byte and leaves out one byte more, naming the largest left out', () => {
    const atLimit = fileOfSize(256 * MB, 'at.bin');
    const above = fileOfSize(256 * MB + 1, 'above.bin');
    const farAbove = fileOfSize(GB, 'far.bin');
    expect(splitTooLargeFiles([atLimit, above, farAbove], 256 * MB)).toEqual({files: [atLimit], tooLargeSize: GB});
    expect(splitTooLargeFiles([atLimit], 256 * MB)).toEqual({files: [atLimit], tooLargeSize: undefined});
  });

  it('holds an account without Premium to the default limit, and one with it to Premium\'s', async() => {
    const file = fileOfSize(300 * MB);

    useServer(SERVER_CONFIG, false);
    expect(dropTooLargeFiles([file])).toEqual([]);
    await vi.waitFor(() => expect(mocks.showPeerPopup).toHaveBeenCalledTimes(1));

    mocks.showPeerPopup.mockClear();
    useServer(SERVER_CONFIG, true);
    expect(dropTooLargeFiles([file])).toEqual([file]);
    await Promise.resolve();
    expect(mocks.showPeerPopup).not.toHaveBeenCalled();
  });

  it('keeps the other files, and opens the box once what is left has opened', async() => {
    useServer(SERVER_CONFIG, false);
    const small = fileOfSize(MB);
    let opened: () => void;
    const showAfter = new Promise<void>((resolve) => opened = resolve);

    expect(dropTooLargeFiles([small, fileOfSize(300 * MB), fileOfSize(400 * MB)], showAfter)).toEqual([small]);
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(mocks.showPeerPopup).not.toHaveBeenCalled();

    opened();
    await vi.waitFor(() => expect(mocks.showPeerPopup).toHaveBeenCalledTimes(1));
  });

  it('opens the box at once when nothing is left to wait for', async() => {
    useServer(SERVER_CONFIG, false);
    expect(dropTooLargeFiles([fileOfSize(300 * MB)], new Promise(() => {}))).toEqual([]);
    await vi.waitFor(() => expect(mocks.showPeerPopup).toHaveBeenCalledTimes(1));
  });
});

describe('the file size limit box', () => {
  it('offers Premium\'s limit to an account without it, on the page of larger uploads', async() => {
    useServer(SERVER_CONFIG, false);
    await showLimitPopup('uploadFileParts', undefined, {fileSize: 300 * MB});

    const popup = lastPopup();
    expect(popup.className).toBe('popup-limit');
    expect(popup.titleLangKey).toBe('FileTooLarge');
    expect(popup.descriptionLangKey).toBe('LimitReachedFileSize');
    expect(popup.args).toEqual(['256 MB', '1 GB']);
    expect(popup.buttons.map((button) => button.langKey)).toEqual(['IncreaseLimit', 'Cancel']);
    expect(popup.buttons[0].iconRight).toBe('premium_filesize_filled');

    popup.buttons[0].callback();
    expect(mocks.showPremiumPopup).toHaveBeenCalledWith({feature: 'more_upload'});
  });

  it('says only Premium\'s limit to an account with Premium', async() => {
    useServer(SERVER_CONFIG, true);
    await showLimitPopup('uploadFileParts', undefined, {fileSize: 1.5 * GB});

    const popup = lastPopup();
    expect(popup.descriptionLangKey).toBe('LimitReachedFileSizePremium');
    expect(popup.args).toEqual(['1 GB']);
    expect(popup.buttons.map((button) => button.langKey)).toEqual(['OK']);
  });

  it('offers nothing for a file above even Premium\'s limit', async() => {
    useServer(SERVER_CONFIG, false);
    await showLimitPopup('uploadFileParts', undefined, {fileSize: 1.5 * GB});

    const popup = lastPopup();
    expect(popup.descriptionLangKey).toBe('LimitReachedFileSizePremium');
    expect(popup.args).toEqual(['1 GB']);
    expect(popup.buttons.map((button) => button.langKey)).toEqual(['OK']);
  });

  it('offers nothing where Premium cannot be bought, and says the account\'s own limit', async() => {
    useServer({...SERVER_CONFIG, premium_purchase_blocked: true}, false);
    await showLimitPopup('uploadFileParts', undefined, {fileSize: 300 * MB});

    const popup = lastPopup();
    expect(popup.descriptionLangKey).toBe('LimitReachedFileSizePremium');
    expect(popup.args[0]).toBe('256 MB');
    expect(popup.buttons.map((button) => button.langKey)).toEqual(['LimitReached.Ok']);
  });

  it('holds strings that say no ratio, with the sizes where they are asked for', () => {
    for(const key of ['FileTooLarge', 'LimitReachedFileSize', 'LimitReachedFileSizePremium'] as const) {
      expect(lang[key]).not.toMatch(/double/i);
    }

    expect(lang['LimitReachedFileSize']).toContain('**%1$s**');
    expect(lang['LimitReachedFileSize']).toContain('**%2$s**');
    expect(lang['LimitReachedFileSizePremium']).toContain('**%1$s**');
    expect(lang['LimitReachedFileSizePremium']).not.toContain('%2$');
  });

  it('tells whoever opened it that it is gone', async() => {
    useServer(SERVER_CONFIG, false);
    const onClose = vi.fn();
    await showLimitPopup('uploadFileParts', undefined, {fileSize: 300 * MB, onClose});

    lastPopup().options.onCloseAfterTimeout();
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
