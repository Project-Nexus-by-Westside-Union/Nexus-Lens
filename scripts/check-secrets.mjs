import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

const repositoryFiles = spawnSync(
  'git',
  ['ls-files', '--cached', '--others', '--exclude-standard', '-z'],
  { encoding: 'utf8' },
);
if (repositoryFiles.status !== 0) {
  process.stderr.write(repositoryFiles.stderr || 'Unable to enumerate repository files.\n');
  process.exit(1);
}

const patterns = [
  { label: 'private key', value: ['-----BEGIN ', 'PRIVATE KEY-----'].join('') },
  { label: 'AWS access key', regex: new RegExp(['AK', 'IA', '[A-Z0-9]{16}'].join(''), 'g') },
  {
    label: 'provider-style secret',
    regex: new RegExp(['s', 'k-', '(?:proj-)?', '[A-Za-z0-9_-]{24,}'].join(''), 'g'),
  },
];
const ignored = new Set(['LICENSE', 'pnpm-lock.yaml']);
const failures = [];

for (const file of repositoryFiles.stdout.split('\0').filter(Boolean)) {
  if (ignored.has(file)) continue;
  let contents;
  try {
    contents = readFileSync(file, 'utf8');
  } catch {
    continue;
  }
  if (contents.includes('\0')) continue;

  for (const pattern of patterns) {
    const matched = pattern.value
      ? contents.includes(pattern.value)
      : pattern.regex && pattern.regex.test(contents);
    if (pattern.regex) pattern.regex.lastIndex = 0;
    if (matched) failures.push(`${file}: possible ${pattern.label}`);
  }
}

if (failures.length > 0) {
  process.stderr.write(`${failures.join('\n')}\n`);
  process.exitCode = 1;
} else {
  process.stdout.write('No known secret patterns found in tracked or untracked text files.\n');
}
