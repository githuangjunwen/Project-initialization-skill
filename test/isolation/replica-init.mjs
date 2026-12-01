// Runs from a staged copy, or on stdin inside the read-only isolation container.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, appendFileSync, readFileSync, realpathSync, readdirSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const [skill, work] = process.argv.slice(2);
const home = join(work, 'empty home');
const project = join(work, '项目 A');
mkdirSync(home);
mkdirSync(project);
const mapCli = join(skill, 'scripts/bin/project-map.mjs');
const gsdCli = join(skill, 'gsd-core/bin/gsd-tools.cjs');
const env = { HOME: home, PATH: process.env.PATH, GSD_RUNTIME: 'codex', GIT_CONFIG_NOSYSTEM: '1' };

function run(bin, args, status = 0) {
  const result = spawnSync(bin, args, { cwd: project, env, encoding: 'utf8' });
  assert.equal(result.status, status, [bin, ...args, result.stdout, result.stderr].join('\n'));
  return result.stdout.trimEnd();
}

function map(args, status = 0) {
  return JSON.parse(run(process.execPath, [mapCli, ...args, '--json'], status));
}

function query(...args) {
  return JSON.parse(run(process.execPath, [gsdCli, 'query', ...args]));
}

const identity = JSON.parse(run(process.execPath, [gsdCli, 'runtime-identity', '--raw']));
assert.equal(identity.version, '1.12.0');
const idea = '显示来源。\n保留空格  和换行。\n';
const useGit = process.env.PROJECT_MAP_TEST_GIT === '1';
if (useGit) {
  run('git', ['init', '-q']);
  run('git', ['config', 'user.name', 'Replica Test']);
  run('git', ['config', 'user.email', 'replica@example.invalid']);
}
writeFileSync(join(project, '.gitignore'), '*.cache');
map(['init', '--new-project', '--summary', '供团队按编号查看来源。', '--project-title', '来源查看', '--text', idea]);
assert.match(readFileSync(join(project, 'README.md'), 'utf8'), /供团队按编号查看来源/);
assert.match(readFileSync(join(project, 'AGENTS.md'), 'utf8'), /output/);
assert.match(readFileSync(join(project, '.gitignore'), 'utf8'), /^\*\.cache\n/);
writeFileSync(join(project, 'output/run.log'), '本次验收结果');
if (useGit) {
  const first = query('commit', 'docs: initial idea', '--files', '.planning/project-map/sources/SRC-001.md');
  assert.equal(first.skipped, true);
  assert.deepEqual(map(['check-init'], 1).data.ok, false);
}
map(['add', 'project', '--title', '来源查看', '--source', 'SRC-001']);
const sourcePath = join(project, '.planning/project-map/sources/SRC-001.md');
const firstSource = readFileSync(sourcePath, 'utf8');
assert.equal(firstSource.split('\n## Raw input\n\n')[1], idea);
const init = query('init.new-project');
assert.equal(init.project_exists, false);
assert.equal(init.commit_docs, false);
assert.equal(init.planning_exists, true);
assert.equal(init.is_brownfield, false);
assert.equal(init.agents_installed, false);
assert.ok(query('init.new-project', '--auto').section_manifest.included.includes('auto-mode-config'));
writeFileSync(join(project, 'package.json'), '{}');
assert.ok(query('init.new-project').section_manifest.included.includes('codebase-map-offer'));
assert.equal(run(process.execPath, [gsdCli, 'query', 'project-instruction-file', '--runtime', 'codex']), 'AGENTS.md');

const prefs = { mode: 'interactive', parallelization: false, commit_docs: true, workflow: { research: false } };
assert.equal(query('config-new-project', JSON.stringify(prefs)).created, true);
const config = JSON.parse(readFileSync(join(project, '.planning/config.json')));
assert.equal(config.parallelization, false);
assert.equal(config.commit_docs, false);
assert.equal(config.model_overrides['gsd-roadmapper'], 'gpt-5.6-sol');
assert.equal(config.workflow.research, false);
assert.equal(query('config-new-project', '{}').created, false);

// These texts stand in for an approved conversation. Exercise the actual GSD commands on them.
const planning = join(project, '.planning');
writeFileSync(join(planning, 'PROJECT.md'), '# 来源查看\n\n## Core Value\n可追溯。\n');
writeFileSync(join(planning, 'REQUIREMENTS.md'), '# 需求\n\n- [ ] **SRC-01**: 可查来源。\n');
writeFileSync(join(planning, 'ROADMAP.md'), '# Roadmap\n\n### Phase 1: 来源查看\n**Goal**: 用户能查来源。\n');
writeFileSync(join(planning, 'STATE.md'), '# State\n\nPhase: 1\n');
assert.equal(query('init.new-project').project_exists, true);
assert.equal(query('roadmap.get-phase', '1').found, true);
const generated = query('generate-claude-md', '--output', 'AGENTS.md');
assert.equal(generated.action, 'skipped');
appendFileSync(join(project, 'AGENTS.md'), '保留手写说明。\n');
const workingRules = readFileSync(join(project, 'AGENTS.md'), 'utf8');
assert.equal(query('generate-claude-md', '--output', 'AGENTS.md').action, 'skipped');
assert.equal(readFileSync(join(project, 'AGENTS.md'), 'utf8'), workingRules);
assert.equal(map(['check']).data.ok, true);
assert.equal(readFileSync(sourcePath, 'utf8'), firstSource);
assert.deepEqual(readdirSync(join(planning, 'project-map/sources')), ['SRC-001.md']);

