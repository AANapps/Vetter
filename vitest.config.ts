// Unit tests (npm test). Kept apart from vite.config.ts, whose plugins need a server, and from tests/rules.test.mjs,
// which runs against the Firebase emulators (npm run test:rules).
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: { include: ['src/**/*.test.ts', 'server/**/*.test.ts'], environment: 'node' },
});
