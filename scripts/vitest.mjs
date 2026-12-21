// Runs Vitest from the working directory as it is spelled on disk.
// On Windows, terminals (VS Code's included) often report the drive letter in
// lower case ("c:\repos\..."), while Vitest resolves test files with "C:\...".
// That loads Vitest twice and every suite fails with
// "Cannot read properties of undefined (reading 'config')".
import { spawnSync } from 'node:child_process';
import { realpathSync } from 'node:fs';
import { join } from 'node:path';

const cwd = realpathSync.native(process.cwd());
const vitestCli = join(cwd, 'node_modules', 'vitest', 'vitest.mjs');

const result = spawnSync(process.execPath, [vitestCli, ...process.argv.slice(2)], { cwd, stdio: 'inherit' });
process.exit(result.status ?? 1);
