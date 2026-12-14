import {Component, onMount} from 'solid-js';
import PrivacySection from '@components/privacySection';
import {i18n, LangPackKey} from '@lib/langPack';
import anchorCopy from '@helpers/dom/anchorCopy';
import PrivacyType from '@appManagers/utils/privacy/privacyType';
import {useSuperTab} from '@components/solidJsTabs/superTabProvider';
import {usePromiseCollector} from '@components/solidJsTabs/promiseCollector';
import type {AppPrivacyPhoneNumberTab} from '@components/solidJsTabs/tabs';
import {isEmailIdentityServer} from '@lib/owpengram/emailSignupPhone';

const PrivacyPhoneNumber: Component = () => {
  const [tab] = useSuperTab<typeof AppPrivacyPhoneNumberTab>();
  const promiseCollector = usePromiseCollector();

  onMount(() => {
    tab.container.classList.add('privacy-tab', 'privacy-phone-number');
  });

  promiseCollector.collect((async() => {
    // * a server that identifies people by email: the email plays the number's part
    // * (release/EMAIL_IDENTITY_CONTRACT.md, v2) -- who can see it (privacyKeyPhoneNumber there), and who
    // * can find the account by it (privacyKeyAddedByPhone). Both always shown: finding by an email is a
    // * lookup of its own, not something that follows from seeing it
    if(isEmailIdentityServer(await tab.managers.apiManager.getAppConfig())) {
      tab.title.replaceChildren(i18n('EmailIdentity.PrivacyEmail'));
      const seeCaption: LangPackKey = 'EmailIdentity.PrivacySeeEmailInfo';
      new PrivacySection({
        tab,
        title: 'EmailIdentity.PrivacySeeEmailTitle',
        inputKey: 'inputPrivacyKeyPhoneNumber',
        captions: [seeCaption, seeCaption, seeCaption],
        exceptionTexts: ['PrivacySettingsController.NeverShare', 'PrivacySettingsController.AlwaysShare'],
        appendTo: tab.scrollable,
        managers: tab.managers
      });

      const findCaption: LangPackKey = 'EmailIdentity.PrivacyFindByEmailInfo';
      new PrivacySection({
        tab,
        title: 'EmailIdentity.PrivacyFindByEmailTitle',
        inputKey: 'inputPrivacyKeyAddedByPhone',
        captions: [findCaption, findCaption, ''],
        noExceptions: true,
        skipTypes: [PrivacyType.Nobody],
        appendTo: tab.scrollable,
        managers: tab.managers
      });
      return;
    }

    const formatted = '+' + (await tab.managers.appUsersManager.getSelf()).phone;
    const captionEl = document.createElement('div');
    captionEl.append(
      i18n('PrivacyPhoneInfo'),
      document.createElement('br'),
      document.createElement('br'),
      i18n('PrivacyPhoneInfo4'),
      document.createElement('br'),
      anchorCopy({
        mePath: formatted
      })
    );

    // * "added by phone" goes back to "Everybody" as the phone number's type changes, never as it loads: the two
    // * sections' rules come in any order, and a reset then would stand for a change nobody made
    let phoneType: PrivacyType;
    const phoneSection = new PrivacySection({
      tab,
      title: 'PrivacyPhoneTitle',
      inputKey: 'inputPrivacyKeyPhoneNumber',
      captions: [captionEl, captionEl, ''],
      exceptionTexts: ['PrivacySettingsController.NeverShare', 'PrivacySettingsController.AlwaysShare'],
      appendTo: tab.scrollable,
      onRadioChange: (type) => {
        if(phoneType !== undefined && type !== phoneType) {
          s.setRadio(PrivacyType.Everybody);
        }
        phoneType = type;
        s.radioSection.container.classList.toggle('hide', type !== PrivacyType.Nobody);
      },
      managers: tab.managers
    });

    const sCaption: LangPackKey = 'PrivacyPhoneInfo3';
    const s = new PrivacySection({
      tab,
      title: 'PrivacyPhoneTitle2',
      inputKey: 'inputPrivacyKeyAddedByPhone',
      captions: [sCaption, sCaption, ''],
      noExceptions: true,
      skipTypes: [PrivacyType.Nobody],
      managers: tab.managers
    });

    tab.scrollable.container.insertBefore(s.radioSection.container, phoneSection.radioSection.container.nextSibling);
  })());

  return null;
};

export default PrivacyPhoneNumber;
