import { spawnSync } from 'node:child_process';

const args = process.argv.slice(2);
const playwrightArgs: string[] = [];
const testFiles: string[] = [];

// The former Nx executor accepted comma-separated file filters as an array.
for (let index = 0; index < args.length; index += 1) {
  const argument = args[index];
  const filter = /^(?:--testFiles|--t|-t)(?:=(.*))?$/.exec(argument);
  if (!filter) {
    playwrightArgs.push(argument);
    continue;
  }

  const value = filter[1] ?? args[++index];
  if (!value || value.startsWith('-')) {
    throw new Error('Fehlender Wert für --testFiles');
  }
  testFiles.push(...value.split(','));
}

const result = spawnSync('pnpm', ['exec', 'playwright', 'test', ...playwrightArgs, ...testFiles], {
  stdio: 'inherit',
});

if (result.error) {
  throw result.error;
}

process.exitCode = result.status ?? 1;
