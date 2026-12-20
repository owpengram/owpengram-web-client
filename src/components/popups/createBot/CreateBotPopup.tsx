import MediaHeader from '@components/mediaHeader';
import {getServerLinkLabel} from '@helpers/owpengramLink';
import styles from '@components/popups/createBot/createBot.module.scss';
import PopupElement from '@components/popups/indexTsx';
import Section from '@components/section';
import SimpleFormField from '@components/simpleFormField';
import Space from '@components/space';
import {createMutation} from '@helpers/solid/createMutation';
import {I18nTsx} from '@helpers/solid/i18n';
import {LangPackKey} from '@lib/langPack';
import {useHotReloadGuard} from '@lib/solidjs/hotReloadGuard';
import {createComputed, createMemo, createSignal, on, onCleanup, Show} from 'solid-js';
import {bindManagersToSession} from '@lib/accounts/bindManagersToAccount';
import {
  BOT_USERNAME_SUFFIX,
  MAX_FULL_BOT_USERNAME_LENGTH,
  cleanSuggestedBotUsername,
  fitBotUsername,
  getMissingBotUsernameEnding
} from '@components/popups/createBot/botUsername';


const USERNAME_PREFIX = '@';
const MIN_USERNAME_LENGTH = 3;
const MAX_BOT_NAME_LENGTH = 128;
const USERNAME_REGEX = /^[a-zA-Z][a-zA-Z0-9_]*$/;

type UsernameStatus =
  | {state: 'idle'}
  | {state: 'loading'}
  | {state: 'available'}
  | {state: 'error'}
  | {state: 'taken'}
  | {state: 'invalid'; reason: 'tooShort' | 'tooLong' | 'invalidChars' | 'mustStartLetter' | 'unknown'};

export type CreateBotPopupProps = {
  requestingPeerId: PeerId
  suggestedBotName?: string
  suggestedUsername?: string
  onCreate: (data: {name: string; username: string}) => MaybePromise<boolean | {usernameTaken: true}>
  /** The popup closed, whether a bot was made or not */
  onClose?: () => void
}

