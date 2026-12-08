import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    host: '0.0.0.0',
    port: 3000,
    allowedHosts: true,
  },
  test: {
    environment: 'jsdom',
    setupFiles: './src/test/setup.ts',
    css: false,
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html'],
      include: [
        'src/components/**/*.{ts,tsx}',
        'src/features/assessments/**/*.{ts,tsx}',
        'src/features/auth/**/*.{ts,tsx}',
        'src/features/candidate/**/*.{ts,tsx}',
        'src/features/landing/**/*.{ts,tsx}',
        'src/hooks/**/*.ts',
        'src/layouts/**/*.tsx',
        'src/services/**/*.ts',
      ],
      exclude: [
        'src/features/assessments/__tests__/**',
        'src/features/auth/__tests__/**',
        'src/features/candidate/__tests__/**',
        'src/features/landing/__tests__/**',
        'src/features/landing/components/SkillNetworkScene.tsx',
        '**/*.d.ts',
      ],
    },
  },
});
