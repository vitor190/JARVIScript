// Baixa os modelos de voz (VAD, fala para texto, texto para fala) para a pasta modelos/ (fora do Git).
// Idempotente: o que já está pronto não é baixado de novo. Confere o SHA-256, extrai em Node
// (unbzip2-stream → .tar temporário → tar.x) e procura os arquivos pelo nome, sem confiar no caminho interno.
// Os nomes finais precisam bater com backend/src/voz/caminhosModelos.ts.
import { createHash } from 'node:crypto';
import { createReadStream, createWriteStream, existsSync } from 'node:fs';
import { mkdir, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';
import * as tar from 'tar';
import unbzip2 from 'unbzip2-stream';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PASTA = process.env.JARVIS_MODELOS ?? path.join(RAIZ, 'modelos');
const BASE = 'https://github.com/k2-fsa/sherpa-onnx/releases/download';
const MARCA = 'pronto.json';

/**
 * Cada modelo: de onde vem, o SHA-256 e, para os pacotes .tar.bz2, quais arquivos (ou pastas) procurar
 * pelo nome depois de extrair e com que nome ficam em modelos/<pasta>/.
 */
const MODELOS = [
  {
    nome: 'VAD (saber quando alguém fala)',
    pasta: 'vad',
    caminho: '/asr-models/silero_vad.onnx',
    sha256: '9e2449e1087496d8d4caba907f23e0bd3f78d91fa552479bb9c23ac09cbb1fd6',
    arquivoUnico: 'silero_vad.onnx',
  },
  {
    nome: 'Ouvir (fala para texto)',
    pasta: 'ouvir',
    caminho: '/asr-models/sherpa-onnx-nemo-transducer-stt_pt_fastconformer_hybrid_large_pc-int8.tar.bz2',
    sha256: '870714949ac14c5a81a14e9f87f3e5e1bc81b127e23daff40c935de690a91bd2',
    procurar: [
      { teste: (n) => /encoder.*\.onnx$/i.test(n), destino: 'encoder.int8.onnx' },
      { teste: (n) => /decoder.*\.onnx$/i.test(n), destino: 'decoder.int8.onnx' },
      { teste: (n) => /joiner.*\.onnx$/i.test(n), destino: 'joiner.int8.onnx' },
      { teste: (n) => n === 'tokens.txt', destino: 'tokens.txt' },
    ],
  },
  {
    nome: 'Falar (texto para fala, voz Piper faber)',
    pasta: 'falar',
    caminho: '/tts-models/vits-piper-pt_BR-faber-medium.tar.bz2',
    sha256: '7add3f923ad6bc25ca8a192805fd1a64d1b3893e4611c4a9719545a825039a83',
    procurar: [
      { teste: (n) => /^pt_BR-faber-medium\.onnx$/i.test(n), destino: 'modelo.onnx' },
      { teste: (n) => n === 'tokens.txt', destino: 'tokens.txt' },
      { teste: (n) => n === 'espeak-ng-data', destino: 'espeak-ng-data', pasta: true },
    ],
  },
];

const mb = (bytes) => (bytes / 1024 / 1024).toFixed(1);

/** Linha de progresso que se reescreve no terminal (ou uma linha a cada 10% fora dele). */
function progresso(rotulo) {
  let ultimoDecimo = -1;
  return (feito, total) => {
    const pct = total ? Math.floor((feito / total) * 100) : null;
    const texto = pct === null ? `${rotulo}: ${mb(feito)} MB` : `${rotulo}: ${pct}% (${mb(feito)} de ${mb(total)} MB)`;
    if (process.stdout.isTTY) {
      process.stdout.write(`\r${texto}   `);
    } else if (pct === null || Math.floor(pct / 10) !== ultimoDecimo) {
      ultimoDecimo = pct === null ? ultimoDecimo : Math.floor(pct / 10);
      console.log(texto);
    }
  };
}

function fimDaLinha() {
  if (process.stdout.isTTY) process.stdout.write('\n');
}

/** Conta bytes que passam por um stream. */
function contador(aoContar) {
  let total = 0;
  return new Transform({
    transform(pedaco, _cod, feito) {
      total += pedaco.length;
      aoContar(total);
      feito(null, pedaco);
    },
  });
}

async function sha256De(arquivo) {
  const hash = createHash('sha256');
  await pipeline(createReadStream(arquivo), hash);
  return hash.digest('hex');
}

/** Baixa para `destino`, mostrando progresso; devolve o SHA-256 calculado no caminho. */
async function baixar(url, destino, rotulo) {
  const resposta = await fetch(url, { redirect: 'follow' });
  if (!resposta.ok || !resposta.body) throw new Error(`download falhou (HTTP ${resposta.status}) em ${url}`);
  const total = Number(resposta.headers.get('content-length')) || 0;
  const mostrar = progresso(`  baixando ${rotulo}`);
  const hash = createHash('sha256');
  const calcular = new Transform({
    transform(pedaco, _cod, feito) {
      hash.update(pedaco);
      feito(null, pedaco);
    },
  });
  await pipeline(resposta.body, contador((n) => mostrar(n, total)), calcular, createWriteStream(destino));
  fimDaLinha();
  return hash.digest('hex');
}

/** Procura recursivamente o primeiro arquivo (ou pasta) cujo nome passa no teste. */
async function procurarPorNome(raiz, teste, querPasta) {
  const fila = [raiz];
  while (fila.length > 0) {
    const atual = fila.shift();
    for (const item of await readdir(atual, { withFileTypes: true })) {
      const completo = path.join(atual, item.name);
      if (item.isDirectory()) {
        if (querPasta && teste(item.name)) return completo;
        fila.push(completo);
      } else if (!querPasta && teste(item.name)) {
        return completo;
      }
    }
  }
  return null;
}

/** .tar.bz2 → .tar temporário (unbzip2-stream) → pasta temporária (tar.x). */
async function extrair(arquivoBz2, pastaTemp, rotulo) {
  const arquivoTar = `${arquivoBz2}.tar`;
  const tamanho = (await stat(arquivoBz2)).size;
  const mostrar = progresso(`  descompactando ${rotulo}`);
  await pipeline(createReadStream(arquivoBz2), contador((n) => mostrar(n, tamanho)), unbzip2(), createWriteStream(arquivoTar));
  fimDaLinha();
  console.log(`  extraindo ${rotulo}…`);
  await mkdir(pastaTemp, { recursive: true });
  await tar.x({ file: arquivoTar, cwd: pastaTemp });
  await rm(arquivoTar, { force: true });
}

async function estaPronto(modelo) {
  const marca = path.join(PASTA, modelo.pasta, MARCA);
  if (!existsSync(marca)) return false;
  try {
    const dados = JSON.parse(await readFile(marca, 'utf8'));
    if (dados.sha256 !== modelo.sha256) return false;
  } catch {
    return false;
  }
  const esperados = modelo.arquivoUnico ? [modelo.arquivoUnico] : modelo.procurar.map((p) => p.destino);
  return esperados.every((nome) => existsSync(path.join(PASTA, modelo.pasta, nome)));
}

async function prepararModelo(modelo) {
  if (await estaPronto(modelo)) {
    console.log(`[modelos] ${modelo.nome}: já está pronto.`);
    return;
  }
  console.log(`[modelos] ${modelo.nome}`);
  const destino = path.join(PASTA, modelo.pasta);
  await rm(destino, { recursive: true, force: true });
  await mkdir(destino, { recursive: true });
  const nomeArquivo = path.basename(modelo.caminho);
  const baixado = path.join(PASTA, `.baixando-${nomeArquivo}`);

  const sha = await baixar(BASE + modelo.caminho, baixado, nomeArquivo);
  if (sha !== modelo.sha256) {
    await rm(baixado, { force: true });
    throw new Error(`SHA-256 não confere em ${nomeArquivo}: esperado ${modelo.sha256}, veio ${sha}.`);
  }
  console.log('  SHA-256 confere.');

  if (modelo.arquivoUnico) {
    await rename(baixado, path.join(destino, modelo.arquivoUnico));
  } else {
    const pastaTemp = path.join(PASTA, `.extraindo-${modelo.pasta}`);
    await rm(pastaTemp, { recursive: true, force: true });
    try {
      await extrair(baixado, pastaTemp, nomeArquivo);
      for (const alvo of modelo.procurar) {
        const achado = await procurarPorNome(pastaTemp, alvo.teste, Boolean(alvo.pasta));
        if (!achado) throw new Error(`não achei "${alvo.destino}" dentro de ${nomeArquivo}.`);
        await rename(achado, path.join(destino, alvo.destino));
      }
    } finally {
      await rm(pastaTemp, { recursive: true, force: true });
      await rm(baixado, { force: true });
    }
  }
  await writeFile(path.join(destino, MARCA), JSON.stringify({ origem: BASE + modelo.caminho, sha256: modelo.sha256 }, null, 2));
  console.log(`  pronto em ${path.relative(RAIZ, destino) || destino}.`);
}

try {
  await mkdir(PASTA, { recursive: true });
  for (const modelo of MODELOS) await prepararModelo(modelo);
  console.log('[modelos] Todos os modelos de voz estão prontos.');
} catch (erro) {
  fimDaLinha();
  console.error(`[modelos] Falhou: ${erro instanceof Error ? erro.message : erro}`);
  console.error('[modelos] Rode "npm run modelos" de novo quando a internet voltar. O app abre mesmo assim, com a voz do Windows.');
  process.exit(1);
}
