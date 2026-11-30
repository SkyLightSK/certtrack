import request from 'supertest';
import type { User } from '@certtrack/shared';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { app, loginAs, prisma, resetDatabase, type Fixture } from './helpers.js';

let fixture: Fixture;

beforeEach(async () => {
  fixture = await resetDatabase();
});

afterAll(async () => {
  await prisma.$disconnect();
});

const newUser = {
  name: 'Iryna',
  email: 'Iryna@Example.com',
  role: 'REVIEWER',
  password: 'a-long-enough-password',
};

describe('user management', () => {
  it('lets an admin create a user who can then log in', async () => {
    const admin = await loginAs(fixture.users.admin.email);

    const res = await admin.post('/api/users').send(newUser);

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ email: 'iryna@example.com', role: 'REVIEWER' });
    await request(app)
      .post('/api/auth/login')
      .send({ email: 'iryna@example.com', password: newUser.password })
      .expect(200);
  });

  it('rejects a duplicate email', async () => {
    const admin = await loginAs(fixture.users.admin.email);
    const res = await admin.post('/api/users').send({ ...newUser, email: 'member@example.com' });
    expect(res.status).toBe(409);
  });

  it('changes roles, but not your own', async () => {
    const admin = await loginAs(fixture.users.admin.email);

    const res = await admin
      .patch(`/api/users/${fixture.users.member.id}/role`)
      .send({ role: 'REVIEWER' });
    expect((res.body as User).role).toBe('REVIEWER');

    await admin
      .patch(`/api/users/${fixture.users.admin.id}/role`)
      .send({ role: 'MEMBER' })
      .expect(400);
  });

  it('returns 404 for an unknown user', async () => {
    const admin = await loginAs(fixture.users.admin.email);
    await admin.patch('/api/users/nope/role').send({ role: 'MEMBER' }).expect(404);
  });

  it('is closed to everyone else', async () => {
    const reviewer = await loginAs(fixture.users.reviewer.email);
    await reviewer.get('/api/users').expect(403);
    await reviewer.post('/api/users').send(newUser).expect(403);
  });
});
