import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repositoryRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const ignoredDirectories = new Set(['.git', '.lens', '.turbo', 'dist', 'node_modules']);
const allowedLicenses = new Set(['Apache-2.0']);
const failures = [];
let manifestCount = 0;

function visit(directory) {
  for (const entry of readdirSync(directory)) {
    if (ignoredDirectories.has(entry)) continue;
    const absolutePath = resolve(directory, entry);
    const stat = statSync(absolutePath);
    if (stat.isDirectory()) {
      visit(absolutePath);
    } else if (entry === 'package.json') {
      checkManifest(absolutePath);
    }
  }
}

function checkManifest(manifestPath) {
  manifestCount += 1;
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  if (!allowedLicenses.has(manifest.license)) {
    failures.push(`${manifestPath}: expected license Apache-2.0`);
  }
  if (manifest.private !== true) {
    failures.push(`${manifestPath}: Phase 0/1 packages must be private`);
  }
}

visit(repositoryRoot);

if (failures.length > 0) {
  process.stderr.write(`${failures.join('\n')}\n`);
  process.exitCode = 1;
} else {
  process.stdout.write(`Validated ${manifestCount} private Apache-2.0 package manifest(s).\n`);
}
