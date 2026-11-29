import { defineConfig } from 'vitest/config';
import path from 'node:path';

// Unit tests run in a plain Node environment. The PWA/Vite plugins are
// intentionally omitted here so tests stay fast and hermetic.
export default defineConfig({
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src'),
      '@config': path.resolve(__dirname, 'config'),
    },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
    reporters: ['default'],
  },
});