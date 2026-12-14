import {stubBrowserGlobals} from '@/tests/helpers/browserGlobals';

vi.mock('@lib/apiManagerProxy', () => ({default: new Proxy({}, {get: () => (): undefined => undefined})}));
const getInlineBotGeoPoint = vi.fn();
vi.mock('@components/chat/inlineBotGeo', () => ({default: (...args: any[]) => getInlineBotGeoPoint(...args)}));
const wrapPhoto = vi.fn();
vi.mock('@components/wrappers/photo', () => ({default: (...args: any[]) => wrapPhoto(...args)}));

/**
 * A venue search bot's inline results (@geo): its queries carry where the user is when it asks for that
 * (`bot_inline_geo`), and each place shows its map, name and address.
 */
describe('the inline helper with a venue search bot', () => {
  let InlineHelper: typeof import('@components/chat/inlineHelper').default;
  let AutocompleteHelperController: typeof import('@components/chat/autocompleteHelperController').default;

  beforeAll(async() => {
    stubBrowserGlobals();
    InlineHelper = (await import('@components/chat/inlineHelper')).default;
    AutocompleteHelperController = (await import('@components/chat/autocompleteHelperController')).default;
  }, 60_000);

  const here = {_: 'geoPoint', lat: 50.45, long: 30.52, access_hash: 0, accuracy_radius: 20} as const;
  const venue = {
    _: 'botInlineResult',
    id: 'node/123',
    type: 'venue',
    title: 'Kava',
    description: 'Khreshchatyk 1',
    send_message: {
      _: 'botInlineMessageMediaVenue',
      geo: {_: 'geoPoint', lat: 50.4501, long: 30.5234, access_hash: 77},
      title: 'Kava',
      address: 'Khreshchatyk 1',
      provider: 'osm',
      venue_id: 'node/123',
      venue_type: 'food/coffeeshop'
    }
  };

  const setUp = (pFlags: {bot: true, bot_inline_geo?: true}) => {
    const appendTo = document.createElement('div');
    document.body.append(appendTo);
    const getInlineResults = vi.fn(() => Promise.resolve({query_id: 1, pFlags: {}, results: [venue]}));
    const managers: any = {
      appUsersManager: {resolveUsername: () => Promise.resolve({_: 'user', id: 1250000019, pFlags})},
      appInlineBotsManager: {getInlineResults}
    };
    const helper = new InlineHelper(appendTo, new AutocompleteHelperController(), {} as any, managers);
    return {helper, getInlineResults, managers};
  };

  afterEach(() => {
    getInlineBotGeoPoint.mockReset();
    wrapPhoto.mockReset();
    document.body.replaceChildren();
  });

  it('sends where the user is with an empty query, and shows each place with its map, name and address', async() => {
    getInlineBotGeoPoint.mockResolvedValue(here);
    const {helper, getInlineResults, managers} = setUp({bot: true, bot_inline_geo: true});

    await (await helper._checkQuery(10 as PeerId, 'geo', '', true)).renderPromise;

    expect(getInlineBotGeoPoint).toHaveBeenCalledWith(managers, 1250000019);
    expect(getInlineResults).toHaveBeenCalledWith(10, 1250000019, '', undefined, here);

    const row = helper.container.querySelector<HTMLElement>('.inline-helper-result');
    expect(row.dataset.resultId).toBe('node/123');
    expect(row.querySelector('.inline-helper-result-title').textContent).toBe('Kava');
    expect(row.querySelector('.inline-helper-result-description').textContent).toBe('Khreshchatyk 1');

    expect(wrapPhoto).toHaveBeenCalledTimes(1);
    const [{photo, container}] = wrapPhoto.mock.calls[0];
    expect(container).toBe(row.querySelector('.inline-helper-result-preview'));
    expect(photo).toMatchObject({
      _: 'inputWebFileGeoPointLocation',
      access_hash: 77,
      geo_point: {_: 'inputGeoPoint', lat: 50.4501, long: 30.5234},
      w: 48,
      h: 48,
      zoom: 15
    });
  });

  it('searches without a position when there is none to give', async() => {
    getInlineBotGeoPoint.mockResolvedValue(undefined);
    const {helper, getInlineResults} = setUp({bot: true, bot_inline_geo: true});

    await (await helper._checkQuery(10 as PeerId, 'geo', 'кава', true)).renderPromise;

    expect(getInlineResults).toHaveBeenCalledWith(10, 1250000019, 'кава', undefined, undefined);
  });

  it('never looks for the position of a bot that does not ask for it', async() => {
    const {helper, getInlineResults} = setUp({bot: true});

    await (await helper._checkQuery(10 as PeerId, 'geo', 'кава', true)).renderPromise;

    expect(getInlineBotGeoPoint).not.toHaveBeenCalled();
    expect(getInlineResults).toHaveBeenCalledWith(10, 1250000019, 'кава', undefined, undefined);
  });
});
