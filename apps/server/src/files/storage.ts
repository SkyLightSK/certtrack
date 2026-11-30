import { randomUUID } from 'node:crypto';
import { createReadStream, mkdirSync } from 'node:fs';
import { readdir, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { Readable } from 'node:stream';
import { FILE_EXTENSIONS, STORAGE_KEY_PATTERN } from '@certtrack/shared';
import type { Config } from '../config.js';
import { badRequest, conflict } from '../http/errors.js';
import { BlobStorage } from './blob-storage.js';

export interface StoredFile {
  size: number;
  contentType: string;
}

/**
 * Where evidence files live. The browser uploads each file straight to the URL from
 * `uploadUrl`, so large files never have to fit into an API request.
 */
export interface FileStorage {
  uploadUrl(key: string, contentType: string): Promise<string>;
  /** What actually arrived, or null if nothing was uploaded under this key. */
  stat(key: string): Promise<StoredFile | null>;
  read(key: string): Promise<Readable | null>;
  write(key: string, content: Buffer | string, contentType: string): Promise<void>;
  /** Deletes every file, including uploads that never became part of a submission. */
  clear(): Promise<void>;
}

export function newStorageKey(contentType: string): string {
  const extension = FILE_EXTENSIONS[contentType];
  if (!extension) throw badRequest("This file type isn't accepted");
  return `${randomUUID()}.${extension}`;
}

export function contentTypeOf(key: string): string | undefined {
  const extension = path.extname(key).slice(1);
  return Object.keys(FILE_EXTENSIONS).find((type) => FILE_EXTENSIONS[type] === extension);
}

export function createStorage(config: Pick<Config, 'FILE_STORAGE' | 'UPLOAD_DIR'>): FileStorage {
  return config.FILE_STORAGE === 'blob' ? new BlobStorage() : new DiskStorage(config.UPLOAD_DIR);
}

/** Local disk, for development, tests and docker compose. Uploads go through our own API. */
export class DiskStorage implements FileStorage {
  readonly dir: string;

  constructor(dir: string) {
    this.dir = path.resolve(dir);
    mkdirSync(this.dir, { recursive: true });
  }

  async uploadUrl(key: string): Promise<string> {
    return `/api/uploads/${key}`;
  }

  /** Stores the body of `PUT /api/uploads/:key`. */
  async receive(key: string, contentType: string | undefined, body: Buffer): Promise<void> {
    const file = this.pathOf(key);
    if (!contentType || contentTypeOf(key) !== contentType) {
      throw badRequest("The file type doesn't match the upload");
    }
    try {
      // `wx` fails if the file exists, so an upload can't replace one that's already there.
      await writeFile(file, body, { flag: 'wx' });
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === 'EEXIST') {
        throw conflict('This file was already uploaded');
      }
      throw err;
    }
  }

  async stat(key: string): Promise<StoredFile | null> {
    const contentType = contentTypeOf(key);
    const file = await stat(this.pathOf(key)).catch(() => null);
    return file && contentType ? { size: file.size, contentType } : null;
  }

  async read(key: string): Promise<Readable | null> {
    const file = this.pathOf(key);
    return (await stat(file).catch(() => null)) ? createReadStream(file) : null;
  }

  async write(key: string, content: Buffer | string): Promise<void> {
    await writeFile(this.pathOf(key), content);
  }

  async clear(): Promise<void> {
    const names = await readdir(this.dir);
    await Promise.all(names.map((name) => rm(path.join(this.dir, name), { force: true })));
  }

  private pathOf(key: string): string {
    // Keys come from the database or from the client. Either way, only the exact
    // shape we generate ever becomes part of a path.
    if (!STORAGE_KEY_PATTERN.test(key)) throw badRequest('Invalid file key');
    return path.join(this.dir, key);
  }
}
