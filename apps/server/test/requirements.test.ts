import { existsSync } from 'node:fs';
import path from 'node:path';
import type { RequirementDetail, RequirementListItem } from '@certtrack/shared';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import {
  config,
  loginAs,
  pdf,
  prisma,
  resetDatabase,
  upload,
  type Fixture,
  type TestFile,
} from './helpers.js';

let fixture: Fixture;

beforeEach(async () => {
  fixture = await resetDatabase();
});

afterAll(async () => {
  await prisma.$disconnect();
});

async function submitAs(email: string, requirementId: string, file: TestFile = pdf()) {
  const agent = await loginAs(email);
  const files = await upload(agent, [file]);
  return agent
    .post(`/api/requirements/${requirementId}/submissions`)
    .send({ note: 'Meter readings for the last year', files });
}

const NEVER_UPLOADED = '00000000-0000-4000-8000-000000000000.pdf';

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

describe('POST /api/uploads', () => {
  const ask = async (files: { name: string; type: string; size: number }[]) => {
    const agent = await loginAs(fixture.users.member.email);
    return agent.post('/api/uploads').send({ files });
  };

  it('returns an upload URL and a random key per file', async () => {
    const res = await ask([{ name: 'report.pdf', type: 'application/pdf', size: 100 }]);

    expect(res.status).toBe(200);
    const [target] = res.body as { key: string; url: string }[];
    expect(target?.key).toMatch(/^[0-9a-f-]{36}\.pdf$/);
    expect(target?.url).toBe(`/api/uploads/${target?.key}`);
  });

  it('rejects types that are not on the list, big files and too many files', async () => {
    expect((await ask([{ name: 'page.html', type: 'text/html', size: 10 }])).status).toBe(400);
    const huge = { name: 'huge.pdf', type: 'application/pdf', size: 11 * 1024 * 1024 };
    expect((await ask([huge])).status).toBe(400);
    const six = Array.from({ length: 6 }, (_, i) => ({
      name: `${i}.pdf`,
      type: 'application/pdf',
      size: 10,
    }));
    expect((await ask(six)).status).toBe(400);
  });

  it('is not open to reviewers', async () => {
    const agent = await loginAs(fixture.users.reviewer.email);
    const res = await agent
      .post('/api/uploads')
      .send({ files: [{ name: 'a.pdf', type: 'application/pdf', size: 1 }] });
    expect(res.status).toBe(403);
  });
});

describe('PUT /api/uploads/:key', () => {
  async function uploadUrl() {
    const agent = await loginAs(fixture.users.member.email);
    const res = await agent
      .post('/api/uploads')
      .send({ files: [{ name: 'report.pdf', type: 'application/pdf', size: 18 }] });
    return { agent, url: (res.body as { url: string }[])[0]!.url };
  }

  it('stores the file under its key', async () => {
    const { agent, url } = await uploadUrl();

    await agent.put(url).set('Content-Type', 'application/pdf').send(pdf().content).expect(204);

    expect(existsSync(path.join(config.UPLOAD_DIR, path.basename(url)))).toBe(true);
  });

  it("refuses content that doesn't match the key's type", async () => {
    const { agent, url } = await uploadUrl();
    const res = await agent.put(url).set('Content-Type', 'text/html').send('<script></script>');
    expect(res.status).toBe(400);
  });

  it("doesn't overwrite an upload", async () => {
    const { agent, url } = await uploadUrl();
    await agent.put(url).set('Content-Type', 'application/pdf').send(pdf().content).expect(204);

    const res = await agent.put(url).set('Content-Type', 'application/pdf').send('replaced');
    expect(res.status).toBe(409);
  });

  it('refuses files over 10 MB', async () => {
    const { agent, url } = await uploadUrl();
    const res = await agent
      .put(url)
      .set('Content-Type', 'application/pdf')
      .send(Buffer.alloc(10 * 1024 * 1024 + 1));
    expect(res.status).toBe(413);
    expect(res.body.error).toBe('Each file must be 10 MB or smaller');
  });

  it('only accepts keys in the shape the server hands out', async () => {
    const agent = await loginAs(fixture.users.member.email);
    const res = await agent
      .put('/api/uploads/..%2F..%2Fpackage.json')
      .set('Content-Type', 'application/json')
      .send('{}');
    expect(res.status).toBe(400);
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
      files: [{ name: 'report.pdf', mimeType: 'application/pdf', size: 18 }],
    });

    const stored = await prisma.evidenceFile.findFirstOrThrow();
    expect(stored.storedName).not.toContain('report');
  });

  it('keeps non-ASCII file names', async () => {
    const res = await submitAs(
      fixture.users.member.email,
      fixture.requirements.energy,
      pdf('звіт 2026.pdf'),
    );
    expect((res.body as RequirementDetail).submissions[0]?.files[0]?.name).toBe('звіт 2026.pdf');
  });

  it('needs at least one file', async () => {
    const agent = await loginAs(fixture.users.member.email);
    const res = await agent
      .post(`/api/requirements/${fixture.requirements.energy}/submissions`)
      .send({ note: 'No file here', files: [] });

    expect(res.status).toBe(400);
    expect(res.body.details[0].message).toBe('Attach at least one file');
  });

  it('refuses a file that was never uploaded', async () => {
    const agent = await loginAs(fixture.users.member.email);
    const res = await agent
      .post(`/api/requirements/${fixture.requirements.energy}/submissions`)
      .send({ note: 'Skipped the upload', files: [{ key: NEVER_UPLOADED, name: 'report.pdf' }] });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe("report.pdf hasn't been uploaded");
    expect(await prisma.submission.count()).toBe(0);
  });

  it("doesn't let one upload belong to two submissions", async () => {
    const agent = await loginAs(fixture.users.member.email);
    const files = await upload(agent, [pdf()]);
    const send = (requirementId: string) =>
      agent.post(`/api/requirements/${requirementId}/submissions`).send({ note: 'Bills', files });

    expect((await send(fixture.requirements.energy)).status).toBe(201);
    expect((await send(fixture.requirements.waste)).status).toBe(409);
  });

  it('refuses new evidence while the requirement is in review', async () => {
    await submitAs(fixture.users.member.email, fixture.requirements.energy);

    const res = await submitAs(fixture.users.otherMember.email, fixture.requirements.energy);

    expect(res.status).toBe(409);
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
    const agent = await loginAs(fixture.users.reviewer.email);
    const res = await agent
      .post(`/api/requirements/${fixture.requirements.energy}/submissions`)
      .send({ note: 'Evidence', files: [{ key: NEVER_UPLOADED, name: 'a.pdf' }] });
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
    expect(res.headers['content-type']).toBe('application/pdf');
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
