import formatBytes from '@helpers/formatBytes';
import {getUploadSizeLimit} from '@helpers/files/uploadSizeLimit';

/**
 * An upload limit of so many parts, said as the size it is: 512 parts "256 MB", 2048 "1 GB", 3000 "1.5 GB" —
 * a server may set any number of them
 */
export default function formatUploadSizeLimit(parts: number) {
  return formatBytes(getUploadSizeLimit(parts), 1);
}
