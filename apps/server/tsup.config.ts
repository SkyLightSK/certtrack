import { defineConfig } from 'tsup';

export default defineConfig({
  entry: { index: 'src/index.ts', seed: 'prisma/seed.ts' },
  format: 'esm',
  platform: 'node',
  target: 'node22',
  outDir: 'dist',
  clean: true,
  sourcemap: true,
  // npm packages stay external; the shared workspace package is TypeScript
  // source, so it gets bundled in.
  noExternal: ['@certtrack/shared'],
});
