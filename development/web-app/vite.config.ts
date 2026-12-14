/// <reference types="vitest/config" />
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  // All .env keys are visible here, but only the ones explicitly passed below reach the browser bundle.
  const env = loadEnv(mode, process.cwd(), '');
  const api = { '/api': { target: `http://localhost:${env.PORT || 8787}` } };
  return {
    plugins: [react()],
    define: {
      __OCR_ACCESS_TOKEN__: JSON.stringify(env.OCR_ACCESS_TOKEN ?? ''),
    },
    server: { proxy: api },
    preview: { proxy: api },
    test: {
      environment: 'node',
      include: ['src/**/*.test.ts', 'server/**/*.test.ts'],
    },
  };
});