for (const [type, parent] of [['epic', 'P-001'], ['feature', 'E-001'], ['story', 'F-001'], ['task', 'S-001']]) {
  map(['add', type, '--parent', parent, '--title', type]);
}
const readiness = map(['readiness', 'T-001', '--stage', 'code'], 3);
assert.ok(readiness.data.blockers.some(b => b.code === 'MISSING_GSD_PLAN'));

if (useGit) {
  assert.equal(map(['check-init']).data.ok, true);
  for (const name of ['AGENTS.md', 'README.md']) {
    renameSync(join(project, name), join(project, 'output', name));
    assert.ok(map(['check-init'], 1).data.errors.some(message => message.includes(name)));
    renameSync(join(project, 'output', name), join(project, name));
  }
  const commit = query('commit', 'docs: initialize project', '--files', '.planning/PROJECT.md');
  assert.equal(commit.skipped, true);
  run('git', ['add', '.']);
  assert.deepEqual(run('git', ['diff', '--cached', '--name-only']).split('\n'),
    ['.gitignore', 'AGENTS.md', 'README.md', 'docs/README.md', 'package.json']);
  run('git', ['commit', '-qm', 'initialize project']);
}

// Use the same node, roadmap and installation for both phase entry points.
map(['focus', 'F-001']);
const handoff = (action, status = 0, ...phases) => JSON.parse(run(process.execPath, [
  join(skill, 'scripts/phase-handoff.mjs'), 'F-001', action, ...phases
], status));
assert.ok(handoff('plan-phase', 3).blockers.some(b => b.code === 'MISSING_ACCEPTANCE_CRITERIA'));
map(['node', 'update', 'F-001', '--summary', '从 Feature 查看关联来源']);
map(['ac', 'add', 'F-001', '--text', '展示 SRC-001']);
assert.deepEqual(handoff('plan-phase', 3).linked_phases, []);
map(['link', 'F-001', '--gsd-requirement', 'SRC-01', '--gsd-phase', '99']);
assert.equal(handoff('plan-phase', 3).reason, '路线图中找不到关联阶段');
map(['link', 'F-001', '--gsd-phase', '1']);
assert.deepEqual(handoff('discuss-phase', 3).linked_phases.sort(), ['1', '99']);
for (const action of ['discuss-phase', 'plan-phase']) {
  const entry = handoff(action, 0, '1');
  assert.equal(entry.phase, '1');
  assert.equal(entry.entry, realpathSync(join(skill, 'references', 'gsd-' + action + '.md')));
  assert.ok(readFileSync(entry.entry, 'utf8').includes('workflows/' + action + '.md'));
}
const phaseDir = join(planning, 'phases/01-trace');
mkdirSync(phaseDir, { recursive: true });
assert.equal(query('init.phase-op', '1').has_context, false);
assert.equal(query('init.plan-phase', '1').context_path ?? null, null);
const contextName = '01-CONTEXT.md';
writeFileSync(join(phaseDir, contextName), '# Phase 1\n<decisions>\n- **D-01:** 展示来源原文。\n</decisions>\n');
assert.equal(query('init.phase-op', '1').has_context, true);
assert.ok(query('init.plan-phase', '1').context_path.endsWith(contextName));
const plan = join(phaseDir, '01-01-PLAN.md');
writeFileSync(plan, '# 待修订计划\n');
assert.equal(query('verify', 'plan-structure', plan).valid, false);
writeFileSync(plan, [
  '---', 'phase: 01-trace', 'plan: 01', 'type: execute', 'wave: 1', 'depends_on: []',
  'files_modified: [trace.js]', 'autonomous: true', 'requirements: [SRC-01]',
  'must_haves:', '  truths: [展示 SRC-001]', '---', '<task type="auto">',
  '<name>显示来源</name><files>trace.js</files>', '<action>从关联字段读取来源。</action>',
  '<verify><automated>node --test trace.test.js</automated><fails_when>缺少 SRC-001 时测试失败。</fails_when></verify><done>输出包含 SRC-001。</done>', '</task>'
].join('\n'));
assert.equal(query('verify', 'plan-structure', plan).valid, true);
assert.equal(query('init.plan-phase', '1').plan_count, 1);

