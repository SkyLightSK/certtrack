import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import { hashPassword } from '../src/auth/passwords.js';
import { createPrismaClient } from '../src/db.js';
import { FileStorage } from '../src/files/storage.js';
import type { Role } from '../src/generated/prisma/client.js';

// A made-up standard. The requirements are modelled on what office
// sustainability certifications typically ask for.
// prettier-ignore
const STANDARD = [
  { code: 'EN', title: 'Energy', requirements: [
    ['EN-1', 'Energy baseline', 'Record the office electricity and heating use for the last 12 months.', 'Utility bills or meter readings for 12 consecutive months, as a spreadsheet or PDFs.'],
    ['EN-2', 'Renewable electricity', 'At least 50% of the electricity comes from renewable sources.', 'The supply contract or a certificate from the supplier showing the renewable share.'],
    ['EN-3', 'Efficient lighting', 'All office lighting is LED or switched by occupancy sensors.', "Photos of the fittings, or the facility manager's lighting inventory."],
    ['EN-4', 'Out-of-hours shutdown', 'Equipment is switched off outside working hours.', 'The written policy and how staff were told about it.'],
  ]},
  { code: 'WA', title: 'Waste', requirements: [
    ['WA-1', 'Waste audit', 'A one-week audit of the waste by stream: paper, plastic, organic, residual.', 'The audit sheet with weights per stream.'],
    ['WA-2', 'Recycling stations', 'Separate bins for at least four streams on every floor.', 'Photos of the station on each floor.'],
    ['WA-3', 'No single-use cups', 'The office does not provide single-use cups or bottled water.', 'Purchase records or a statement from the office manager, plus photos of the kitchen.'],
    ['WA-4', 'Electronic waste', 'Old electronics go to a certified recycler.', "The recycler's certificate and the last collection receipt."],
  ]},
  { code: 'WT', title: 'Water', requirements: [
    ['WT-1', 'Water use tracking', 'Water use is recorded every month.', 'Meter readings or bills for the last 12 months.'],
    ['WT-2', 'Low-flow fittings', 'Taps and toilets use low-flow fittings.', 'Product specifications or photos of the fittings.'],
    ['WT-3', 'Leak checks', 'The plumbing is checked for leaks at least once a year.', 'The maintenance report from the last check.'],
  ]},
  { code: 'PR', title: 'Procurement', requirements: [
    ['PR-1', 'Procurement policy', 'A written purchasing policy that includes environmental criteria.', 'The policy document.'],
    ['PR-2', 'Recycled paper', 'Office paper is at least 70% recycled or FSC certified.', "Invoices showing the product, or the product's certificate."],
    ['PR-3', 'Supplier code of conduct', 'Key suppliers have signed a code of conduct that covers environmental standards.', 'The code and the list of suppliers who signed it.'],
    ['PR-4', 'Eco-labelled cleaning', 'Cleaning products carry a recognised eco-label.', "The cleaning contractor's product list with the labels."],
  ]},
] as const;

const DEMO_PASSWORD = 'certtrack-demo';

const USERS: { key: string; name: string; email: string; role: Role }[] = [
  { key: 'anna', name: 'Anna Koval', email: 'admin@certtrack.dev', role: 'ADMIN' },
  { key: 'maks', name: 'Maks Petrenko', email: 'reviewer@certtrack.dev', role: 'REVIEWER' },
  { key: 'olena', name: 'Olena Shevchuk', email: 'member@certtrack.dev', role: 'MEMBER' },
  { key: 'dmytro', name: 'Dmytro Bondar', email: 'dmytro@certtrack.dev', role: 'MEMBER' },
];

// A 1x1 PNG, enough for the seeded "photos" to be real files.
const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);

const daysAgo = (days: number) => new Date(Date.now() - days * 24 * 60 * 60 * 1000);

