import { spawnSync } from 'node:child_process';
import { copyFile, lstat, mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repositoryRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');

function run(command, arguments_, cwd) {
  const result = spawnSync(command, arguments_, {
    cwd,
    stdio: 'inherit',
    env: { ...process.env, CI: '1' },
  });
  if (result.error !== undefined || result.status !== 0) {
    throw new Error(command + ' failed during clean-clone verification.');
  }
}

async function copyCurrentSource(destinationRoot) {
  const listing = spawnSync(
    'git',
    ['ls-files', '--cached', '--others', '--exclude-standard', '-z'],
    { cwd: repositoryRoot, encoding: 'utf8' },
  );
  if (listing.error !== undefined || listing.status !== 0) {
    throw new Error('Unable to enumerate repository source files.');
  }

  const deletedListing = spawnSync('git', ['ls-files', '--deleted', '-z'], {
    cwd: repositoryRoot,
    encoding: 'utf8',
  });
  if (deletedListing.error !== undefined || deletedListing.status !== 0) {
    throw new Error('Unable to enumerate deleted repository files.');
  }
  const deletedFiles = new Set(deletedListing.stdout.split('\0').filter(Boolean));

  for (const repositoryPath of listing.stdout.split('\0').filter(Boolean)) {
    if (deletedFiles.has(repositoryPath)) {
      continue;
    }
    const sourcePath = resolve(repositoryRoot, repositoryPath);
    if (relative(repositoryRoot, sourcePath).startsWith('..')) {
      throw new Error('A source path escaped the repository.');
    }
    const sourceStats = await lstat(sourcePath);
    if (!sourceStats.isFile()) {
      throw new Error('Clean-clone verification supports regular repository files only.');
    }
    const destinationPath = resolve(destinationRoot, repositoryPath);
    await mkdir(dirname(destinationPath), { recursive: true });
    await copyFile(sourcePath, destinationPath);
  }
}

async function main() {
  const workspaceRoot = await mkdtemp(join(tmpdir(), 'nexus-lens-clean-clone-'));
  const sourceRoot = join(workspaceRoot, 'source');
  const cloneRoot = join(workspaceRoot, 'clone');
  try {
    await mkdir(sourceRoot);
    await copyCurrentSource(sourceRoot);
    run('git', ['init', '--quiet'], sourceRoot);
    run('git', ['add', '--all'], sourceRoot);
    run(
      'git',
      [
        '-c',
        'user.name=Nexus Lens Evidence',
        '-c',
        'user.email=noreply@example.invalid',
        'commit',
        '--quiet',
        '--no-gpg-sign',
        '--no-verify',
        '-m',
        'Nexus Lens clean-clone evidence',
      ],
      sourceRoot,
    );
    run('git', ['clone', '--quiet', '--no-local', sourceRoot, cloneRoot], workspaceRoot);
    run('pnpm', ['install', '--offline', '--frozen-lockfile'], cloneRoot);
    run('pnpm', ['check'], cloneRoot);
    process.stdout.write('Clean clone verification passed.\n');
  } finally {
    await rm(workspaceRoot, { recursive: true, force: true });
  }
}

await main();
