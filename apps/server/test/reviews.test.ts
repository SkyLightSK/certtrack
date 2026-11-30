import type { ActivityEvent, RequirementDetail, ReviewQueueItem } from '@certtrack/shared';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { loginAs, pdf, prisma, resetDatabase, type Fixture } from './helpers.js';

let fixture: Fixture;

beforeEach(async () => {
  fixture = await resetDatabase();
});

afterAll(async () => {
  await prisma.$disconnect();
});

async function submit(email: string, requirementId: string): Promise<string> {
  const agent = await loginAs(email);
  const file = pdf();
  const res = await agent
    .post(`/api/requirements/${requirementId}/submissions`)
    .field('note', 'Evidence')
    .attach('files', file.buffer, file.options);
  const detail = res.body as RequirementDetail;
  return detail.submissions[0]!.id;
}

describe('GET /api/reviews/queue', () => {
  it('lists pending submissions, oldest first', async () => {
    await submit(fixture.users.member.email, fixture.requirements.lighting);
    await submit(fixture.users.member.email, fixture.requirements.waste);
    const reviewer = await loginAs(fixture.users.reviewer.email);

    const res = await reviewer.get('/api/reviews/queue');
    const queue = res.body as ReviewQueueItem[];

    expect(queue.map((q) => q.requirement.code)).toEqual(['EN-2', 'WA-1']);
    expect(queue[0]).toMatchObject({ fileCount: 1, author: { id: fixture.users.member.id } });
  });

  it('is only for reviewers and admins', async () => {
    const member = await loginAs(fixture.users.member.email);
    await member.get('/api/reviews/queue').expect(403);
  });
});

describe('POST /api/submissions/:id/review', () => {
  it('approves a submission and records it in the activity feed', async () => {
    const submissionId = await submit(fixture.users.member.email, fixture.requirements.energy);
    const reviewer = await loginAs(fixture.users.reviewer.email);

    const res = await reviewer
      .post(`/api/submissions/${submissionId}/review`)
      .send({ decision: 'APPROVE' });

    const detail = res.body as RequirementDetail;
    expect(res.status).toBe(200);
    expect(detail.status).toBe('APPROVED');
    expect(detail.submissions[0]?.review).toMatchObject({
      reviewer: { id: fixture.users.reviewer.id },
      comment: null,
    });

    const activity = (await reviewer.get('/api/activity')).body.items as ActivityEvent[];
    expect(activity.map((a) => a.type)).toEqual(['APPROVED', 'SUBMITTED']);
  });

  it('needs a comment to request changes', async () => {
    const submissionId = await submit(fixture.users.member.email, fixture.requirements.energy);
    const reviewer = await loginAs(fixture.users.reviewer.email);

    const res = await reviewer
      .post(`/api/submissions/${submissionId}/review`)
      .send({ decision: 'REQUEST_CHANGES', comment: '  ' });
    const missing = await reviewer
      .post(`/api/submissions/${submissionId}/review`)
      .send({ decision: 'REQUEST_CHANGES' });

    expect(res.status).toBe(400);
    expect(res.body.details[0]).toMatchObject({ field: 'comment' });
    expect(missing.body.details[0]).toEqual({
      field: 'comment',
      message: 'Explain what needs to change',
    });
  });

  it('lets the member submit again after changes were requested', async () => {
    const first = await submit(fixture.users.member.email, fixture.requirements.energy);
    const reviewer = await loginAs(fixture.users.reviewer.email);
    await reviewer
      .post(`/api/submissions/${first}/review`)
      .send({ decision: 'REQUEST_CHANGES', comment: 'Two months are missing' })
      .expect(200);

    await submit(fixture.users.member.email, fixture.requirements.energy);

    const detail = (await reviewer.get(`/api/requirements/${fixture.requirements.energy}`))
      .body as RequirementDetail;
    expect(detail.status).toBe('IN_REVIEW');
    expect(detail.submissions.map((s) => s.status)).toEqual(['PENDING', 'CHANGES_REQUESTED']);
  });

  it("doesn't let anyone review their own submission", async () => {
    const submissionId = await submit(fixture.users.admin.email, fixture.requirements.energy);
    const admin = await loginAs(fixture.users.admin.email);

    const res = await admin
      .post(`/api/submissions/${submissionId}/review`)
      .send({ decision: 'APPROVE' });

    expect(res.status).toBe(403);
  });

  it('does not review the same submission twice', async () => {
    const submissionId = await submit(fixture.users.member.email, fixture.requirements.energy);
    const reviewer = await loginAs(fixture.users.reviewer.email);
    const admin = await loginAs(fixture.users.admin.email);

    const results = await Promise.all([
      reviewer.post(`/api/submissions/${submissionId}/review`).send({ decision: 'APPROVE' }),
      admin
        .post(`/api/submissions/${submissionId}/review`)
        .send({ decision: 'REQUEST_CHANGES', comment: 'No' }),
    ]);

    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(await prisma.activityEvent.count({ where: { type: { not: 'SUBMITTED' } } })).toBe(1);
  });
});

describe('GET /api/activity', () => {
  it('pages through events with a cursor', async () => {
    await submit(fixture.users.member.email, fixture.requirements.energy);
    await submit(fixture.users.member.email, fixture.requirements.lighting);
    await submit(fixture.users.member.email, fixture.requirements.waste);
    const agent = await loginAs(fixture.users.member.email);

    const first = (await agent.get('/api/activity').query({ limit: 2 })).body;
    const second = (await agent.get('/api/activity').query({ limit: 2, cursor: first.nextCursor }))
      .body;

    const codes = [...first.items, ...second.items].map((e: ActivityEvent) => e.requirement.code);
    expect(codes).toEqual(['WA-1', 'EN-2', 'EN-1']);
    expect(second.nextCursor).toBeNull();
  });
});
