import { defineConfig } from 'vitest/config';
export default defineConfig({ test: { include: ['packages/**/*.test.ts', 'apps/server/**/*.test.ts', 'apps/client/src/**/*.test.ts', 'apps/client/src/**/*.test.tsx'] } });
