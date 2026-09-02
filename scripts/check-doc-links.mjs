import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, extname, isAbsolute, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repositoryRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const ignoredDirectories = new Set(['.git', '.lens', '.turbo', 'dist', 'node_modules']);
const failures = [];

function visit(directory) {
  for (const entry of readdirSync(directory)) {
    if (ignoredDirectories.has(entry)) continue;
    const absolutePath = resolve(directory, entry);
    const stat = statSync(absolutePath);
    if (stat.isDirectory()) {
      visit(absolutePath);
    } else if (extname(entry) === '.md') {
      checkMarkdown(absolutePath);
    }
  }
}

function checkMarkdown(markdownPath) {
  const markdown = readFileSync(markdownPath, 'utf8');
  const linkPattern = /\[[^\]]*\]\(([^)]+)\)/g;

  for (const match of markdown.matchAll(linkPattern)) {
    const target = match[1]?.trim();
    if (!target || /^(?:https?:|mailto:|#)/i.test(target)) continue;
    if (/^file:/i.test(target)) {
      failures.push(`${relativePath(markdownPath)}: non-portable file URI ${target}`);
      continue;
    }

    const pathPart = decodeURIComponent(target.split('#', 1)[0]);
    if (!pathPart) continue;
    if (isAbsolute(pathPart)) {
      failures.push(`${relativePath(markdownPath)}: absolute local path ${target}`);
      continue;
    }

    const resolvedTarget = resolve(dirname(markdownPath), pathPart);
    if (!existsSync(resolvedTarget)) {
      failures.push(`${relativePath(markdownPath)}: missing target ${target}`);
    }
  }
}

function relativePath(absolutePath) {
  return absolutePath.slice(repositoryRoot.length + 1);
}

visit(repositoryRoot);

if (failures.length > 0) {
  process.stderr.write(`${failures.join('\n')}\n`);
  process.exitCode = 1;
} else {
  process.stdout.write('Markdown links are portable and local targets resolve.\n');
}
