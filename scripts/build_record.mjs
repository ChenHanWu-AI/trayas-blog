import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const record = '.astro/trayas-build.json';
const digest = (file) => createHash('sha256').update(readFileSync(file)).digest('hex');

function inventory(root) {
  const files = readdirSync(root, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => relative(process.cwd(), join(entry.parentPath, entry.name)))
    .sort();
  return Object.fromEntries(files.map((file) => [file, digest(file)]));
}

function sources() {
  return {
    ...inventory('src'),
    ...inventory('public'),
    'site.config.mjs': digest('site.config.mjs'),
    'astro.config.mjs': digest('astro.config.mjs'),
  };
}

function compare(expected, current, kind) {
  for (const file of new Set([...Object.keys(expected), ...Object.keys(current)])) {
    if (expected[file] !== current[file]) {
      throw new Error('Stale ' + kind + ': ' + file + ' changed. Run npm run check again.');
    }
  }
}

// Keep the record outside the public directory. Run after the sitemap integration.
export function buildRecord() {
  let inputs;
  return {
    name: 'trayas-build-record',
    hooks: {
      'astro:build:start'() {
        rmSync(record, { force: true });
        inputs = sources();
      },
      'astro:build:done'({ dir }) {
        compare(inputs, sources(), 'source');
        const outputs = inventory(fileURLToPath(dir));
        mkdirSync('.astro', { recursive: true });
        writeFileSync(record, JSON.stringify({ inputs, outputs }));
      },
    },
  };
}

export function verifyBuild() {
  let snapshot;
  try {
    snapshot = JSON.parse(readFileSync(record, 'utf8'));
  } catch {
    throw new Error('Missing or invalid local build record. Run npm run check again.');
  }
  compare(snapshot.inputs, sources(), 'source');
  compare(snapshot.outputs, inventory('dist'), 'output');
}
