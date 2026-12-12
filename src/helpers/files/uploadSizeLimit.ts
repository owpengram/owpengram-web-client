import {UPLOAD_PART_SIZE} from '@config/limitDefaults';

/** The largest file, in bytes, that so many upload parts carry */
export function getUploadSizeLimit(parts: number) {
  return parts * UPLOAD_PART_SIZE;
}

/** The files no larger than `maxSize`, and the size of the largest of the others (none: `undefined`) */
export function splitTooLargeFiles<T extends Blob>(files: T[], maxSize: number) {
  let tooLargeSize: number;
  const uploadable = files.filter((file) => {
    if(file.size <= maxSize) {
      return true;
    }

    tooLargeSize = Math.max(tooLargeSize ?? 0, file.size);
    return false;
  });

  return {files: uploadable, tooLargeSize};
}
