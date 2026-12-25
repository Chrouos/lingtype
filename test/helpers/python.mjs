// The Python that runs the server's modules in a check: whichever version from 3.10 on is there, as the README promises.
import { spawnSync } from 'node:child_process';
export const python = [process.env.PYTHON, 'python3', 'python3.14', 'python3.13', 'python3.12', 'python3.11', 'python3.10'].filter(Boolean)
  .find(command => spawnSync(command, ['-c', 'import sys; sys.exit(sys.version_info < (3, 10))']).status === 0);
