import { defineConfig } from 'tsup';

export default defineConfig({
  entry: { index: 'src/index.ts', seed: 'prisma/seed.ts' },
  format: 'esm',
  platform: 'node',
  target: 'node22',
  outDir: 'dist',
  // .mjs, so Node treats the bundle as ESM even without our package.json next to it,
  // which is how Vercel deploys it.
  outExtension: () => ({ js: '.mjs' }),
  clean: true,
  sourcemap: true,
  // npm packages stay external; the shared workspace package is TypeScript
  // source, so it gets bundled in.
  noExternal: ['@certtrack/shared'],
});
