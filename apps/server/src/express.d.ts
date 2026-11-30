import type { User } from '@certtrack/shared';

declare global {
  namespace Express {
    interface Request {
      /** Set by requireAuth */
      user?: User;
    }
  }
}

export {};
