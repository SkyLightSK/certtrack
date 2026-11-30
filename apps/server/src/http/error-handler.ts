import type { ErrorRequestHandler, RequestHandler } from 'express';
import multer from 'multer';
import type { ApiErrorBody } from '@certtrack/shared';
import { ZodError } from 'zod';
import { HttpError } from './errors.js';

export const notFoundHandler: RequestHandler = (_req, res) => {
  res.status(404).json({ error: 'Not found' } satisfies ApiErrorBody);
};

const uploadMessages: Partial<Record<multer.ErrorCode, string>> = {
  LIMIT_FILE_SIZE: 'Each file must be 10 MB or smaller',
  LIMIT_FILE_COUNT: 'Attach at most 5 files',
  LIMIT_UNEXPECTED_FILE: 'Unexpected file field',
};

export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof ZodError) {
    const details = err.issues.map((issue) => ({
      field: issue.path.join('.'),
      message: issue.message,
    }));
    res.status(400).json({ error: 'Invalid request', details } satisfies ApiErrorBody);
    return;
  }

  if (err instanceof multer.MulterError) {
    const message = uploadMessages[err.code] ?? 'Upload failed';
    res.status(400).json({ error: message } satisfies ApiErrorBody);
    return;
  }

  if (err instanceof HttpError) {
    res.status(err.status).json({ error: err.message } satisfies ApiErrorBody);
    return;
  }

  console.error(err);
  res.status(500).json({ error: 'Something went wrong' } satisfies ApiErrorBody);
};