const CreateBotPopup = (props: CreateBotPopupProps) => {
  const {PeerTitleTsx, AvatarNewTsx, rootScope} = useHotReloadGuard();

  const [show, setShow] = createSignal(true);
  const [botName, setBotName] = createSignal(props.suggestedBotName ?? '');
  const [usernameValue, setUsernameValue] = createSignal(fitBotUsername(cleanSuggestedBotUsername(props.suggestedUsername), [BOT_USERNAME_SUFFIX]));
  const [usernameStatus, setUsernameStatus] = createSignal<UsernameStatus>({state: 'idle'});
  const [endings, setEndings] = createSignal<string[]>([BOT_USERNAME_SUFFIX]);

  // * besides `bot`, the endings the server lets a bot's username have
  rootScope.managers.apiManager.getAppConfig().then((appConfig) => {
    const allowed = (appConfig?.bot_allowed_suffixes || [])
    .map((ending) => ('' + ending).toLowerCase())
    .filter((ending) => ending && ending !== BOT_USERNAME_SUFFIX);
    if(allowed.length) {
      setEndings([BOT_USERNAME_SUFFIX, ...new Set(allowed)]);
      setUsernameValue((value) => fitBotUsername(value, endings()));
    }
  }).catch(() => {});

  const missingSuffix = createMemo(() => getMissingBotUsernameEnding(usernameValue(), endings()));


  const trimmedName = createMemo(() => botName().trim());
  const nameError = createMemo(() => {
    const name = trimmedName();
    if(!name) return 'empty';
    if(name.length > MAX_BOT_NAME_LENGTH) return 'tooLong';
    return undefined;
  });

  const submitMutation = createMutation(async() => {
    if(!isValid()) return false;
    const result = await props.onCreate({
      name: trimmedName(),
      username: fullUsername()
    });

    // * taken since it was checked: said under the field, as a check would have
    if(typeof(result) === 'object' && result.usernameTaken) {
      setUsernameStatus({state: 'taken'});
      return false;
    }

    return !!result;
  })

  function validateUsernameLocally(value: string): UsernameStatus | undefined {
    if(!value) return {state: 'idle'};
    if(!/^[a-zA-Z]/.test(value)) {
      return {state: 'invalid', reason: 'mustStartLetter'};
    }
    if(!USERNAME_REGEX.test(value)) {
      return {state: 'invalid', reason: 'invalidChars'};
    }
    if(value.length < MIN_USERNAME_LENGTH) {
      return {state: 'invalid', reason: 'tooShort'};
    }
    if(value.length + getMissingBotUsernameEnding(value, endings()).length > MAX_FULL_BOT_USERNAME_LENGTH) {
      return {state: 'invalid', reason: 'tooLong'};
    }
    return undefined;
  }

  // Constantly check username availability when it changes
  createComputed(on([usernameValue, endings], ([value]) => {
    const managers = bindManagersToSession(rootScope.managers);
    const localResult = validateUsernameLocally(value);
    if(localResult) {
      setUsernameStatus(localResult);
      return;
    }

    setUsernameStatus({state: 'loading'});

    let cancelled = false;

    const timeout = self.setTimeout(async() => {
      if(cancelled) return;

      const result = await managers.appBotsManager.checkUsername(value + missingSuffix());
      if(cancelled) return;

      if(usernameValue() !== value) return; // out-of-date result

      if(result === 'invalid') {
        setUsernameStatus({state: 'invalid', reason: 'unknown'});
      } else {
        setUsernameStatus({state: result});
      }
    }, 500);

    onCleanup(() => {
      cancelled = true;
      self.clearTimeout(timeout);
    });
  }));

  const fullUsername = createMemo(() => usernameValue() + missingSuffix());

  const isValid = createMemo(() => {
    return !nameError() && usernameStatus().state === 'available';
  });

  function handleUsernameChange(value: string) {
    // Sanitize: lowercase, strip non-allowed chars, prevent typing the suffix manually
    setUsernameValue(fitBotUsername(value.replace(/[^a-zA-Z0-9_]/g, ''), endings()));
  }

  const usernameStatusKey = createMemo((): LangPackKey => {
    const s = usernameStatus();
    switch(s.state) {
      case 'idle': return 'CreateBot.Username.Caption';
      case 'loading': return 'CreateBot.Username.Checking';
      case 'available': return 'CreateBot.Username.Available';
      case 'taken': return 'CreateBot.Username.Taken';
      case 'invalid':
        switch(s.reason) {
          case 'tooShort': return 'CreateBot.Username.TooShort';
          case 'tooLong': return 'CreateBot.Username.TooLong';
          case 'mustStartLetter': return 'CreateBot.Username.MustStartLetter';
          case 'invalidChars': return 'CreateBot.Username.InvalidChars';
          case 'unknown': return 'CreateBot.Username.Invalid';
        }
        break;
      case 'error': return 'CreateBot.Username.Error';
    }
  });

  const usernameStatusClass = createMemo(() => {
    const s = usernameStatus();
    if(s.state === 'available') return styles.statusSuccess;
    if(s.state === 'taken' || s.state === 'invalid') return styles.statusError;
    if(s.state === 'loading') return styles.statusLoading;
    return undefined;
  });

  return (
    <PopupElement class={styles.popup} show={show()} onClose={props.onClose}>
      <PopupElement.Header floating>
        <PopupElement.CloseButton />
      </PopupElement.Header>
      <PopupElement.Body class={styles.popupBody}>
        <MediaHeader marginTop marginBottom>
          <MediaHeader.Sticker
            size={120}
            element={<AvatarNewTsx peerId={props.requestingPeerId} size={120} />}
          />
          <MediaHeader.Title>
            <I18nTsx key="CreateBot.Title" />
          </MediaHeader.Title>
          <MediaHeader.Subtitle color="secondary">
            <I18nTsx
              key="CreateBot.Description"
              args={[<PeerTitleTsx peerId={props.requestingPeerId} />]}
            />
          </MediaHeader.Subtitle>
        </MediaHeader>

        <Section caption="CreateBot.Name.Caption">
          <SimpleFormField
            value={botName()}
            onChange={setBotName}
            isError={!!nameError() && botName().length > 0}
          >
            <SimpleFormField.Label>
              <I18nTsx key="CreateBot.Name.Label" />
            </SimpleFormField.Label>
            <SimpleFormField.Input
              forceFieldValue
              maxLength={MAX_BOT_NAME_LENGTH}
            />
          </SimpleFormField>
        </Section>

        <Section caption={
          <Show
            when={usernameStatus().state === 'available'}
            fallback={
              <Show when={usernameStatusKey()}>
                <span class={usernameStatusClass()}>
                  <I18nTsx key={usernameStatusKey()} />
                </span>
              </Show>
            }
          >
            <I18nTsx
              key="CreateBot.Link"
              args={[
                <span class={styles.linkInfoLink} dir="ltr">
                  {getServerLinkLabel(fullUsername())}
                </span>
              ]}
            />
          </Show>
        }>
          <SimpleFormField
            class={styles.usernameField}
            value={usernameValue()}
            onChange={handleUsernameChange}
            isError={usernameStatus().state === 'taken' || usernameStatus().state === 'invalid'}
          >
            <SimpleFormField.SideContent first last class={styles.usernameFieldHiddenPrefix}>
              {USERNAME_PREFIX}
            </SimpleFormField.SideContent>
            <SimpleFormField.Label active>
              <I18nTsx key="CreateBot.Username.Label" />
            </SimpleFormField.Label>
            <SimpleFormField.Input
              forceFieldValue
              class={styles.usernameInput}
              autocapitalize="off"
              autocomplete="off"
              spellcheck={false}
            />
            <div class={styles.usernameOverlay}>
              <span class={styles.usernameOverlayPrefix}>{USERNAME_PREFIX}</span>
              <span class={styles.usernameOverlayValue}>{usernameValue()}</span>
              <span class={styles.usernameOverlaySuffix}>{missingSuffix()}</span>
            </div>
          </SimpleFormField>
        </Section>
      </PopupElement.Body>
      <PopupElement.Footer>
        <PopupElement.FooterButton
          disabled={!isValid() || submitMutation.isPending()}
          langKey="CreateBot.Create"
          callback={() => submitMutation.mutateAsync()}
        />
      </PopupElement.Footer>
    </PopupElement>
  );
};

export default CreateBotPopup;
