// Ponta a ponta da conversa (Tarefa 09): gera com a voz do Jarvis um WAV "Járvis, me lembra de ligar pro
// dentista amanhã às três da tarde", abre o app de verdade (Electron) com esse WAV no lugar do microfone
// (--use-fake-device-for-media-stream, --use-file-for-fake-audio-capture) numa pasta de dados temporária
// e confere no banco que a tarefa foi criada, uma vez só, com a resposta do Jarvis gravada.
// Desde a Tarefa 10 abre com --oculto (como na inicialização do Windows): só o widget, sem painel nenhum,
// provando que ouvir, entender e responder funcionam com o painel fechado.
//
// Rodar: npm run e2e   (precisa dos modelos: npm run modelos; gera o build com npm run construir antes)
// Sem microfone, sem internet e sem chave da IA: o interpretador local responde.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { setTimeout as esperar } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';

const raiz = path.resolve(import.meta.dirname, '..', '..');
const require = createRequire(path.join(raiz, 'package.json'));
const LIMITE_MS = 150_000;
const FRASE = 'Járvis, me lembra de ligar pro dentista amanhã às três da tarde.';

interface Tts {
  generateAsync(p: { text: string; sid: number; speed: number; enableExternalBuffer: boolean }): Promise<{ samples: Float32Array; sampleRate: number }>;
}
interface LinhaTarefa {
  titulo: string;
  data: string | null;
  hora: string | null;
}

class Falha extends Error {}
function falhar(motivo: string): never {
  throw new Falha(motivo);
}

function amanha(): string {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** O app abre o build (dist/frontend), não o servidor do Vite. */
function semUrlDev(): NodeJS.ProcessEnv {
  const env = { ...process.env };
  delete env.VITE_DEV_SERVER_URL;
  return env;
}

/** Fecha o Electron e os processos filhos dele (só os que este teste abriu). */
function encerrar(pid: number | undefined): void {
  if (!pid) return;
  if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(pid), '/T', '/F'], { stdio: 'ignore' });
  else process.kill(pid, 'SIGTERM');
}

const modelos = path.join(raiz, 'modelos', 'falar');
if (!existsSync(path.join(modelos, 'modelo.onnx'))) {
  console.error('✖ faltam os modelos de voz: rode "npm run modelos".');
  process.exit(1);
}

console.log('• Gerando o build (npm run construir)…');
const build = spawnSync('npm run construir', { cwd: raiz, shell: true, stdio: 'inherit' });
if (build.status !== 0) {
  console.error('✖ o build falhou.');
  process.exit(1);
}

const pasta = mkdtempSync(path.join(tmpdir(), 'jarvis-e2e-'));
const wav = path.join(pasta, 'pedido.wav');
const dados = path.join(pasta, 'dados');
let pid: number | undefined;

try {
  console.log(`• Gerando o áudio com a voz do Jarvis: "${FRASE}"`);
  const sherpa = require('sherpa-onnx-node') as { OfflineTts: { createAsync(c: unknown): Promise<Tts> } };
  const tts = await sherpa.OfflineTts.createAsync({
    model: {
      vits: { model: path.join(modelos, 'modelo.onnx'), tokens: path.join(modelos, 'tokens.txt'), dataDir: path.join(modelos, 'espeak-ng-data') },
      numThreads: 2,
      provider: 'cpu',
    },
    maxNumSentences: 1,
  });
  const { samples, sampleRate } = await tts.generateAsync({ text: FRASE, sid: 0, speed: 1, enableExternalBuffer: false });
  // O Chromium repete o arquivo sem parar: 1 s de silêncio, a frase e 25 s de silêncio. Se a primeira vez
  // cair na saudação (microfone fechado enquanto ele fala), a segunda pega.
  const tudo = new Float32Array(sampleRate * 26 + samples.length);
  tudo.set(samples, sampleRate);
  const { paraWav } = (await import(pathToFileURL(path.join(raiz, 'dist', 'backend', 'src', 'voz', 'tts.service.js')).href)) as {
    paraWav(a: Float32Array, taxa: number): Buffer;
  };
  writeFileSync(wav, paraWav(tudo, sampleRate));

  console.log('• Abrindo o app com o áudio no lugar do microfone…');
  const electron = require('electron') as unknown as string;
  const filho = spawn(
    electron,
    ['.', '--oculto', `--user-data-dir=${dados}`, '--use-fake-device-for-media-stream', `--use-file-for-fake-audio-capture=${wav}`],
    { cwd: raiz, stdio: ['ignore', 'pipe', 'pipe'], env: semUrlDev() },
  );
  pid = filho.pid;
  filho.stdout.on('data', (d: Buffer) => process.stdout.write(`  [app] ${d}`));
  filho.stderr.on('data', (d: Buffer) => process.stdout.write(`  [app] ${d}`));

  const arquivoBanco = path.join(dados, 'jarvis.db');
  const inicio = Date.now();
  let tarefas: LinhaTarefa[] = [];
  while (Date.now() - inicio < LIMITE_MS) {
    await esperar(1000);
    if (filho.exitCode !== null) falhar(`o app fechou sozinho (código ${filho.exitCode}).`);
    if (!existsSync(arquivoBanco)) continue;
    const banco = new DatabaseSync(arquivoBanco, { readOnly: true });
    try {
      tarefas = banco.prepare('SELECT titulo, data, hora FROM tarefas WHERE excluidaEm IS NULL').all() as unknown as LinhaTarefa[];
    } catch {
      tarefas = []; // banco ainda sendo criado
    } finally {
      banco.close();
    }
    if (tarefas.length > 0) break;
  }
  if (tarefas.length === 0) falhar(`nenhuma tarefa criada em ${LIMITE_MS / 1000} s.`);
  console.log(`• Tarefa criada depois de ${((Date.now() - inicio) / 1000).toFixed(0)} s.`);

  // Tempo para ele responder falando e voltar a dormir; o arquivo só repete daqui a uns 20 s.
  await esperar(6000);
  const banco = new DatabaseSync(arquivoBanco, { readOnly: true });
  tarefas = banco.prepare('SELECT titulo, data, hora FROM tarefas WHERE excluidaEm IS NULL').all() as unknown as LinhaTarefa[];
  const mensagens = banco.prepare('SELECT autor, texto, fonte FROM mensagens ORDER BY id').all() as unknown as { autor: string; texto: string; fonte: string | null }[];
  banco.close();

  for (const m of mensagens) console.log(`  ${m.autor === 'usuario' ? 'Vitor ' : 'Jarvis'}: ${m.texto}`);
  const [tarefa] = tarefas;
  if (tarefas.length !== 1) falhar(`esperava 1 tarefa, há ${tarefas.length}: ${JSON.stringify(tarefas)}`);
  if (!/dentista/i.test(tarefa!.titulo)) falhar(`título inesperado: "${tarefa!.titulo}"`);
  if (tarefa!.data !== amanha() || tarefa!.hora !== '15:00') falhar(`data/hora inesperadas: ${tarefa!.data} ${tarefa!.hora}`);
  if (mensagens.length !== 2 || mensagens[1]!.autor !== 'jarvis') falhar(`esperava um pedido e uma resposta, há ${mensagens.length} mensagens.`);
  console.log(`✔ Tarefa "${tarefa!.titulo}" em ${tarefa!.data} às ${tarefa!.hora}, criada por voz; uma resposta, sem repetir.`);
} catch (erro) {
  console.error(`✖ ${erro instanceof Falha ? erro.message : erro}`);
  process.exitCode = 1;
} finally {
  encerrar(pid);
  await esperar(1000);
  rmSync(pasta, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 });
}
