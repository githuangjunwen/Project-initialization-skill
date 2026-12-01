#!/usr/bin/env node

import { fileURLToPath } from 'node:url';
import { run as legacy } from '../src/cli.mjs';
import { run as bundled } from '../project-map/scripts/src/cli.mjs';

if (process.argv.length === 3 && process.argv[2] === 'bundled-entry') {
  console.log(fileURLToPath(new URL('../project-map/SKILL.md', import.meta.url)));
  process.exit(0);
}
const run = ['init', 'check-init'].includes(process.argv[2]) ? bundled : legacy;

process.exitCode = await run(process.argv.slice(2), {
  cwd: process.cwd(),
  stdout: value => process.stdout.write(value),
  stderr: value => process.stderr.write(value)
});
