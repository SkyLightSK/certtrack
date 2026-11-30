import 'dotenv/config';
import { createApp } from './app.js';
import { loadConfig } from './config.js';
import { createPrismaClient } from './db.js';
import { FileStorage } from './files/storage.js';

const config = loadConfig();
const prisma = createPrismaClient(config.DATABASE_URL);
const app = createApp({ prisma, config, storage: new FileStorage(config.UPLOAD_DIR) });

const server = app.listen(config.PORT, () => {
  console.log(`certtrack listening on http://localhost:${config.PORT}`);
});

function shutdown() {
  server.close(() => {
    void prisma.$disconnect().finally(() => process.exit(0));
  });
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
