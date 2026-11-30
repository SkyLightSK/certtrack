import { Readable } from 'node:stream';
import type { ReadableStream } from 'node:stream/web';
import {
  BlobNotFoundError,
  del,
  get,
  head,
  issueSignedToken,
  list,
  presignUrl,
  put,
} from '@vercel/blob';
import { MAX_FILE_SIZE } from '@certtrack/shared';
import type { FileStorage, StoredFile } from './storage.js';

const PREFIX = 'evidence/';
const UPLOAD_WINDOW_MS = 15 * 60 * 1000;

/**
 * Vercel Blob, used on Vercel. The store is private: files are only readable through
 * our API, which checks the session first. Credentials come from the environment
 * (BLOB_READ_WRITE_TOKEN, or OIDC on Vercel).
 */
export class BlobStorage implements FileStorage {
  async uploadUrl(key: string, contentType: string): Promise<string> {
    const pathname = PREFIX + key;
    // Blob enforces these itself, so the browser can't upload something else or
    // something bigger with this URL.
    const limits = { allowedContentTypes: [contentType], maximumSizeInBytes: MAX_FILE_SIZE };
    const token = await issueSignedToken({
      pathname,
      operations: ['put'],
      validUntil: Date.now() + UPLOAD_WINDOW_MS,
      ...limits,
    });
    const { presignedUrl } = await presignUrl(token, {
      operation: 'put',
      pathname,
      access: 'private',
      addRandomSuffix: false,
      allowOverwrite: false,
      ...limits,
    });
    return presignedUrl;
  }

  async stat(key: string): Promise<StoredFile | null> {
    try {
      const blob = await head(PREFIX + key);
      return { size: blob.size, contentType: blob.contentType };
    } catch (err) {
      if (err instanceof BlobNotFoundError) return null;
      throw err;
    }
  }

  async read(key: string): Promise<Readable | null> {
    const result = await get(PREFIX + key, { access: 'private' });
    if (result?.statusCode !== 200) return null;
    return Readable.fromWeb(result.stream as ReadableStream<Uint8Array>);
  }

  async write(key: string, content: Buffer | string, contentType: string): Promise<void> {
    await put(PREFIX + key, content, { access: 'private', contentType, addRandomSuffix: false });
  }

  async clear(): Promise<void> {
    let cursor: string | undefined;
    do {
      const page = await list({ prefix: PREFIX, cursor });
      if (page.blobs.length > 0) await del(page.blobs.map((blob) => blob.pathname));
      cursor = page.cursor;
    } while (cursor);
  }
}
