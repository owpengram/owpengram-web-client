/*
 * Premium, limits, Stars and boosts.
 *
 * Popup modules are imported inside `open()` — see the note in `confirmations.ts`.
 */

import noop from '@helpers/noop';
import rootScope from '@lib/rootScope';
import {defineStories, PopupStory} from '../registry';
import {premiumGiftOptions} from '../fixtures';
import {mockAppConfig} from '../mockManagers';

/**
 * A file too large to send, from an account with Premium or without: the server's limits are OwpenGram's own
 * (512 parts, 256 MB, and 2048 with Premium, 1 GB), which no "double" describes
 */
function fileTooLargeStory(options: {
  id: string,
  title: string,
  premium: boolean,
  fileSize: number,
  locked?: boolean
}): Omit<PopupStory, 'group'> {
  return {
    id: options.id,
    title: options.title,
    managers: {
      apiManager: {
        getLimit: (_type: string, isPremium?: boolean) => isPremium ? 2048 : 512,
        ...(options.locked ? {getAppConfig: () => ({...mockAppConfig, premium_purchase_blocked: true})} : {})
      }
    },
    open: async(ctx) => {
      const {default: showLimitPopup} = await import('@components/popups/limit');
      // * the account's Premium as the story has it, the sandbox's own given back once the box is gone
      const premium = rootScope.premium;
      rootScope.premium = options.premium;
      await showLimitPopup('uploadFileParts', undefined, {
        fileSize: options.fileSize,
        onClose: () => {
          rootScope.premium = premium;
        }
      });
    }
  };
}

const MB = 1024 * 1024;

defineStories('Premium & Stars', [
  {
    id: 'limit/folders',
    title: 'Limit reached — folders',
    open: async(ctx) => {
      const {default: showLimitPopup} = await import('@components/popups/limit');
      await showLimitPopup('folders');
    }
  },
  {
    id: 'limit/pin',
    title: 'Limit reached — pinned chats',
    open: async(ctx) => {
      const {default: showLimitPopup} = await import('@components/popups/limit');
      await showLimitPopup('pin');
    }
  },
  {
    id: 'limit/folderPin',
    title: 'Limit reached — pinned chats in the archive',
    open: async(ctx) => {
      const {default: showLimitPopup} = await import('@components/popups/limit');
      await showLimitPopup('folderPin');
    }
  },
  fileTooLargeStory({
    id: 'limit/fileSize',
    title: 'File too large — without Premium',
    premium: false,
    fileSize: 300 * MB
  }),
  fileTooLargeStory({
    id: 'limit/fileSize/abovePremium',
    title: 'File too large — above even Premium\'s limit',
    premium: false,
    fileSize: 1500 * MB
  }),
  fileTooLargeStory({
    id: 'limit/fileSize/premium',
    title: 'File too large — with Premium',
    premium: true,
    fileSize: 1500 * MB
  }),
  fileTooLargeStory({
    id: 'limit/fileSize/locked',
    title: 'File too large — Premium cannot be bought',
    premium: false,
    fileSize: 300 * MB,
    locked: true
  }),
  {
    id: 'limit/channels',
    title: 'Limit reached — channels (with inactive-chat picker)',
    managers: {
      appChatsManager: {getInactiveChannels: () => [] as Array<{id: ChatId, date: number}>}
    },
    open: async(ctx) => {
      const {showChannelsTooMuchPopup} = await import('@components/popups/channelsTooMuch');
      showChannelsTooMuchPopup().catch(noop);
    }
  },
  {
    id: 'premium/boarding',
    title: 'Telegram Premium',
    open: async(ctx) => {
      const {default: showPremiumPopup} = await import('@components/popups/premium');
      showPremiumPopup();
    }
  },
  {
    id: 'premium/feature',
    title: 'Telegram Premium — one feature',
    open: async(ctx) => {
      const {default: showPremiumPopup} = await import('@components/popups/premium');
      showPremiumPopup({feature: 'stories'});
    }
  },
  {
    id: 'premium/business',
    title: 'Telegram Business',
    open: async(ctx) => {
      const {showBusinessPopup} = await import('@components/popups/premium');
      showBusinessPopup();
    }
  },
  {
    id: 'giftPremium',
    fixtureOnly: true,
    title: 'Gift Premium',
    open: async(ctx) => {
      const {default: showGiftPremiumPopup} = await import('@components/popups/giftPremium');
      showGiftPremiumPopup(ctx.peer('private'), premiumGiftOptions);
    }
  },
  {
    id: 'stars/topup',
    title: 'Stars — top up',
    open: async(ctx) => {
      const {default: showStarsPopup} = await import('@components/popups/stars');

      showStarsPopup({itemPrice: 500, onTopup: noop});
    }
  },
  {
    id: 'stars/balance',
    title: 'Stars — balance & history',
    open: async(ctx) => {
      const {default: showStarsPopup} = await import('@components/popups/stars');

      showStarsPopup();
    }
  },
  {
    id: 'makePaid',
    title: 'Make media paid',
    open: async(ctx) => {
      const {default: showMakePaidPopup} = await import('@components/popups/makePaid');
      showMakePaidPopup(noop);
    }
  },
  {
    id: 'boost/channel',
    title: 'Boost a channel',
    open: async(ctx) => {
      const {default: showBoostPopup} = await import('@components/popups/boost');
      showBoostPopup(ctx.peer('channel'));
    }
  }
]);

// The sandbox reloads on an edit anyway (watchForEdits). Accepting here keeps an edit of a popup this story imports
// from climbing through the story to the app's root once the sandbox has been opened on the dev server.
if(import.meta.hot) import.meta.hot.accept();
