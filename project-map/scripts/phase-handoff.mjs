// Resolve a Project Map node to its associated GSD phase and packaged entry.
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { statSync } from 'node:fs';
import scanPhasePlans from '../gsd-core/bin/lib/plan-scan.cjs';
import { fileURLToPath } from 'node:url';
import { findProjectRoot } from './src/paths.mjs';
import { loadNode } from './src/nodes.mjs';
import { evaluateReadiness, writeReadinessStamp } from './src/readiness.mjs';

async function handoff(id, action, selectedPhase) {
  if (!id || !['discuss-phase', 'plan-phase', 'execute-phase'].includes(action)) {
    throw new Error('用法：phase-handoff.mjs <节点 ID> discuss-phase|plan-phase|execute-phase [已关联阶段号]');
  }
  const root = await findProjectRoot(process.cwd());
  const node = await loadNode(root, id);
  const execute = action === 'execute-phase';
  if (execute && !['story', 'task'].includes(node.type)) {
    return { ready: false, reason: '执行需要已关联计划的 Story 或 Task' };
  }
  const readiness = await evaluateReadiness(root, id, execute ? 'code' : 'plan');
  if (!readiness.ready) return { ready: false, blockers: readiness.blockers };

  if (!execute) await writeReadinessStamp(root, readiness);
  const phases = node.gsd.phase_ids;
  const phase = selectedPhase ?? (phases.length === 1 ? phases[0] : null);
  if (!phase || !phases.includes(phase)) {
    return { ready: false, linked_phases: phases, reason: phases.length ? '选择已关联的阶段' : '先关联路线图阶段' };
  }

  const cli = fileURLToPath(new URL('../gsd-core/bin/gsd-tools.cjs', import.meta.url));
  const pick = (verb, field) => execFileSync(process.execPath, [cli, 'query', verb, phase, '--pick', field], {
    encoding: 'utf8', cwd: root, stdio: ['ignore', 'pipe', 'inherit']
  }).trim();
  if (pick('roadmap.get-phase', 'found') !== 'true') return { ready: false, phase, reason: '路线图中找不到关联阶段' };
  const execution = {};
  if (execute) {
    const phaseDir = pick('init.execute-phase', 'phase_dir');
    const files = new Set();
    if (phaseDir && phaseDir !== 'null') {
      const directory = resolve(root, phaseDir);
      for (const name of scanPhasePlans(directory).planFiles) {
        const path = resolve(directory, name);
        if (statSync(path).isFile()) files.add(path);
      }
    }
    execution.plan_paths = node.gsd.plan_paths.filter(path => files.has(resolve(root, path)));
    if (!execution.plan_paths.length) return { ready: false, phase, reason: '所选阶段缺少与节点关联的有效计划文件' };
    execution.workflow_args = [phase, '--interactive'];
    await writeReadinessStamp(root, readiness);
  }
  return { ...execution, ready: true, node_id: id, phase, state_sha256: readiness.state_sha256,
    project_root: root, entry: fileURLToPath(new URL('../references/gsd-' + action + '.md', import.meta.url)) };
}

try {
  const result = await handoff(...process.argv.slice(2));
  console.log(JSON.stringify(result));
  if (!result.ready) process.exitCode = 3;
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
