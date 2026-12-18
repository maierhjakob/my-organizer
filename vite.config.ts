import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  // GitHub Pages serves the app under /<repo>/ (set by the deploy workflow).
  base: process.env.BASE_PATH ?? '/',
  plugins: [react()],
  optimizeDeps: {
    // jeep-sqlite ships Stencil web components that should not be pre-bundled
    exclude: ['jeep-sqlite'],
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
