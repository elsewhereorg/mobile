import type { UploadFile } from './client';

/**
 * Web: picked files arrive as blob: or data: URLs. Fetch them into a real File so the
 * browser's FormData sends bytes (a `{ uri }` object would be sent as "[object Object]").
 */
export async function filePart(file: UploadFile): Promise<Blob> {
  const blob = await (await fetch(file.uri)).blob();
  return new File([blob], file.name, { type: file.type || blob.type });
}
