import { pipeline } from 'node:stream/promises';
import express, { Router } from 'express';
import { MAX_FILE_SIZE, UploadRequestSchema, type UploadTarget } from '@certtrack/shared';
import type { AppDeps } from '../app.js';
import { requireRole } from '../auth/middleware.js';
import { notFound } from '../http/errors.js';
import { DiskStorage, newStorageKey } from './storage.js';

export function filesRouter({ prisma, storage }: AppDeps) {
  const router = Router();

  // Step 1 of a submission: where to upload each file. Size and type are checked here
  // for a quick answer, and enforced again by the storage and on submit.
  router.post('/uploads', requireRole('MEMBER', 'ADMIN'), async (req, res) => {
    const { files } = UploadRequestSchema.parse(req.body);
    const targets = await Promise.all(
      files.map(async (file): Promise<UploadTarget> => {
        const key = newStorageKey(file.type);
        return { key, url: await storage.uploadUrl(key, file.type) };
      }),
    );
    res.json(targets);
  });

  // Step 2 when files are on local disk. With Blob storage the browser uploads to
  // Vercel instead and this route doesn't exist.
  if (storage instanceof DiskStorage) {
    router.put(
      '/uploads/:key',
      requireRole('MEMBER', 'ADMIN'),
      express.raw({ type: () => true, limit: MAX_FILE_SIZE }),
      async (req, res) => {
        await storage.receive(req.params.key as string, req.get('content-type'), req.body);
        res.status(204).end();
      },
    );
  }

  router.get('/files/:id', async (req, res) => {
    const file = await prisma.evidenceFile.findUnique({ where: { id: req.params.id } });
    const content = file && (await storage.read(file.storedName));
    if (!file || !content) throw notFound('File not found');

    // Always a download, never shown inline, so an uploaded file can't run
    // scripts on our origin.
    res.attachment(file.originalName);
    res.type(file.mimeType);
    await pipeline(content, res);
  });

  return router;
}
