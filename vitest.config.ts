import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'jsdom',
    exclude: ['dist/**', 'src/**/__tests__/**'],
    include: ['src/**/*.test.*', 'test/**/*.test.*', 'tests/**/*.test.*']
  }
});
