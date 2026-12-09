import { getSession } from 'next-auth/react';
import axiosInstance from './axios';

/*
 * Uploads go through the seller API (POST /v1/seller/media): the server checks
 * the file, stores it and answers its public link. The browser never holds
 * storage keys.
 */

const MAX_BYTES = 5 * 1024 * 1024;
const TYPES = {
  image: ['image/jpeg', 'image/png', 'image/webp'],
  document: ['application/pdf', 'image/jpeg', 'image/png'],
};

/** '' when the file is fine, otherwise a message for the seller. */
export function checkFile(file, kind = 'image') {
  if (!file) return 'Choose a file';
  if (!TYPES[kind].includes(file.type)) {
    return kind === 'document' ? 'Use a PDF, JPG or PNG file' : 'Use a JPG, PNG or WebP photo';
  }
  if (file.size > MAX_BYTES) return 'Files must be 5 MB or smaller';
  return '';
}

/**
 * Uploads one file and answers its public URL.
 * folder: 'products' or 'variations' (photos), 'documents' (PDF or photo).
 * Throws an axios error with the server's message when the file is refused.
 */
export async function uploadFile(file, folder = 'products') {
  const session = await getSession();
  const form = new FormData();
  form.append('file', file);
  const res = await axiosInstance.post('/v1/seller/media', form, {
    params: { folder },
    // multipart, so the instance's JSON default doesn't turn the file into text
    headers: { Authorization: `Bearer ${session?.accessToken}`, 'Content-Type': 'multipart/form-data' },
    timeout: 120000,
  });
  const url = res.data?.url;
  if (!url) throw new Error('The upload did not finish. Please try again');
  return url;
}

export default uploadFile;
