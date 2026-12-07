import { File } from 'expo-file-system';

import type { UploadFile } from './client';

/**
 * Native: Expo replaces the global `fetch` with `expo/fetch`, whose multipart encoder
 * rejects React Native's `{ uri, name, type }` parts ("`uri` is not supported") and
 * fails the request before it is sent. It accepts any part with `bytes()`, taking the
 * filename and content type from `name` and `type`, which we keep under our control
 * (the backend checks that the extension matches the declared type).
 */
export function filePart(file: UploadFile) {
  return {
    name: file.name,
    type: file.type,
    bytes: () => new File(file.uri).bytes(),
  };
}
