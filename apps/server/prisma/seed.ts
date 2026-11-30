import 'dotenv/config';
import { createPrismaClient } from '../src/db.js';
import { DEMO_PASSWORD, seedDemoData } from '../src/demo/seed.js';
import { createStorage } from '../src/files/storage.js';

async function main() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) throw new Error('DATABASE_URL is not set');

  const prisma = createPrismaClient(databaseUrl);
  const storage = createStorage({
    FILE_STORAGE: process.env.FILE_STORAGE === 'blob' ? 'blob' : 'disk',
    UPLOAD_DIR: process.env.UPLOAD_DIR ?? './uploads',
  });

  try {
    if (process.argv.includes('--if-empty') && (await prisma.user.count()) > 0) {
      console.log('Database already has data, skipping seed');
      return;
    }

    const seeded = await seedDemoData(prisma, storage);
    console.log(`Seeded ${seeded.users} users and ${seeded.requirements} requirements`);
    console.log(`Demo password for every user: ${DEMO_PASSWORD}`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
