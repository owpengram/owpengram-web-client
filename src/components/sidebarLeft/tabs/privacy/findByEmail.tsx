import privacyTab from './privacyTab';
import PrivacySection from '@components/privacySection';
import {LangPackKey} from '@lib/langPack';

const caption: LangPackKey = 'EmailIdentity.PrivacyFindByEmailInfo';

// * a server that identifies people by email: who can find the account by its full email
// * (privacyKeyAddedByPhone there; release/EMAIL_IDENTITY_CONTRACT.md). A row and a screen of its own,
// * next to "Email" (who can see it), so each row says what its own key is set to. Unlike Telegram's
// * "added by phone", "Nobody" is offered: an email is no number in someone's address book
export default privacyTab('privacy-find-by-email', (tab) => {
  new PrivacySection({
    tab,
    title: 'EmailIdentity.PrivacyFindByEmailTitle',
    inputKey: 'inputPrivacyKeyAddedByPhone',
    captions: [caption, caption, caption],
    noExceptions: true,
    appendTo: tab.scrollable,
    managers: tab.managers
  });
});
