import type {User} from '@layer';
import showCreateBotPopup from '@components/popups/createBot';
import {toastNew} from '@components/toast';
import wrapPeerTitle from '@components/wrappers/peerTitle';
import {wrapFormattedDuration} from '@components/wrappers/wrapDuration';
import formatDuration from '@helpers/formatDuration';
import {bindManagersToSession} from '@lib/accounts/bindManagersToAccount';
import type {AppManagers} from '@lib/managers';
import rootScope from '@lib/rootScope';
import SolidJSHotReloadGuardProvider, {hotReloadGuard} from '@lib/solidjs/hotReloadGuardProvider';

export type OpenCreateManagedBotOptions = {
  /** The bot that will manage the new one: the one whose button or Mini App asked, or the link's */
  managerId: PeerId,
  suggestedName?: string,
  suggestedUsername?: string,
  /** Made from a `t.me/newbot/<manager>/...` link (bots.createBot's via_deeplink) */
  viaDeeplink?: boolean,
  /** Done with the new bot before the popup closes: what answers the bot that asked for it */
  onCreated?: (user: User.user) => MaybePromise<unknown>,
  /** Whether the new bot's chat opens once it is made - not from a Mini App, which stays open */
  openChat?: boolean,
  /** The popup closed with no bot made */
  onCancel?: () => void
};

/** The `@username`, or the name, a bot is called by in a toast */
export async function wrapBotName(managers: Pick<AppManagers, 'appUsersManager'>, peerId: PeerId) {
  const user = await managers.appUsersManager.getUser(peerId.toUserId());
  const username = user && (user.username || user.usernames?.find((username) => username.pFlags.active)?.username);
  return username ? '@' + username : wrapPeerTitle({peerId});
}

/**
 * A managed bot (https://core.telegram.org/api/bots/managed-bots): the user names it and its username,
 * and it is made for `managerId` to run (bots.createBot). The one flow for a bot's
 * `requestPeerTypeCreateBot` button, the same button asked for by its Mini App, and a `t.me/newbot` link -
 * as tdesktop's `ShowCreateManagedBotBox` is.
 */
export default function openCreateManagedBot(options: OpenCreateManagedBotOptions) {
  const managers = bindManagersToSession(rootScope.managers);
  const {managerId} = options;
  let created = false;

  showCreateBotPopup({
    requestingPeerId: managerId,
    suggestedBotName: options.suggestedName,
    suggestedUsername: options.suggestedUsername,
    onCreate: async({name, username}) => {
      let result: Awaited<ReturnType<typeof managers.appBotsManager.createManagedBot>>;
      try {
        result = await managers.appBotsManager.createManagedBot({
          managerId,
          botName: name,
          username,
          viaDeeplink: options.viaDeeplink
        });
      } catch{
        return false;
      }

      if(result.status === 'wait') {
        toastNew({
          langPackKey: 'CreateBot.TooManyBotsCreated',
          langPackArguments: [wrapFormattedDuration(formatDuration(result.waitTime))]
        });
        return true; // Close it, wait time is long
      }

      if(result.status === 'error') {
        switch(result.error) {
          case 'USERNAME_OCCUPIED':
          case 'USERNAME_INVALID':
          case 'USERNAME_SUFFIX_MISSING':
            return {usernameTaken: true};
          case 'BOT_CREATE_LIMIT_EXCEEDED':
            toastNew({langPackKey: 'CreateBot.LimitExceeded'});
            return false;
          case 'MANAGER_PERMISSION_MISSING':
            toastNew({langPackKey: 'CreateBot.NoManage', langPackArguments: [await wrapBotName(managers, managerId)]});
            return true;
          default:
            toastNew({langPackKey: 'CreateBot.FailedToCreate'});
            return false;
        }
      }

      created = true;
      const user = result.user;
      try {
        await options.onCreated?.(user);
      } catch{}

      const botPeerId = user.id.toPeerId(false);
      if(options.openChat ?? true) {
        hotReloadGuard.appImManager.setInnerPeer({peerId: botPeerId});
      }

      const [botTitle, managerTitle] = await Promise.all([
        wrapPeerTitle({peerId: botPeerId}),
        wrapPeerTitle({peerId: managerId})
      ]);
      toastNew({langPackKey: 'CreateBot.Created', langPackArguments: [botTitle, managerTitle]});

      return true;
    },
    onClose: () => {
      if(!created) {
        options.onCancel?.();
      }
    },
    HotReloadGuard: SolidJSHotReloadGuardProvider
  });
}
