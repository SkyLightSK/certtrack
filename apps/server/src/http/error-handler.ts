import type { ErrorRequestHandler, RequestHandler } from 'express';
import type { ApiErrorBody } from '@certtrack/shared';
import { ZodError } from 'zod';
import { HttpError } from './errors.js';

export const notFoundHandler: RequestHandler = (_req, res) => {
  res.status(404).json({ error: 'Not found' } satisfies ApiErrorBody);
};

/** Errors from Express's body parsers carry a status and a type. */
function isBodyParserError(err: unknown): err is { status: number; type: string } {
  return typeof err === 'object' && err !== null && 'status' in err && 'type' in err;
}

export const errorHandler: ErrorRequestHandler = (err, _req, res, next) => {
  // A download that failed halfway: the status line is gone, so let Express close it.
  if (res.headersSent) {
    next(err);
    return;
  }

  if (err instanceof ZodError) {
    const details = err.issues.map((issue) => ({
      field: issue.path.join('.'),
      message: issue.message,
    }));
    res.status(400).json({ error: 'Invalid request', details } satisfies ApiErrorBody);
    return;
  }

  if (err instanceof HttpError) {
    res.status(err.status).json({ error: err.message } satisfies ApiErrorBody);
    return;
  }

  if (isBodyParserError(err) && err.status < 500) {
    const error =
      err.type === 'entity.too.large' ? 'Each file must be 10 MB or smaller' : 'Invalid request';
    res.status(err.status).json({ error } satisfies ApiErrorBody);
    return;
  }

  console.error(err);
  res.status(500).json({ error: 'Something went wrong' } satisfies ApiErrorBody);
};