const decisionCoverage = () => query('check.decision-coverage-plan', phaseDir, join(phaseDir, contextName));
assert.equal(decisionCoverage().passed, false);
assert.equal(decisionCoverage().uncovered[0].id, 'D-01');
appendFileSync(plan, '\n<objective>落实 D-01，展示来源原文。</objective>\n');
assert.equal(decisionCoverage().covered, 1);
assert.equal(decisionCoverage().passed, true);

for (const probe of ['verify-command-paths', 'verify-failure-directions']) {
  const report = query('check', probe, '1');
  assert.equal(report.counts.total, 1, JSON.stringify(report));
  assert.ok(!report.readError, report.readError);
}

// Continue from the planned Feature into its Task using a separate process for each entry.
const handoffCli = join(skill, 'scripts/phase-handoff.mjs');
map(['focus', 'T-001']);
map(['node', 'update', 'T-001', '--summary', '显示来源编号和原文',
  '--completion-condition', '两种查询均通过', '--test-step', '运行来源查询测试']);
map(['ac', 'add', 'T-001', '--text', '按编号显示来源原文']);
const enter = (status = 0) => JSON.parse(run(process.execPath, [handoffCli, 'T-001', 'execute-phase'], status));
assert.ok(enter(3).blockers.some(b => b.code === 'MISSING_GSD_PLAN'));
// The fixture's decision D-01 already approved showing the original text on both descendants.
for (const id of ['S-001', 'T-001']) {
  map(['impact', 'review', id, '--authority', 'authority-source', '--note', '阶段决定 D-01 覆盖本项的来源显示要求']);
}
const relPhase = '.planning/phases/01-trace/';
const approvedPlan = readFileSync(plan, 'utf8');
map(['link', 'T-001', '--gsd-phase', '1', '--gsd-plan', relPhase + '01-01-PLAN.md']);
writeFileSync(plan, approvedPlan.replace('type: execute', 'type: execute\nstatus: superseded'));
assert.match(enter(3).reason, /有效计划/);
writeFileSync(plan, approvedPlan);
const execution = enter();
assert.deepEqual(execution.workflow_args, ['1', '--interactive']);
assert.deepEqual(execution.plan_paths, [relPhase + '01-01-PLAN.md']);
assert.equal(execution.entry, realpathSync(join(skill, 'references/gsd-execute-phase.md')));

const secondPlan = readFileSync(plan, 'utf8').replace('plan: 01', 'plan: 02')
  .replace('wave: 1', 'wave: 2').replace('depends_on: []', 'depends_on: ["01-01"]')
  .replace('files_modified: [trace.js]', 'files_modified: [detail.js]').replaceAll('trace.js', 'detail.js')
  .replace('显示来源</name>', '按编号显示来源原文</name>')
  .replace('node --test trace.test.js', 'node --test detail.test.js');
writeFileSync(join(phaseDir, '01-02-PLAN.md'), secondPlan);
const index = () => {
  const result = query('phase-plan-index', '1');
  if (process.env.PROJECT_MAP_BASELINE_CLI) {
    const original = run(process.execPath, [process.env.PROJECT_MAP_BASELINE_CLI, 'query', 'phase-plan-index', '1']);
    assert.deepEqual(result, JSON.parse(original));
  }
  return result;
};
assert.deepEqual(index().waves, { 1: ['01-01'], 2: ['01-02'] });
assert.deepEqual(index().plans[1].depends_on, ['01-01']);
const commitFiles = (message, ...files) => {
  if (!useGit) return;
  run('git', ['add', '--', ...files]);
  run('git', ['commit', '-qm', message, '--', ...files]);
};
const traceCode = [
  "const id = 'SRC-001';",
  "exports.source = { id, text: '公开样例' };",
  "if (require.main === module) console.log(id);"
].join('\n');
const testEntry = (file, expected) =>
  "const fs = require('node:fs');\n" +
  "fs.mkdirSync('output', {recursive:true}); fs.writeFileSync('output/test.log','验证样例');\n" +
  "const {execFileSync} = require('node:child_process');\n" +
  "const output = execFileSync(process.execPath, [" + JSON.stringify(file) + "], {encoding:'utf8'});\n" +
  "require('node:assert/strict').equal(output.trim(), " + JSON.stringify(expected) + ");\n";
writeFileSync(join(project, 'trace.js'), traceCode, { flag: 'wx' });
writeFileSync(join(project, 'trace.test.js'), testEntry('trace.js', 'SRC-001'));
run(process.execPath, ['--test', 'trace.test.js']);
commitFiles('feat(01-01): display source ID', 'trace.js', 'trace.test.js');

