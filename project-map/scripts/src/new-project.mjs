import { appendFile, lstat, mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { loadIndex } from './store.mjs';

const localDirectories = ['.planning', 'output'];
const agentsSection = `## 项目资料与 Git

运行 Project Map 的 status --json，并读取 GSD 的 .planning/STATE.md 恢复当前工作。需求原文、讨论、设计草案、计划、停点与单次验收结论保存在 .planning/。截图、日志、临时导出写入 output/。
根 README.md 写项目用途与使用入口。docs/ 保存正式契约、部署和维护说明。持续回归需要的最小输入随测试提交。实现和测试应能在干净克隆中运行。
提交前核对暂存内容。推送、PR 正文和附件只包含本次交付需要的内容。用户明确调整目录或同步规范后，同步更新本约定、Git 忽略规则和 GSD 配置。
`;

async function existingText(file) {
  try {
    if (!(await lstat(file)).isFile()) throw new Error(`需要普通文件：${file}`);
    return await readFile(file, 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
}

async function appendSection(file, original, section) {
  if (original === null) await writeFile(file, section, { flag: 'wx' });
  else await appendFile(file, (original.endsWith('\n') ? '\n' : '\n\n') + section);
}

async function ensureDirectory(path) {
  await mkdir(path, { recursive: true });
  if (!(await lstat(path)).isDirectory()) throw new Error(`需要项目内的目录：${path}`);
}

export async function prepareNewProject(root, title, summary) {
  const ignoreFile = join(root, '.gitignore');
  const ignore = await existingText(ignoreFile);
  const rules = localDirectories.map(dir => `/${dir}/`);
  if (!ignore?.trimEnd().endsWith(rules.join('\n'))) {
    await appendSection(ignoreFile, ignore, rules.join('\n') + '\n');
  }
  for (const dir of [...localDirectories, 'docs']) await ensureDirectory(join(root, dir));

  const readme = join(root, 'README.md');
  const existing = await existingText(readme);
  if (!existing?.trim()) {
    await appendSection(readme, existing, `# ${title}\n\n${summary}\n\n[项目文档](docs/README.md)\n`);
  }
  const docs = join(root, 'docs', 'README.md');
  const index = await existingText(docs);
  if (!index?.trim()) {
    await appendSection(docs, index, '# 项目文档\n\n本目录保存供使用者和维护者查阅的正式接口约定、部署及操作说明。新增正式文档时在这里添加入口。\n');
  }
  const agents = join(root, 'AGENTS.md');
  const current = await existingText(agents);
  if (!current?.includes(agentsSection.trim())) {
    await appendSection(agents, current, (current?.trim() ? '' : '# 项目协作约定\n\n') + agentsSection);
  }
  if (process.env.GSD_RUNTIME === 'claude') {
    await ensureDirectory(join(root, '.claude'));
    const guide = join(root, '.claude', 'CLAUDE.md');
    const original = await existingText(guide);
    if (!original?.includes('@../AGENTS.md')) await appendSection(guide, original, '@../AGENTS.md\n');
  }
}

// Used once at the end of new-project. Normal work follows subsequent project-specific changes.
export async function checkInitialization(root) {
  const errors = [];
  const documents = ['README.md', 'AGENTS.md', 'docs/README.md', '.planning/PROJECT.md',
    '.planning/REQUIREMENTS.md', '.planning/ROADMAP.md', '.planning/STATE.md'];
  if (process.env.GSD_RUNTIME === 'claude') documents.push('.claude/CLAUDE.md');
  for (const name of documents) {
    if (!(await existingText(join(root, name)))?.trim()) errors.push(`缺少正文：${name}`);
  }
  for (const name of ['docs', ...localDirectories]) {
    const entry = await lstat(join(root, name)).catch(error => {
      if (error.code !== 'ENOENT') throw error;
    });
    if (!entry?.isDirectory()) errors.push(`缺少目录：${name}/`);
  }
  const rawConfig = await existingText(join(root, '.planning/config.json'));
  const config = JSON.parse(rawConfig || '{}');
  if (!rawConfig) errors.push('缺少 .planning/config.json');
  if (config.commit_docs !== false || config.planning?.commit_docs === true ||
      Object.values(config.phase_commit_docs ?? {}).includes(true)) errors.push('GSD 尚未关闭过程文档提交');
  if (!Object.values((await loadIndex(root)).nodes).some(node => node.type === 'project')) {
    errors.push('缺少 Project Map 项目根节点');
  }
  const git = args => execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  for (const name of localDirectories) {
    const probe = name + '/';
    try { git(['check-ignore', '-q', '--no-index', '--', probe]); }
    catch (error) { if (error.status !== 1) throw error; errors.push(`Git 未忽略 ${probe}`); }
    if (git(['ls-files', '--', name])) errors.push(`Git 已跟踪 ${probe} 中的文件`);
  }
  return { ok: errors.length === 0, errors };
}