async function main() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) throw new Error('DATABASE_URL is not set');

  const prisma = createPrismaClient(databaseUrl);
  const storage = new FileStorage(process.env.UPLOAD_DIR ?? './uploads');

  try {
    if (process.argv.includes('--if-empty') && (await prisma.user.count()) > 0) {
      console.log('Database already has data, skipping seed');
      return;
    }

    await prisma.activityEvent.deleteMany();
    await prisma.submission.deleteMany();
    await prisma.requirement.deleteMany();
    await prisma.section.deleteMany();
    await prisma.user.deleteMany();

    const passwordHash = await hashPassword(DEMO_PASSWORD);
    const users: Record<string, string> = {};
    for (const { key, ...user } of USERS) {
      users[key] = (await prisma.user.create({ data: { ...user, passwordHash } })).id;
    }

    const requirements: Record<string, string> = {};
    for (const [sectionIndex, section] of STANDARD.entries()) {
      const created = await prisma.section.create({
        data: { code: section.code, title: section.title, position: sectionIndex },
      });
      for (const [index, [code, title, description, guidance]] of section.requirements.entries()) {
        const requirement = await prisma.requirement.create({
          data: { sectionId: created.id, code, title, description, guidance, position: index },
        });
        requirements[code] = requirement.id;
      }
    }

    async function evidence(name: string, mimeType: string, content: Buffer | string) {
      const storedName = randomUUID();
      await writeFile(storage.pathOf(storedName), content);
      return { originalName: name, storedName, mimeType, size: Buffer.byteLength(content) };
    }

    async function submit(opts: {
      requirement: string;
      author: string;
      note: string;
      at: Date;
      files: Awaited<ReturnType<typeof evidence>>[];
      review?: { by: string; approve: boolean; comment?: string; at: Date };
    }) {
      const status = !opts.review
        ? 'PENDING'
        : opts.review.approve
          ? 'APPROVED'
          : 'CHANGES_REQUESTED';
      const submission = await prisma.submission.create({
        data: {
          requirementId: requirements[opts.requirement]!,
          authorId: users[opts.author]!,
          note: opts.note,
          createdAt: opts.at,
          status,
          reviewerId: opts.review ? users[opts.review.by] : null,
          reviewComment: opts.review?.comment ?? null,
          reviewedAt: opts.review?.at ?? null,
          files: { create: opts.files },
        },
      });
      await prisma.activityEvent.create({
        data: {
          type: 'SUBMITTED',
          actorId: users[opts.author]!,
          requirementId: requirements[opts.requirement]!,
          submissionId: submission.id,
          createdAt: opts.at,
        },
      });
      if (opts.review) {
        await prisma.activityEvent.create({
          data: {
            type: opts.review.approve ? 'APPROVED' : 'CHANGES_REQUESTED',
            actorId: users[opts.review.by]!,
            requirementId: requirements[opts.requirement]!,
            submissionId: submission.id,
            createdAt: opts.review.at,
          },
        });
      }
    }

    const readings = 'month,electricity_kwh,heating_kwh\n2025-12,4210,6120\n2026-01,4390,6870\n';

    await submit({
      requirement: 'EN-1',
      author: 'olena',
      note: 'Meter readings for Dec 2025 to Nov 2026 from the building management portal.',
      at: daysAgo(12),
      files: [await evidence('energy-readings-2026.csv', 'text/csv', readings)],
      review: { by: 'maks', approve: true, at: daysAgo(11) },
    });
    await submit({
      requirement: 'EN-2',
      author: 'olena',
      note: 'The new supply contract, 100% wind. Starts from the October bill.',
      at: daysAgo(6),
      files: [await evidence('supply-contract-renewable.png', 'image/png', TINY_PNG)],
      review: {
        by: 'anna',
        approve: true,
        comment: 'Thanks, the certificate covers it.',
        at: daysAgo(5),
      },
    });
    await submit({
      requirement: 'WA-2',
      author: 'dmytro',
      note: 'Photos of the new recycling station.',
      at: daysAgo(9),
      files: [await evidence('recycling-2nd-floor.png', 'image/png', TINY_PNG)],
      review: {
        by: 'maks',
        approve: false,
        comment: 'This only shows the 2nd floor. Please add the stations on the other floors.',
        at: daysAgo(8),
      },
    });
    await submit({
      requirement: 'WA-2',
      author: 'dmytro',
      note: 'Added the 1st and 3rd floor stations.',
      at: daysAgo(3),
      files: [
        await evidence('recycling-1st-floor.png', 'image/png', TINY_PNG),
        await evidence('recycling-2nd-floor.png', 'image/png', TINY_PNG),
        await evidence('recycling-3rd-floor.png', 'image/png', TINY_PNG),
      ],
    });
    await submit({
      requirement: 'WT-1',
      author: 'dmytro',
      note: 'Water bills from the landlord.',
      at: daysAgo(4),
      files: [await evidence('water-bills.csv', 'text/csv', 'month,m3\n2026-01,31\n2026-02,29\n')],
      review: {
        by: 'maks',
        approve: false,
        comment: 'Two months are missing (March and April).',
        at: daysAgo(1),
      },
    });
    await submit({
      requirement: 'PR-1',
      author: 'olena',
      note: 'Signed version of the purchasing policy, approved by the board in November.',
      at: daysAgo(2),
      files: [await evidence('purchasing-policy.png', 'image/png', TINY_PNG)],
    });

    console.log(
      `Seeded ${USERS.length} users and ${Object.keys(requirements).length} requirements`,
    );
    console.log(`Demo password for every user: ${DEMO_PASSWORD}`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
