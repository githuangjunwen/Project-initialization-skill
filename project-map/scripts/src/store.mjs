import { access, mkdir, mkdtemp, rename, rm, unlink } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { ProjectMapError } from './errors.mjs';
import { readJson, writeJsonAtomic } from './json.mjs';
import { projectMapPaths } from './paths.mjs';
import { createSourceRecord, writeSource } from './sources.mjs';

export async function storeExists(root) {
  try {
    await access(projectMapPaths(root).index);
    return true;
  } catch {
    return false;
  }
}

export async function loadIndex(root) {
  const paths = projectMapPaths(root);
  try {
    return await readJson(paths.index);
  } catch (error) {
    if (error.code === 'ENOENT') {
      throw new ProjectMapError(
        'PROJECT_MAP_NOT_FOUND',
        `No project map found at ${paths.index}`
      );
    }
    throw error;
  }
}

export async function saveIndex(root, index) {
  await writeJsonAtomic(projectMapPaths(root).index, index);
}

export async function saveNodeAndIndex(root, node, index) {
  const paths = projectMapPaths(root);
  await writeJsonAtomic(join(paths.nodes, `${node.id}.json`), node);
  await saveIndex(root, index);
}

export async function invalidateDerived(root) {
  const paths = projectMapPaths(root);
  await Promise.all([
    paths.current,
    paths.projectMap,
    join(paths.gates, 'current-plan.ready'),
    join(paths.gates, 'current-code.ready')
  ].map(path => unlink(path).catch(error => {
    if (error.code !== 'ENOENT') throw error;
  })));
}

export async function initializeStore(root, options) {
  if (await storeExists(root)) {
    throw new ProjectMapError('ALREADY_INITIALIZED', 'Project map is already initialized');
  }
  if (!options.bundledProject) return writeInitialStore(root, options);

  // Publish source and index together. A stopped initializer cannot leave
  // SRC-001 at its final path with no index to resume from.
  const paths = projectMapPaths(root);
  const stage = await mkdtemp(join(paths.planning, '.init-'));
  try {
    const result = await writeInitialStore(stage, options);
    await rename(projectMapPaths(stage).base, paths.base);
    return result;
  } finally {
    await rm(stage, { recursive: true, force: true });
  }
}

async function writeInitialStore(root, {
  title,
  rawSource,
  bundledProject = false,
  origin = 'user',
  now = new Date().toISOString()
}) {
  const paths = projectMapPaths(root);
  await Promise.all([
    mkdir(paths.sources, { recursive: true }),
    mkdir(paths.nodes, { recursive: true }),
    mkdir(paths.decisions, { recursive: true }),
    mkdir(paths.gates, { recursive: true }),
    mkdir(dirname(paths.events), { recursive: true })
  ]);

  const source = createSourceRecord('SRC-001', rawSource, origin, now);
  await writeSource(root, source, rawSource);

  const index = {
    schema_version: 1,
    ...(bundledProject ? { workflow: 'project-map-bundled' } : {}),
    project_title: title,
    current_node_id: null,
    counters: { P: 0, E: 0, F: 0, S: 0, T: 0, SRC: 1, D: 0 },
    nodes: {},
    sources: {
      [source.id]: {
        path: source.path,
        sha256: source.sha256,
        raw_bytes: source.raw_bytes,
        origin: source.origin,
        captured_at: source.captured_at
      }
    },
    gsd_reverse: {},
    generation: {
      project_map_sha256: null,
      current_sha256: null
    }
  };

  await writeJsonAtomic(paths.schemaVersion, { schema_version: 1 });
  await saveIndex(root, index);
  return { index, source };
}
