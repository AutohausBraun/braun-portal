import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    globalSetup: ['tests/helpers/global-setup.ts'],
    // Tests der Anwendungsfälle teilen sich eine Datenbank und laufen deshalb nacheinander.
    fileParallelism: false,
  },
});