// Interrupted between the implementation commit and SUMMARY. Resume from a nested cwd.
const stop = '01-01 来源查询已通过，待核对提交并补齐摘要';
assert.equal(query('state.record-session', '--stopped-at', stop, '--resume-file', 'None').recorded, true);
const nested = join(project, 'src');
mkdirSync(nested);
const resumed = spawnSync(process.execPath, [mapCli, 'status', '--json'], { cwd: nested, env, encoding: 'utf8' });
assert.equal(resumed.status, 0, resumed.stderr);
assert.equal(JSON.parse(resumed.stdout).data.project_focus, 'T-001');
const resume = query('init.resume');
assert.ok(readFileSync(resume.state_path, 'utf8').includes(stop));
assert.deepEqual(index().incomplete, ['01-01', '01-02']);
if (useGit) {
  const history = run('git', ['log', '--oneline', '--grep=01-01', '-30']);
  assert.match(history, /feat\(01-01\)/);
}
// Fixture selects GSD's "close out manually" after checking the existing work.
assert.equal(run(process.execPath, ['trace.js']), 'SRC-001');
const summary1 = '01-01-SUMMARY.md';
writeFileSync(join(phaseDir, summary1), '# 来源编号\n\nnode --test trace.test.js 通过，入口输出 SRC-001。\n', { flag: 'wx' });
if (useGit) assert.equal(query('commit', 'docs(01-01): summarize source ID', '--files', relPhase + summary1).skipped, true);
query('state.record-session', '--stopped-at', 'Completed 01-01-PLAN.md', '--resume-file', 'None');
assert.deepEqual(index().incomplete, ['01-02']);
assert.equal(index().plans[0].has_summary, true);
assert.deepEqual(query('requirements.ready-ids', plan, 'SRC-01').ready, []);

writeFileSync(join(project, 'detail.js'), "console.log(require('./trace.js').source.id);\n");
writeFileSync(join(project, 'detail.test.js'), testEntry('detail.js', '公开样例'));
const failed = run(process.execPath, ['--test', 'detail.test.js'], 1);
assert.match(failed, /SRC-001/);
writeFileSync(join(project, 'detail.js'), "console.log(require('./trace.js').source.text);\n");
run(process.execPath, ['--test', 'detail.test.js']);
run(process.execPath, ['--test', 'trace.test.js', 'detail.test.js']);
assert.equal(readFileSync(join(project, 'trace.js'), 'utf8'), traceCode);
commitFiles('feat(01-02): display original text', 'detail.js', 'detail.test.js');
const summary2 = '01-02-SUMMARY.md';
writeFileSync(join(phaseDir, summary2),
  '# 原文查询\n\n首次运行 detail.test.js 失败，期望原文，实际 SRC-001。修复 detail.js 后单项复验和两项回归通过。\n');
if (useGit) assert.equal(query('commit', 'docs(01-02): summarize source text', '--files', relPhase + summary2).skipped, true);
query('state.record-session', '--stopped-at', 'Completed 01-02-PLAN.md', '--resume-file', 'None');
assert.deepEqual(index().incomplete, []);
assert.equal(query('verification', 'status', phaseDir).status, 'missing');
if (useGit) assert.equal(run('git', ['rev-list', '--count', 'HEAD', '--', 'trace.js']), '1');

assert.deepEqual(query('requirements.ready-ids', plan, 'SRC-01').ready, ['SRC-01']);
map(['link', 'T-001', '--code', 'trace.js', '--test', 'trace.test.js']);
map(['link', 'T-001', '--code', 'detail.js', '--test', 'detail.test.js']);
map(['focus', 'T-001']);
assert.equal(map(['check']).data.ok, true);

if (useGit) {
  const remote = join(work, 'remote.git');
  const clone = join(work, 'clean-clone');
  run('git', ['init', '--bare', '-q', remote]);
  run('git', ['push', '-q', remote, 'HEAD:refs/heads/delivery']);
  run('git', ['clone', '-q', '-b', 'delivery', remote, clone]);
  assert.deepEqual(run('git', ['-C', clone, 'ls-files', '.planning', 'output']), '');
  assert.equal(run('git', ['-C', clone, 'log', '--all', '--format=%H', '--', '.planning', 'output']), '');
  const suite = spawnSync(process.execPath, ['--test', 'trace.test.js', 'detail.test.js'], { cwd: clone, env, encoding: 'utf8' });
  assert.equal(suite.status, 0, suite.stdout + suite.stderr);
  assert.equal(run('git', ['-C', clone, 'status', '--porcelain']), '');
  assert.equal(run('git', ['-C', clone, 'grep', '-l', '--fixed-strings', '保留空格  和换行。'], 1), '');
  query('config-set', 'commit_docs', 'true');
  assert.equal(query('config-new-project', '{}').created, false);
  assert.equal(JSON.parse(readFileSync(join(planning, 'config.json'))).commit_docs, true);
}
