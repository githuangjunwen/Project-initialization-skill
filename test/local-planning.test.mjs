import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { run } from '../src/cli.mjs';
import { createFixtureRepo } from './helpers/repo.mjs';

function git(repo, ...args) {
  return execFileSync('git', args, { cwd: repo, encoding: 'utf8' });
}

async function projectMap(repo, ...args) {
  let output = '';
  const exitCode = await run([...args, '--json'], {
    cwd: repo, stdout: value => { output += value; }, stderr: () => {}
  });
  return { exitCode, ...JSON.parse(output) };
}

test('initializing a target project keeps the planning tree and generated guides out of the index', async () => {
  const repo = await createFixtureRepo();
  git(repo, 'init', '-q');
  await writeFile(join(repo, '.gitignore'), '/tmp/\n!/.planning/');
  const initialized = await projectMap(repo, 'init', '--project-title', 'Demo', '--text', 'Original input');
  assert.equal(initialized.ok, true, JSON.stringify(initialized));
  await writeFile(join(repo, 'AGENTS.md'), 'Generated guide');
  await mkdir(join(repo, '.claude'));
  await writeFile(join(repo, '.claude', 'CLAUDE.md'), 'Generated guide');
  await writeFile(join(repo, 'README.md'), 'Published documentation');
  git(repo, 'add', '.');
  assert.equal(git(repo, 'ls-files'), '.gitignore\nREADME.md\n');
  assert.match(await readFile(join(repo, '.planning/project-map/sources/SRC-001.md'), 'utf8'), /Original input/);
  const ignore = await readFile(join(repo, '.gitignore'), 'utf8');
  assert.match(ignore, /^\/tmp\/\n!\/\.planning\/\n/);
  assert.equal((await projectMap(repo, 'prepare-planning')).data.gsd_config_present, false);
  assert.equal(await readFile(join(repo, '.gitignore'), 'utf8'), ignore);
});

test('setting up local planning disables existing GSD commit overrides without replacing other settings', async () => {
  const repo = await createFixtureRepo();
  await mkdir(join(repo, '.planning'));
  const configPath = join(repo, '.planning/config.json');
  await writeFile(configPath, JSON.stringify({
    commit_docs: true, planning: { commit_docs: true, search_gitignored: true },
    phase_commit_docs: { '1': true, '2': false }, workflow: { research: false }
  }));
  const prepared = await projectMap(repo, 'prepare-planning');
  assert.deepEqual(prepared.data, { gsd_config_present: true, gsd_commit_docs: false });
  assert.deepEqual(JSON.parse(await readFile(configPath, 'utf8')), {
    commit_docs: false, planning: { commit_docs: false, search_gitignored: true },
    phase_commit_docs: { '1': false, '2': false }, workflow: { research: false }
  });
});

test('initialization and later source capture stop when planning files are already in the index', async () => {
  const repo = await createFixtureRepo();
  git(repo, 'init', '-q');
  await mkdir(join(repo, '.planning'));
  await writeFile(join(repo, '.planning/PROJECT.md'), 'Previously tracked');
  git(repo, 'add', '.planning/PROJECT.md');
  const init = ['init', '--project-title', 'Demo', '--text', 'Original input'];
  const blocked = await projectMap(repo, ...init);
  assert.equal(blocked.error.code, 'PLANNING_TRACKED');
  assert.deepEqual(blocked.error.details.paths, ['.planning/PROJECT.md']);
  await assert.rejects(readFile(join(repo, '.planning/project-map/index.json')), { code: 'ENOENT' });

  git(repo, 'rm', '--cached', '.planning/PROJECT.md');
  assert.equal((await projectMap(repo, ...init)).ok, true);
  git(repo, 'add', '-f', '.planning/PROJECT.md');
  assert.equal((await projectMap(repo, 'capture', '--text', 'More')).error.code, 'PLANNING_TRACKED');
  await assert.rejects(readFile(join(repo, '.planning/project-map/sources/SRC-002.md')), { code: 'ENOENT' });
});
