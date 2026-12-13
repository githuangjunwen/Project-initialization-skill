import { execFile } from 'node:child_process';
import { appendFile, lstat, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { ProjectMapError } from './errors.mjs';
import { readJson, writeJsonAtomic } from './json.mjs';

const run = promisify(execFile);
const ignoreHeading = '# Project Map local files';
const planningRule = '/.planning/';

async function entryAt(path) {
  try {
    return await lstat(path);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    return null;
  }
}

async function gitWorktree(git) {
  try {
    const { stdout } = await git(['rev-parse', '--is-inside-work-tree']);
    if (stdout.trim() === 'true') return true;
  } catch (error) {
    if (error.code === 128 && error.stderr.includes('not a git repository')) return false;
    throw error;
  }
  throw new ProjectMapError('GIT_WORKTREE_REQUIRED', 'Run this command in a project directory.');
}

async function updateGsdConfig(path) {
  const entry = await entryAt(path);
  // Let GSD create its config so the new-project preferences still apply.
  if (!entry) return false;
  if (!entry.isFile()) {
    throw new ProjectMapError('INVALID_GSD_CONFIG', '.planning/config.json must be a regular file.');
  }

  const config = await readJson(path);
  if (!config || typeof config !== 'object' || Array.isArray(config)) {
    throw new ProjectMapError('INVALID_GSD_CONFIG', '.planning/config.json must contain a JSON object.');
  }
  const before = JSON.stringify(config);
  config.commit_docs = false;
  if (config.planning && Object.hasOwn(config.planning, 'commit_docs')) {
    config.planning.commit_docs = false;
  }
  for (const phase of Object.keys(config.phase_commit_docs ?? {})) {
    if (config.phase_commit_docs[phase] === true) config.phase_commit_docs[phase] = false;
  }
  if (JSON.stringify(config) !== before) await writeJsonAtomic(path, config);
  return true;
}

export async function prepareLocalPlanning(root) {
  const git = args => run('git', args, { cwd: root, env: { ...process.env, LC_ALL: 'C' } });
  const inWorktree = await gitWorktree(git);
  if (inWorktree) {
    const { stdout } = await git(['ls-files', '-z', '--', '.planning']);
    if (stdout) {
      throw new ProjectMapError(
        'PLANNING_TRACKED', 'Git already tracks files under .planning/. Remove them from the index before continuing.',
        1, { paths: stdout.split('\0').filter(Boolean) }
      );
    }
  }

  const planning = join(root, '.planning');
  const directory = await entryAt(planning);
  if (directory && !directory.isDirectory()) {
    throw new ProjectMapError('INVALID_PLANNING_DIRECTORY', '.planning must be a regular directory.');
  }

  const ignorePath = join(root, '.gitignore');
  const ignoreEntry = await entryAt(ignorePath);
  if (ignoreEntry && !ignoreEntry.isFile()) {
    throw new ProjectMapError('INVALID_GITIGNORE', '.gitignore must be a regular file.');
  }
  const previous = ignoreEntry ? await readFile(ignorePath, 'utf8') : '';
  const lines = previous.split(/\r?\n/);
  const ruleIndex = lines.lastIndexOf(planningRule);
  const additions = [];
  if (!lines.includes(ignoreHeading)) {
    additions.push(ignoreHeading, '/AGENTS.md', '/.claude/CLAUDE.md', planningRule);
  } else if (ruleIndex === -1 || lines.slice(ruleIndex + 1).some(line => line.startsWith('!'))) {
    additions.push(planningRule);
  }
  const eol = previous.includes('\r\n') ? '\r\n' : '\n';
  if (additions.length) {
    const separator = previous && !previous.endsWith('\n') ? eol : '';
    await appendFile(ignorePath, separator + additions.join(eol) + eol);
  }

  if (inWorktree) {
    try {
      await git(['check-ignore', '--quiet', '--no-index', '--', '.planning/']);
    } catch (error) {
      if (error.code !== 1) throw error;
      throw new ProjectMapError('PLANNING_NOT_IGNORED', 'Git does not ignore .planning/.');
    }
  }

  const configPresent = await updateGsdConfig(join(planning, 'config.json'));
  return { gsd_config_present: configPresent, gsd_commit_docs: configPresent ? false : null };
}
