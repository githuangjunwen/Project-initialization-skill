// Resolve the Codex routing formerly added by install.sh, without writing into HOME.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const routing = require('./gsd-codex-model-routing.json');

function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function mergeDefaults(base, selected) {
  const overrides = Object.entries(selected).map(([key, value]) => {
    const merged = isRecord(base[key]) && isRecord(value) ? mergeDefaults(base[key], value) : value;
    return [key, merged];
  });
  return { ...base, ...Object.fromEntries(overrides) };
}

function effectiveDefaults(personal) {
  return process.env.GSD_RUNTIME === 'codex' ? mergeDefaults(routing, personal) : personal;
}

module.exports = { effectiveDefaults };

if (require.main === module) {
  const file = path.join(os.homedir(), '.gsd', 'defaults.json');
  const personal = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
  const defaults = effectiveDefaults(personal);
  if (Object.keys(defaults).length) process.stdout.write(JSON.stringify(defaults));
}
