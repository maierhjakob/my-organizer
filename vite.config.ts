import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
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
