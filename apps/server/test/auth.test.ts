import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { app, loginAs, PASSWORD, prisma, resetDatabase, type Fixture } from './helpers.js';

let fixture: Fixture;

beforeEach(async () => {
  fixture = await resetDatabase();
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe('POST /api/auth/login', () => {
  it('sets an httpOnly session cookie and returns the user', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'MEMBER@example.com', password: PASSWORD });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ email: 'member@example.com', role: 'MEMBER' });
    expect(res.body).not.toHaveProperty('passwordHash');

    const cookie = String(res.headers['set-cookie']);
    expect(cookie).toMatch(/certtrack_session=/);
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Strict/i);
  });

  it('gives the same answer for a wrong password and an unknown email', async () => {
    const wrongPassword = await request(app)
      .post('/api/auth/login')
      .send({ email: 'member@example.com', password: 'nope' });
    const unknownEmail = await request(app)
      .post('/api/auth/login')
      .send({ email: 'nobody@example.com', password: 'nope' });

    expect(wrongPassword.status).toBe(401);
    expect(unknownEmail.status).toBe(401);
    expect(wrongPassword.body).toEqual(unknownEmail.body);
  });

  it('validates the body', async () => {
    const res = await request(app).post('/api/auth/login').send({ email: 'not-an-email' });
    expect(res.status).toBe(400);
    expect(res.body.details.map((d: { field: string }) => d.field)).toEqual(['email', 'password']);
  });
});

describe('session', () => {
  it('protects the API', async () => {
    const res = await request(app).get('/api/requirements');
    expect(res.status).toBe(401);
  });

  it('ignores a tampered cookie', async () => {
    const res = await request(app)
      .get('/api/requirements')
      .set('Cookie', 'certtrack_session=eyJhbGciOiJub25lIn0.eyJzdWIiOiJ4In0.');
    expect(res.status).toBe(401);
  });

  it('reports no user when nobody is logged in', async () => {
    const res = await request(app).get('/api/auth/session');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ user: null });
  });

  it('returns the current user and ends on logout', async () => {
    const agent = await loginAs(fixture.users.reviewer.email);

    const session = await agent.get('/api/auth/session');
    expect(session.body.user).toMatchObject({ id: fixture.users.reviewer.id, role: 'REVIEWER' });

    await agent.post('/api/auth/logout').expect(204);
    expect((await agent.get('/api/auth/session')).body).toEqual({ user: null });
    await agent.get('/api/requirements').expect(401);
  });

  it('picks up a role change without logging in again', async () => {
    const agent = await loginAs(fixture.users.member.email);
    await agent.get('/api/reviews/queue').expect(403);

    await prisma.user.update({
      where: { id: fixture.users.member.id },
      data: { role: 'REVIEWER' },
    });

    await agent.get('/api/reviews/queue').expect(200);
  });
});
