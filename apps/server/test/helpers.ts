import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { hashPassword } from '../src/auth/passwords.js';
import { loadConfig } from '../src/config.js';
import { createPrismaClient } from '../src/db.js';
import { FileStorage } from '../src/files/storage.js';
import type { Role } from '../src/generated/prisma/client.js';

export const PASSWORD = 'correct-horse-battery';

export const config = loadConfig({
  NODE_ENV: 'test',
  DATABASE_URL: process.env.DATABASE_URL,
  JWT_SECRET: 'test-secret-that-is-at-least-32-characters',
  UPLOAD_DIR: mkdtempSync(path.join(tmpdir(), 'certtrack-test-')),
});

export const prisma = createPrismaClient(config.DATABASE_URL);
export const storage = new FileStorage(config.UPLOAD_DIR);
export const app = createApp({ prisma, config, storage });

// Hashing is deliberately slow, so the fixture users share one hash.
const passwordHash = hashPassword(PASSWORD);

export interface Fixture {
  users: Record<'member' | 'otherMember' | 'reviewer' | 'admin', { id: string; email: string }>;
  requirements: { energy: string; lighting: string; waste: string };
}

export async function resetDatabase(): Promise<Fixture> {
  await prisma.activityEvent.deleteMany();
  await prisma.submission.deleteMany();
  await prisma.requirement.deleteMany();
  await prisma.section.deleteMany();
  await prisma.user.deleteMany();

  const hash = await passwordHash;
  const user = (key: string, role: Role) =>
    prisma.user.create({
      data: { name: key, email: `${key}@example.com`, role, passwordHash: hash },
      select: { id: true, email: true },
    });

  const users = {
    member: await user('member', 'MEMBER'),
    otherMember: await user('other', 'MEMBER'),
    reviewer: await user('reviewer', 'REVIEWER'),
    admin: await user('admin', 'ADMIN'),
  };

  const energy = await prisma.section.create({
    data: { code: 'EN', title: 'Energy', position: 0 },
  });
  const waste = await prisma.section.create({ data: { code: 'WA', title: 'Waste', position: 1 } });
  const requirement = (sectionId: string, code: string, title: string, position: number) =>
    prisma.requirement.create({
      data: { sectionId, code, title, description: '', guidance: '', position },
    });

  return {
    users,
    requirements: {
      energy: (await requirement(energy.id, 'EN-1', 'Energy baseline', 0)).id,
      lighting: (await requirement(energy.id, 'EN-2', 'Efficient lighting', 1)).id,
      waste: (await requirement(waste.id, 'WA-1', 'Waste audit', 0)).id,
    },
  };
}

/** A supertest agent that keeps the session cookie between requests. */
export async function loginAs(email: string) {
  const agent = request.agent(app);
  const res = await agent.post('/api/auth/login').send({ email, password: PASSWORD });
  if (res.status !== 200) throw new Error(`login as ${email} failed: ${res.status}`);
  return agent;
}

export const pdf = (name = 'report.pdf') => ({
  buffer: Buffer.from('%PDF-1.4 test file'),
  options: { filename: name, contentType: 'application/pdf' },
});
