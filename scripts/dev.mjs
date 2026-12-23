// npm run dev: baixa modelos se faltarem, sobe o Vite (recarga da tela),
// compila backend e Electron em modo observação e reinicia o Electron quando eles mudam.
import { spawn, spawnSync } from 'node:child_process';
import { watch } from 'node:fs';
import { createRequire } from 'node:module';
import { createServer } from 'vite';

const require = createRequire(import.meta.url);
const caminhoElectron = require('electron');
const filhos = new Set();

function rodarAteFim(comando) {
  const r = spawnSync(comando, { shell: true, stdio: 'inherit' });
  if (r.status !== 0) process.exit(r.status ?? 1);
}

function matar(filho) {
  if (!filho || filho.exitCode !== null) return;
  if (process.platform === 'win32') {
    spawnSync('taskkill', ['/pid', String(filho.pid), '/T', '/F'], { stdio: 'ignore' });
  } else {
    filho.kill('SIGTERM');
  }
}

/** Inicia o tsc em modo observação e resolve quando a primeira compilação termina. */
function observarTs(projeto) {
  return new Promise((resolver) => {
    const filho = spawn(`tsc -p ${projeto} --watch --preserveWatchOutput`, {
      shell: true,
      stdio: ['ignore', 'pipe', 'inherit'],
    });
    filhos.add(filho);
    filho.stdout.on('data', (pedaco) => {
      const texto = pedaco.toString();
      process.stdout.write(`[tsc ${projeto}] ${texto}`);
      if (texto.includes('Watching for file changes')) resolver();
    });
  });
}

// Sem internet o download falha, mas o app abre do mesmo jeito (a tela fala com a voz do Windows).
const modelos = spawnSync('node scripts/baixar-modelos.mjs', { shell: true, stdio: 'inherit' });
if (modelos.status !== 0) console.warn('[dev] Modelos de voz incompletos: abrindo mesmo assim.');
rodarAteFim('node scripts/limpar.mjs dist/backend dist/shared dist/electron');

const vite = await createServer({ configFile: 'vite.config.ts' });
await vite.listen();
const urlDev = vite.resolvedUrls?.local[0] ?? 'http://127.0.0.1:5173/';
console.log(`[dev] Tela em ${urlDev}`);

await Promise.all([observarTs('backend'), observarTs('electron')]);

let electron = null;

function abrirElectron() {
  const processo = spawn(caminhoElectron, ['.'], {
    stdio: 'inherit',
    env: { ...process.env, VITE_DEV_SERVER_URL: urlDev },
  });
  electron = processo;
  processo.on('exit', () => {
    if (processo === electron) encerrar(); // o usuário fechou o app
  });
}

let espera = null;
function agendarReinicio() {
  clearTimeout(espera);
  espera = setTimeout(() => {
    console.log('[dev] Código do backend/Electron mudou: reiniciando o app…');
    const antigo = electron;
    electron = null;
    matar(antigo);
    abrirElectron();
  }, 500);
}

let encerrando = false;
async function encerrar() {
  if (encerrando) return;
  encerrando = true;
  matar(electron);
  for (const filho of filhos) matar(filho);
  await vite.close();
  process.exit(0);
}

process.on('SIGINT', encerrar);
process.on('SIGTERM', encerrar);

abrirElectron();
watch('dist/backend/src', { recursive: true }, agendarReinicio);
watch('dist/shared', { recursive: true }, agendarReinicio);
watch('dist/electron', { recursive: true }, agendarReinicio);
