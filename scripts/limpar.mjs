// Apaga as pastas indicadas (saída de build), se existirem.
import { rmSync } from 'node:fs';

for (const pasta of process.argv.slice(2)) {
  rmSync(pasta, { recursive: true, force: true });
}
