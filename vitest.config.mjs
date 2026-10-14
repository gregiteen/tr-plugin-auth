import { defineConfig } from 'vitest/config';
export default defineConfig({ test: { environment: 'node', setupFiles: ['./test/setup.mjs'], include: ['test/**/*.spec.mjs', 'src/**/*.spec.mjs'], fileParallelism: false, testTimeout: 20000, env: { TR_SECRETS_NO_KEYCHAIN: '1', TR_ENV_FILE: '/nonexistent/total-recall-test/tr.env' } } });
