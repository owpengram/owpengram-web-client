import PaidMessagesInterceptor, {PAYMENT_REJECTED} from '@components/chat/paidMessagesInterceptor';
import PeerTitle from '@components/peerTitle';
import showPeerPopup from '@components/popups/peer';
import {showSharingPickerPopup} from '@components/popups/pickUser';
import rootScope from '@lib/rootScope';
import {bindManagersToSession} from '@lib/accounts/bindManagersToAccount';
import {hotReloadGuard} from '@lib/solidjs/hotReloadGuardProvider';
import {getPeerEmail, isEmailIdentityServer} from '@lib/owpengram/emailSignupPhone';
import {toastNew} from '@components/toast';

/**
 * A contact of mine with a phone number can be sent on to another chat. On a server that identifies
 * people by email, a contact whose email I can see is sent as a vCard with the EMAIL and no number
 * (release/EMAIL_IDENTITY_CONTRACT.md, v2); a contact whose email is private keeps the action too, so it
 * doesn't vanish, and `shareContact` explains there is nothing to share.
 */
export async function canShareContact(contactPeerId: PeerId) {
  const managers = bindManagersToSession(rootScope.managers);
  if(rootScope.myId === contactPeerId || !contactPeerId.isUser()) {
    return false;
  }

  const [appConfig, isContact, user] = await Promise.all([
    managers.apiManager.getAppConfig(),
    managers.appPeersManager.isContact(contactPeerId),
    managers.appUsersManager.getUser(contactPeerId.toUserId())
  ]);
  if(!isContact) {
    return false;
  }

  return isEmailIdentityServer(appConfig) ? true : !!user.phone;
}

/**
 * Sends the contact to a chat picked for it and opens that chat. On an email server a contact whose
 * email is private has nothing to put in the card: a toast says so and nothing is sent.
 */
export default async function shareContact(contactPeerId: PeerId) {
  const managers = bindManagersToSession(rootScope.managers);
  const [appConfig, user] = await Promise.all([
    managers.apiManager.getAppConfig(),
    managers.appUsersManager.getUser(contactPeerId.toUserId())
  ]);
  if(isEmailIdentityServer(appConfig) && !getPeerEmail(appConfig, user?.phone || '')) {
    toastNew({
      langPackKey: 'EmailIdentity.ContactEmailPrivate',
      langPackArguments: [new PeerTitle({peerId: contactPeerId}).element]
    });
    return;
  }

  showSharingPickerPopup({
    onSelect: async(chosen) => {
      const {peerId, threadId, monoforumThreadId} = chosen[0];
      // * the contact goes from the account it was picked on, or not at all once the tab is on another
      const managers = bindManagersToSession(rootScope.managers);
      const preparedPaymentResult = await PaidMessagesInterceptor.prepareStarsForPayment({messageCount: 1, peerId});
      if(preparedPaymentResult === PAYMENT_REJECTED) throw new Error();

      const send = () => {
        managers.appMessagesManager.sendContact({peerId, threadId, contactPeerId, confirmedPaymentResult: preparedPaymentResult, monoforumThreadId});
        hotReloadGuard.appImManager.setInnerPeer({peerId, threadId});
      };

      if(preparedPaymentResult) return void send();

      return new Promise((resolve, reject) => {
        showPeerPopup('', {
          titleLangKey: 'SendMessageTitle',
          descriptionLangKey: 'SendContactToGroupText',
          descriptionLangArgs: [new PeerTitle({peerId, dialog: true}).element],
          buttons: [{
            langKey: 'Send',
            callback: async() => {
              resolve();
              send();
            }
          }, {
            langKey: 'Cancel',
            callback: () => {
              reject();
            },
            isCancel: true
          }],
          peerId
        });
      });
    }
  });
}
