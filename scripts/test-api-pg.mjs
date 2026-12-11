import { spawnSync } from 'node:child_process';

const env = {
  ...process.env,
  POSTGRES_TEST_URL:
    process.env.POSTGRES_TEST_URL || 'postgres://sahayakpay:sahayakpay@localhost:5432/sahayakpay',
};

const result = spawnSync('npm', ['run', 'test:api'], {
  stdio: 'inherit',
  shell: process.platform === 'win32',
  env,
});

process.exit(result.status ?? 1);
