import PopupElement, {createPopup, PopupContext} from '@components/popups/indexTsx';
import {createSignal, onCleanup, onMount, untrack, useContext} from 'solid-js';
import InputField from '@components/inputField';
import TelInputField from '@components/telInputField';
import EditPeer from '@components/editPeer';
import {attachClickEvent} from '@helpers/dom/clickEvent';
import {formatPhoneNumber} from '@helpers/formatPhoneNumber';
import {toastNew} from '@components/toast';
import {i18n} from '@lib/langPack';
import ListenerSetter from '@helpers/listenerSetter';
import rootScope from '@lib/rootScope';
import {bindManagersToSession} from '@lib/accounts/bindManagersToAccount';
import {encodeEmailPhone, isEmailIdentityServer} from '@lib/owpengram/emailSignupPhone';

// * `prefill`: a contact someone shared, the way tdesktop opens its AddContactBox from the message
// * On a server that identifies people by email the form asks for an email instead of a number:
// * it goes to importContacts encoded the way the login sends it (release/EMAIL_IDENTITY_CONTRACT.md)
export default async function showCreateContactPopup(prefill?: {
  firstName?: string,
  lastName?: string,
  phone?: string
}): Promise<void> {
  const sessionManagers = bindManagersToSession(rootScope.managers);
  const byEmail = isEmailIdentityServer(await sessionManagers.apiManager.getAppConfig());

  function Inner() {
    const context = useContext(PopupContext);
    const middleware = untrack(() => context.middlewareHelper).get();
    const managers = untrack(() => context.managers);
    const listenerSetter = new ListenerSetter();

    const nameInputField = new InputField({
      label: 'FirstName',
      name: 'create-contact-name',
      maxLength: 70,
      required: true
    });
    nameInputField.container.classList.add('input-field-name');

    const lastNameInputField = new InputField({
      label: 'LastName',
      name: 'create-contact-lastname',
      maxLength: 70
    });

    let telInputField: TelInputField, emailInputField: InputField;
    if(byEmail) {
      emailInputField = new InputField({
        label: 'ContactDetails.Email',
        name: 'create-contact-email',
        plainText: true,
        required: true,
        validate: () => encodeEmailPhone(emailInputField.value) !== undefined
      });
      const emailEl = emailInputField.input;
      emailEl.setAttribute('autocapitalize', 'off');
      emailEl.setAttribute('spellcheck', 'false');
      emailEl.inputMode = 'email';
      if(emailEl instanceof HTMLInputElement) {
        emailEl.type = 'email';
      }
    } else {
      telInputField = new TelInputField({required: true});
      telInputField.validate = () => {
        return !!telInputField.value.match(/\d/);
      };
    }

    const contactInputField = emailInputField || telInputField;
    const inputFields: InputField[] = [nameInputField, lastNameInputField, contactInputField];

    let editPeer: EditPeer;
    let confirmBtn!: HTMLButtonElement;

    const [avatarNode, setAvatarNode] = createSignal<HTMLElement>();

    const onInput = () => {
      const name = nameInputField.value + ' ' + lastNameInputField.value;
      editPeer.avatarElem.render({peerTitle: name});
    };

    listenerSetter.add(nameInputField.input)('input', onInput);
    listenerSetter.add(lastNameInputField.input)('input', onInput);

    const onConfirm = () => {
      const phone = byEmail ? encodeEmailPhone(emailInputField.value) : telInputField.value;
      if(!phone) {
        toastNew({langPackKey: 'EmailSetup.InvalidEmail'});
        return;
      }

      const promise = managers.appUsersManager.importContact(nameInputField.value, lastNameInputField.value, phone);

      promise.then(() => {
        context.hide();
      }, (err: ApiError) => {
        if(err.type === 'NO_USER') {
          toastNew({langPackKey: byEmail ? 'EmailIdentity.NotFound' : 'Contacts.PhoneNumber.NotRegistred'});
          editPeer.disabled = false;
        }
      });

      editPeer.lockWithPromise(promise);
    };

    onCleanup(() => {
      listenerSetter.removeAll();
    });

    onMount(() => {
      editPeer = new EditPeer({
        inputFields,
        listenerSetter,
        doNotEditAvatar: true,
        nextBtn: confirmBtn,
        avatarSize: 100,
        middleware
      });
      setAvatarNode(editPeer.avatarElem.node);

      attachClickEvent(confirmBtn, onConfirm, {listenerSetter});
      context.setBtnConfirmOnEnter(confirmBtn);

      if(prefill) {
        nameInputField.value = prefill.firstName || '';
        lastNameInputField.value = prefill.lastName || '';
        if(prefill.phone && telInputField) {
          telInputField.value = prefill.phone;
          return;
        }
      }

      // * an email has no country code to start it with
      if(byEmail) {
        return;
      }

      managers.appUsersManager.getSelf().then((user) => {
        if(!middleware()) return;
        const formatted = formatPhoneNumber(user.phone);
        if(formatted.code) {
          telInputField.value = '+' + formatted.code.country_code;
        }
      });
    });

    return (
      <>
        <PopupElement.Header>
          <PopupElement.CloseButton />
          <PopupElement.Title title="AddContactTitle" />
          <button ref={confirmBtn} class="btn-primary btn-color-primary">{i18n('Add')}</button>
        </PopupElement.Header>
        <div class="name-fields">
          {nameInputField.container}
          {lastNameInputField.container}
          {avatarNode()}
        </div>
        {contactInputField.container}
      </>
    );
  }

  createPopup(() => (
    <PopupElement
      managers={sessionManagers}
      class="popup-create-contact"
      closable={false}
      old
    >
      <Inner />
    </PopupElement>
  ));
}
