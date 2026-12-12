import apiManagerProxy from '@lib/apiManagerProxy';
import rootScope from '@lib/rootScope';
import {getUploadPartsLimit} from '@config/limitDefaults';
import {getUploadSizeLimit} from '@helpers/files/uploadSizeLimit';

/**
 * The largest file the account the tab shows may upload, read at once: until the app config arrives,
 * tdesktop's defaults (the worker still refuses a file above the server's limit, `FILE_TOO_BIG`)
 */
export default function getMaxUploadSize(isPremium = rootScope.premium) {
  const appConfig = apiManagerProxy.getAppConfig();
  return getUploadSizeLimit(getUploadPartsLimit(appConfig instanceof Promise ? undefined : appConfig, isPremium));
}
