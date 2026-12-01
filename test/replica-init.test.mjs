import test from 'node:test';
import assert from 'node:assert/strict';
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

test('只复制复刻 Skill 后验证 GSD 初始化、规划与顺序执行恢复', async t => {
  const temp = await mkdtemp(join(tmpdir(), 'replica-'));
  t.after(() => rm(temp, { recursive: true, force: true }));
  const skill = join(temp, '安装目录 有空格', 'project-map');
  await cp(new URL('../project-map/', import.meta.url), skill, { recursive: true });
  const driver = fileURLToPath(new URL('isolation/replica-init.mjs', import.meta.url));
  const result = spawnSync(process.execPath, [driver, skill, temp], {
    cwd: temp, encoding: 'utf8', env: { PATH: process.env.PATH, PROJECT_MAP_TEST_GIT: '1' }
  });
  assert.equal(result.status, 0, result.stdout + result.stderr);
});

test('设备 CLI 在新目录建立约定，保留手写说明，已有源码项目沿用原接入方式', async t => {
  const temp = await mkdtemp(join(tmpdir(), 'device-init-'));
  t.after(() => rm(temp, { recursive: true, force: true }));
  const cli = fileURLToPath(new URL('../bin/project-map.mjs', import.meta.url));
  const run = (cwd, ...args) => spawnSync(process.execPath, [cli, ...args], {
    cwd, encoding: 'utf8', env: { ...process.env, GSD_RUNTIME: 'claude' }
  });
  const installed = run(temp, 'bundled-entry');
  assert.equal(installed.status, 0);
  assert.match(await readFile(installed.stdout.trim(), 'utf8'), /check-init/);
  await writeFile(join(temp, 'README.md'), '# 手写说明\n');
  await writeFile(join(temp, 'AGENTS.md'), '沿用团队约定。\n');
  const args = ['init', '--project-title', '样例', '--text', '内部讨论'];
  assert.equal(run(temp, ...args).status, 0);
  assert.equal(await readFile(join(temp, 'README.md'), 'utf8'), '# 手写说明\n');
  assert.match(await readFile(join(temp, 'AGENTS.md'), 'utf8'), /^沿用团队约定。[\s\S]*output/);
  assert.match(await readFile(join(temp, '.claude/CLAUDE.md'), 'utf8'), /@\.\.\/AGENTS\.md/);
  assert.equal(JSON.parse(await readFile(join(temp, '.planning/project-map/index.json'))).workflow, 'project-map-bundled');
  await writeFile(join(temp, '.gitignore'), '/own-output/\n');
  assert.notEqual(run(temp, ...args).status, 0);
  assert.equal(await readFile(join(temp, '.gitignore'), 'utf8'), '/own-output/\n');

  const existing = join(temp, 'existing');
  await mkdir(existing);
  await writeFile(join(existing, 'app.js'), '// existing project\n');
  assert.equal(run(existing, ...args).status, 0);
  assert.equal(JSON.parse(await readFile(join(existing, '.planning/project-map/index.json'))).workflow, undefined);
  await assert.rejects(readFile(join(existing, '.gitignore')), { code: 'ENOENT' });
});
