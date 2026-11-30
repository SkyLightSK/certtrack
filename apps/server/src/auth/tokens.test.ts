import { SignJWT } from 'jose';
import { describe, expect, it } from 'vitest';
import { TokenService } from './tokens.js';

const secret = 'a-test-secret-that-is-long-enough-123456';
const tokens = new TokenService(secret);

describe('TokenService', () => {
  it('round-trips the user id and role', async () => {
    const token = await tokens.sign({ userId: 'u1', role: 'REVIEWER' });
    expect(await tokens.verify(token)).toEqual({ userId: 'u1', role: 'REVIEWER' });
  });

  it('rejects a token signed with another secret', async () => {
    const other = new TokenService('another-secret-that-is-long-enough-12345');
    const token = await other.sign({ userId: 'u1', role: 'ADMIN' });
    expect(await tokens.verify(token)).toBeNull();
  });

  it('rejects an expired token', async () => {
    const expired = await new SignJWT({ role: 'MEMBER' })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject('u1')
      .setExpirationTime(Math.floor(Date.now() / 1000) - 60)
      .sign(new TextEncoder().encode(secret));
    expect(await tokens.verify(expired)).toBeNull();
  });

  it('rejects garbage', async () => {
    expect(await tokens.verify('not.a.token')).toBeNull();
  });
});
