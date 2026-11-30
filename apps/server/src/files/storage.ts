import { randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { unlink } from 'node:fs/promises';
import path from 'node:path';
import multer from 'multer';
import { ALLOWED_MIME_TYPES, MAX_FILE_SIZE, MAX_FILES_PER_SUBMISSION } from '@certtrack/shared';
import { badRequest } from '../http/errors.js';

/**
 * Evidence files on local disk. Names on disk are random UUIDs, so nothing the
 * user sends ends up in a path. On a real deployment this would be S3 or similar.
 */
export class FileStorage {
  readonly dir: string;

  constructor(dir: string) {
    this.dir = path.resolve(dir);
    mkdirSync(this.dir, { recursive: true });
  }

  /** Multer middleware for the `files` field of a multipart form. */
  uploadMiddleware() {
    return multer({
      storage: multer.diskStorage({
        destination: this.dir,
        filename: (_req, _file, cb) => cb(null, randomUUID()),
      }),
      limits: { fileSize: MAX_FILE_SIZE, files: MAX_FILES_PER_SUBMISSION },
      // The default is latin1, which mangles non-ASCII file names.
      defParamCharset: 'utf8',
      fileFilter: (_req, file, cb) => {
        if (file.mimetype in ALLOWED_MIME_TYPES) cb(null, true);
        else cb(badRequest(`${file.originalname}: this file type isn't accepted`));
      },
    }).array('files', MAX_FILES_PER_SUBMISSION);
  }

  pathOf(storedName: string): string {
    return path.join(this.dir, storedName);
  }

  async remove(storedNames: string[]): Promise<void> {
    await Promise.all(storedNames.map((name) => unlink(this.pathOf(name)).catch(() => {})));
  }
}
