// Run from the development checkout. Only the staged Skill is mounted in the container.
import { spawnSync } from 'node:child_process';
import { cp, mkdtemp, readFile, realpath, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = fileURLToPath(new URL('../../', import.meta.url));
const temp = await realpath(await mkdtemp(join(tmpdir(), 'project-map-isolation-')));
try {
  const skill = join(temp, 'project-map');
  const prototype = process.argv.includes('--prototype');
  const source = prototype ? 'development/standalone-prototype' : 'project-map';
  await cp(join(repo, source), skill, { recursive: true });
  const driver = await readFile(new URL(prototype ? 'roundtrip.mjs' : 'replica-init.mjs', import.meta.url));
  const result = spawnSync('docker', ['run', '--rm', '-i', '--network=none', '--read-only',
    '--cap-drop=ALL', '--security-opt=no-new-privileges', '--user=node',
    '--mount', 'type=bind,source=' + skill + ',target=/skills/project-map,readonly',
    '--tmpfs', '/work:rw,nosuid,nodev,mode=1777', '--workdir=/work', '--env', 'HOME=/work', '--env', 'PATH=',
    '--entrypoint=/usr/local/bin/node', 'node:22-alpine', '--input-type=module', '-', ...(prototype ? [repo] : ['/skills/project-map', '/work'])],
  { input: driver, stdio: ['pipe', 'inherit', 'inherit'] });
  if (result.error) throw result.error;
  process.exitCode = result.status ?? 1;
} finally {
  await rm(temp, { recursive: true, force: true });
}
