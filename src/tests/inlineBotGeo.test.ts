import '@helpers/peerIdPolyfill';

const confirmationPopup = vi.fn();
vi.mock('@components/confirmationPopup', () => ({default: (...args: any[]) => confirmationPopup(...args)}));

import getInlineBotGeoPoint, {resetInlineBotGeo} from '@components/chat/inlineBotGeo';

const BOT_ID = 1250000019 as BotId;

/**
 * Where the user is, for a bot that asks for it with its inline queries (`bot_inline_geo`, @geo): asked once per bot,
 * the answer kept; nothing when the browser has no position to give or the user said no.
 */
describe('the position an inline bot gets with its queries', () => {
  let storage: Map<string, string>;
  let managers: any;
  let permissionState: PermissionState;
  let getCurrentPosition: ReturnType<typeof vi.fn>;
  const geolocationDescriptor = Object.getOwnPropertyDescriptor(navigator, 'geolocation');
  const permissionsDescriptor = Object.getOwnPropertyDescriptor(navigator, 'permissions');

  const coords = {latitude: 50.4501, longitude: 30.5234, accuracy: 23.6};
  const succeed = () => getCurrentPosition.mockImplementation((resolve: PositionCallback) => resolve({coords} as GeolocationPosition));

  beforeEach(() => {
    resetInlineBotGeo();
    confirmationPopup.mockReset();
    storage = new Map();
    managers = {
      appBotsManager: {
        readBotInternalStorage: vi.fn((botId: BotId, key: string) => Promise.resolve(storage.get(botId + ':' + key))),
        writeBotInternalStorage: vi.fn((botId: BotId, key: string, value: string) => {
          storage.set(botId + ':' + key, value);
          return Promise.resolve();
        })
      }
    };
    permissionState = 'prompt';
    getCurrentPosition = vi.fn();
    succeed();
    Object.defineProperty(navigator, 'geolocation', {configurable: true, value: {getCurrentPosition}});
    Object.defineProperty(navigator, 'permissions', {
      configurable: true,
      value: {query: () => Promise.resolve({state: permissionState})}
    });
  });

  afterAll(() => {
    if(geolocationDescriptor) Object.defineProperty(navigator, 'geolocation', geolocationDescriptor);
    else delete (navigator as any).geolocation;
    if(permissionsDescriptor) Object.defineProperty(navigator, 'permissions', permissionsDescriptor);
    else delete (navigator as any).permissions;
  });

  it('is asked for once, then sent with every query', async() => {
    confirmationPopup.mockResolvedValue(undefined);

    const geo = await getInlineBotGeoPoint(managers, BOT_ID);
    expect(geo).toEqual({_: 'geoPoint', lat: 50.4501, long: 30.5234, access_hash: 0, accuracy_radius: 24});
    expect(confirmationPopup).toHaveBeenCalledTimes(1);
    expect(confirmationPopup).toHaveBeenCalledWith(expect.objectContaining({descriptionLangKey: 'ShareYouLocationInline'}));
    expect(storage.get(BOT_ID + ':inlineGeoPermission')).toBe('true');

    // * the next keystroke: no popup, and the fresh position again
    expect(await getInlineBotGeoPoint(managers, BOT_ID)).toEqual(geo);
    expect(confirmationPopup).toHaveBeenCalledTimes(1);
    expect(getCurrentPosition).toHaveBeenCalledTimes(1);
  });

  it('is not asked for again once allowed for the account', async() => {
    storage.set(BOT_ID + ':inlineGeoPermission', 'true');
    expect(await getInlineBotGeoPoint(managers, BOT_ID)).toMatchObject({lat: 50.4501, long: 30.5234});
    expect(confirmationPopup).not.toHaveBeenCalled();
  });

  it('asks once for queries typed while the question is open', async() => {
    let allow: () => void;
    confirmationPopup.mockReturnValue(new Promise<void>((resolve) => allow = resolve));

    const first = getInlineBotGeoPoint(managers, BOT_ID);
    const second = getInlineBotGeoPoint(managers, BOT_ID);
    await vi.waitFor(() => expect(confirmationPopup).toHaveBeenCalled());
    allow();

    expect(await first).toMatchObject({lat: 50.4501});
    expect(await second).toMatchObject({lat: 50.4501});
    expect(confirmationPopup).toHaveBeenCalledTimes(1);
  });

  it('is not sent, nor asked for again in this tab, once the user says no', async() => {
    confirmationPopup.mockRejectedValue(undefined);

    expect(await getInlineBotGeoPoint(managers, BOT_ID)).toBeUndefined();
    expect(await getInlineBotGeoPoint(managers, BOT_ID)).toBeUndefined();
    expect(confirmationPopup).toHaveBeenCalledTimes(1);
    expect(getCurrentPosition).not.toHaveBeenCalled();
    expect(managers.appBotsManager.writeBotInternalStorage).not.toHaveBeenCalled();
  });

  it('is not asked for when the browser blocks the location or has none', async() => {
    permissionState = 'denied';
    expect(await getInlineBotGeoPoint(managers, BOT_ID)).toBeUndefined();

    permissionState = 'prompt';
    Object.defineProperty(navigator, 'geolocation', {configurable: true, value: undefined});
    expect(await getInlineBotGeoPoint(managers, BOT_ID)).toBeUndefined();

    expect(confirmationPopup).not.toHaveBeenCalled();
  });

  it('is left out when the browser cannot find it, and looked for again with the next query', async() => {
    storage.set(BOT_ID + ':inlineGeoPermission', 'true');
    getCurrentPosition.mockImplementationOnce((_resolve: PositionCallback, reject: PositionErrorCallback) => {
      reject({code: 3} as GeolocationPositionError);
    });

    expect(await getInlineBotGeoPoint(managers, BOT_ID)).toBeUndefined();
    expect(await getInlineBotGeoPoint(managers, BOT_ID)).toMatchObject({lat: 50.4501});
    expect(getCurrentPosition).toHaveBeenCalledTimes(2);
  });
});
