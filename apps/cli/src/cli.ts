#!/usr/bin/env node

import { runCli } from './index.js';

const exitCode = await runCli(process.argv.slice(2), {
  stdout: process.stdout,
  stderr: process.stderr,
});
process.exitCode = exitCode;
