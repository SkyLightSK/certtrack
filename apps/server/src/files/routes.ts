import { Router } from 'express';
import type { AppDeps } from '../app.js';
import { notFound } from '../http/errors.js';

export function filesRouter({ prisma, storage }: AppDeps) {
  const router = Router();

  router.get('/files/:id', async (req, res) => {
    const file = await prisma.evidenceFile.findUnique({ where: { id: req.params.id } });
    if (!file) throw notFound('File not found');

    // Always a download, never shown inline, so an uploaded file can't run
    // scripts on our origin.
    res.download(storage.pathOf(file.storedName), file.originalName, {
      headers: { 'Content-Type': file.mimeType },
    });
  });

  return router;
}
