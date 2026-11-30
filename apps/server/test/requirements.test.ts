import { existsSync, readdirSync } from 'node:fs';
import type { RequirementDetail, RequirementListItem } from '@certtrack/shared';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { config, loginAs, pdf, prisma, resetDatabase, storage, type Fixture } from './helpers.js';

let fixture: Fixture;

beforeEach(async () => {
  fixture = await resetDatabase();
});

afterAll(async () => {
  await prisma.$disconnect();
});

const filesOnDisk = () => readdirSync(config.UPLOAD_DIR).length;

async function submitAs(email: string, requirementId: string, fileName = 'report.pdf') {
  const agent = await loginAs(email);
  const file = pdf(fileName);
  return agent
    .post(`/api/requirements/${requirementId}/submissions`)
    .field('note', 'Meter readings for the last year')
    .attach('files', file.buffer, file.options);
}

describe('GET /api/requirements', () => {
  it('lists requirements in order with their status', async () => {
    await submitAs(fixture.users.member.email, fixture.requirements.lighting);
    const agent = await loginAs(fixture.users.member.email);

    const res = await agent.get('/api/requirements');
    const items = res.body as RequirementListItem[];

    expect(items.map((r) => [r.code, r.status])).toEqual([
      ['EN-1', 'NOT_STARTED'],
      ['EN-2', 'IN_REVIEW'],
      ['WA-1', 'NOT_STARTED'],
    ]);
  });

  it('filters by status, section and text', async () => {
    await submitAs(fixture.users.member.email, fixture.requirements.lighting);
    const agent = await loginAs(fixture.users.member.email);
    const codes = async (query: Record<string, string>) =>
      ((await agent.get('/api/requirements').query(query)).body as RequirementListItem[]).map(
        (r) => r.code,
      );

    expect(await codes({ status: 'IN_REVIEW' })).toEqual(['EN-2']);
    expect(await codes({ section: 'WA' })).toEqual(['WA-1']);
    expect(await codes({ q: 'baseline' })).toEqual(['EN-1']);
    expect(await codes({ q: 'wa-' })).toEqual(['WA-1']);
  });

  it('rejects an unknown status', async () => {
    const agent = await loginAs(fixture.users.member.email);
    await agent.get('/api/requirements').query({ status: 'DONE' }).expect(400);
  });
});

describe('GET /api/requirements/:id', () => {
  it('returns 404 for an unknown id', async () => {
    const agent = await loginAs(fixture.users.member.email);
    await agent.get('/api/requirements/nope').expect(404);
  });
});

describe('POST /api/requirements/:id/submissions', () => {
  it('stores the evidence and puts the requirement in review', async () => {
    const res = await submitAs(fixture.users.member.email, fixture.requirements.energy);
    const detail = res.body as RequirementDetail;

    expect(res.status).toBe(201);
    expect(detail.status).toBe('IN_REVIEW');
    expect(detail.submissions).toHaveLength(1);
    expect(detail.submissions[0]).toMatchObject({
      status: 'PENDING',
      note: 'Meter readings for the last year',
      author: { id: fixture.users.member.id },
      files: [{ name: 'report.pdf', mimeType: 'application/pdf' }],
    });

    const stored = await prisma.evidenceFile.findFirstOrThrow();
    expect(stored.storedName).not.toContain('report');
    expect(existsSync(storage.pathOf(stored.storedName))).toBe(true);
  });

  it('keeps non-ASCII file names', async () => {
    const res = await submitAs(
      fixture.users.member.email,
      fixture.requirements.energy,
      'звіт 2026.pdf',
    );
    expect((res.body as RequirementDetail).submissions[0]?.files[0]?.name).toBe('звіт 2026.pdf');
  });

  it('needs at least one file', async () => {
    const agent = await loginAs(fixture.users.member.email);
    const res = await agent
      .post(`/api/requirements/${fixture.requirements.energy}/submissions`)
      .field('note', 'No file here');

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('Attach at least one file');
  });

  it('rejects file types that are not on the list', async () => {
    const agent = await loginAs(fixture.users.member.email);
    const res = await agent
      .post(`/api/requirements/${fixture.requirements.energy}/submissions`)
      .field('note', 'An HTML page')
      .attach('files', Buffer.from('<script>alert(1)</script>'), {
        filename: 'page.html',
        contentType: 'text/html',
      });

    expect(res.status).toBe(400);
    expect(await prisma.submission.count()).toBe(0);
  });

  it('refuses new evidence while the requirement is in review, and cleans up the upload', async () => {
    await submitAs(fixture.users.member.email, fixture.requirements.energy);
    const before = filesOnDisk();

    const res = await submitAs(fixture.users.otherMember.email, fixture.requirements.energy);

    expect(res.status).toBe(409);
    expect(filesOnDisk()).toBe(before);
    expect(await prisma.submission.count()).toBe(1);
  });

  it('lets only one of two simultaneous submissions through', async () => {
    const results = await Promise.all([
      submitAs(fixture.users.member.email, fixture.requirements.energy),
      submitAs(fixture.users.otherMember.email, fixture.requirements.energy),
    ]);

    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(await prisma.submission.count()).toBe(1);
  });

  it('is not open to reviewers', async () => {
    const res = await submitAs(fixture.users.reviewer.email, fixture.requirements.energy);
    expect(res.status).toBe(403);
  });
});

describe('GET /api/files/:id', () => {
  it('downloads the file as an attachment with its original name', async () => {
    await submitAs(fixture.users.member.email, fixture.requirements.energy);
    const file = await prisma.evidenceFile.findFirstOrThrow();
    const agent = await loginAs(fixture.users.reviewer.email);

    const res = await agent.get(`/api/files/${file.id}`);

    expect(res.status).toBe(200);
    expect(res.headers['content-disposition']).toMatch(/^attachment; filename="?report\.pdf"?$/);
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(Buffer.from(res.body as Buffer).toString()).toBe('%PDF-1.4 test file');
  });

  it('returns 404 for an unknown file', async () => {
    const agent = await loginAs(fixture.users.reviewer.email);
    await agent.get('/api/files/nope').expect(404);
  });
});

describe('GET /api/progress', () => {
  it('counts requirements by status and approvals per section', async () => {
    await submitAs(fixture.users.member.email, fixture.requirements.energy);
    const agent = await loginAs(fixture.users.member.email);

    const res = await agent.get('/api/progress');

    expect(res.body.total).toBe(3);
    expect(res.body.byStatus).toEqual({
      NOT_STARTED: 2,
      IN_REVIEW: 1,
      CHANGES_REQUESTED: 0,
      APPROVED: 0,
    });
    expect(res.body.sections).toHaveLength(2);
  });
});
