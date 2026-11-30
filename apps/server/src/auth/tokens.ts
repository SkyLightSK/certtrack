import { SignJWT, jwtVerify } from 'jose';
import type { Role } from '@certtrack/shared';

export const SESSION_COOKIE = 'certtrack_session';
export const SESSION_TTL_SECONDS = 8 * 60 * 60;

export interface SessionClaims {
  userId: string;
  role: Role;
}

export class TokenService {
  private readonly key: Uint8Array;

  constructor(secret: string) {
    this.key = new TextEncoder().encode(secret);
  }

  sign({ userId, role }: SessionClaims): Promise<string> {
    return new SignJWT({ role })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(userId)
      .setIssuedAt()
      .setExpirationTime(`${SESSION_TTL_SECONDS}s`)
      .sign(this.key);
  }

  /** Returns null for anything that isn't a valid, unexpired token. */
  async verify(token: string): Promise<SessionClaims | null> {
    try {
      const { payload } = await jwtVerify(token, this.key, { algorithms: ['HS256'] });
      if (!payload.sub || typeof payload.role !== 'string') return null;
      return { userId: payload.sub, role: payload.role as Role };
    } catch {
      return null;
    }
  }
}
