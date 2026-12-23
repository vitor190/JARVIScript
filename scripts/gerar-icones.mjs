// Desenha os ícones do Jarvis Script sem programa externo: o anel de voz em latão (#F2B65A) com um sinal de
// "feito" dentro, sobre verde-garrafa (#14201F). Gera icones/icone.svg (referência), icone.png (512),
// icone.ico (16 a 256, para o .exe, o instalador e a janela) e bandeja.png / bandeja@2x.png (16 e 32).
// Rode com `node scripts/gerar-icones.mjs` quando mudar o desenho; os arquivos gerados vão para o Git.
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';

const PASTA = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'icones');
const LATAO = [0xf2, 0xb6, 0x5a];
const VERDE = [0x14, 0x20, 0x1f];

/**
 * Desenhos em coordenadas de 0 a 1. `fundo` = 'quadrado' (ícone do app: quadrado de cantos redondos)
 * ou 'disco' (bandeja: disco escuro, para aparecer em barra clara ou escura).
 */
const DESENHOS = {
  app: { fundo: 'quadrado', anel: { r: 0.3, l: 0.075 }, sinal: [[0.375, 0.515], [0.465, 0.605], [0.635, 0.42]], lSinal: 0.075 },
  bandeja: { fundo: 'disco', anel: { r: 0.355, l: 0.115 }, sinal: [[0.35, 0.52], [0.465, 0.635], [0.665, 0.4]], lSinal: 0.115 },
};

function distSegmento(px, py, [ax, ay], [bx, by]) {
  const dx = bx - ax, dy = by - ay;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

/** Quadrado de cantos redondos centrado em 0,5 (meio-lado h, raio r): distância com sinal. */
function distQuadrado(px, py, h, r) {
  const qx = Math.abs(px - 0.5) - h + r, qy = Math.abs(py - 0.5) - h + r;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
}

/** Cobertura (0 a 1) do fundo e do latão no ponto. */
function amostra(d, x, y) {
  const fundo = d.fundo === 'quadrado' ? distQuadrado(x, y, 0.47, 0.2) <= 0 : Math.hypot(x - 0.5, y - 0.5) <= 0.5;
  const anel = Math.abs(Math.hypot(x - 0.5, y - 0.5) - d.anel.r) <= d.anel.l / 2;
  let sinal = false;
  for (let i = 0; i + 1 < d.sinal.length && !sinal; i++) sinal = distSegmento(x, y, d.sinal[i], d.sinal[i + 1]) <= d.lSinal / 2;
  return { fundo, latao: anel || sinal };
}

/** RGBA de n×n, com 8×8 amostras por pixel (bordas suaves também em 16 px). */
function rasterizar(d, n) {
  const rgba = Buffer.alloc(n * n * 4);
  const s = 8;
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      let cf = 0, cl = 0;
      for (let sy = 0; sy < s; sy++) {
        for (let sx = 0; sx < s; sx++) {
          const a = amostra(d, (x + (sx + 0.5) / s) / n, (y + (sy + 0.5) / s) / n);
          if (a.latao) cl++;
          else if (a.fundo) cf++;
        }
      }
      const total = s * s, al = cl / total, af = cf / total, alfa = al + af;
      const i = (y * n + x) * 4;
      for (let c = 0; c < 3; c++) rgba[i + c] = alfa > 0 ? Math.round((LATAO[c] * al + VERDE[c] * af) / alfa) : 0;
      rgba[i + 3] = Math.round(Math.min(1, alfa) * 255);
    }
  }
  return rgba;
}

const TABELA_CRC = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let crc = 0xffffffff;
  for (const b of buf) crc = TABELA_CRC[(crc ^ b) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}
function pedaco(tipo, dados) {
  const tam = Buffer.alloc(4);
  tam.writeUInt32BE(dados.length);
  const corpo = Buffer.concat([Buffer.from(tipo), dados]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(corpo));
  return Buffer.concat([tam, corpo, crc]);
}

function png(rgba, n) {
  const linhas = [];
  for (let y = 0; y < n; y++) linhas.push(Buffer.from([0]), rgba.subarray(y * n * 4, (y + 1) * n * 4));
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(n, 0);
  ihdr.writeUInt32BE(n, 4);
  ihdr[8] = 8; // 8 bits por canal
  ihdr[9] = 6; // RGBA
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pedaco('IHDR', ihdr),
    pedaco('IDAT', zlib.deflateSync(Buffer.concat(linhas), { level: 9 })),
    pedaco('IEND', Buffer.alloc(0)),
  ]);
}

/** Imagem de ícone em BMP de 32 bits (BGRA de baixo para cima + máscara AND), o formato que todo leitor aceita. */
function bmpIcone(rgba, n) {
  const cab = Buffer.alloc(40);
  cab.writeUInt32LE(40, 0);
  cab.writeInt32LE(n, 4);
  cab.writeInt32LE(n * 2, 8); // cor + máscara
  cab.writeUInt16LE(1, 12);
  cab.writeUInt16LE(32, 14);
  const cor = Buffer.alloc(n * n * 4);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const de = (y * n + x) * 4, para = ((n - 1 - y) * n + x) * 4;
      cor[para] = rgba[de + 2];
      cor[para + 1] = rgba[de + 1];
      cor[para + 2] = rgba[de];
      cor[para + 3] = rgba[de + 3];
    }
  }
  const linhaMascara = Math.ceil(n / 32) * 4;
  const mascara = Buffer.alloc(linhaMascara * n);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      if (rgba[(y * n + x) * 4 + 3] === 0) mascara[(n - 1 - y) * linhaMascara + (x >> 3)] |= 0x80 >> (x & 7);
    }
  }
  return Buffer.concat([cab, cor, mascara]);
}

/** .ico com várias medidas: BMP até 128 e PNG em 256 (como o Windows faz). */
function ico(d, medidas) {
  const imagens = medidas.map((n) => (n >= 256 ? png(rasterizar(d, n), n) : bmpIcone(rasterizar(d, n), n)));
  const cab = Buffer.alloc(6);
  cab.writeUInt16LE(1, 2);
  cab.writeUInt16LE(medidas.length, 4);
  const entradas = [];
  let pos = 6 + 16 * medidas.length;
  medidas.forEach((n, i) => {
    const e = Buffer.alloc(16);
    e[0] = n >= 256 ? 0 : n;
    e[1] = n >= 256 ? 0 : n;
    e.writeUInt16LE(1, 4);
    e.writeUInt16LE(32, 6);
    e.writeUInt32LE(imagens[i].length, 8);
    e.writeUInt32LE(pos, 12);
    pos += imagens[i].length;
    entradas.push(e);
  });
  return Buffer.concat([cab, ...entradas, ...imagens]);
}

function svg(d) {
  const hex = (c) => '#' + c.map((v) => v.toString(16).padStart(2, '0')).join('').toUpperCase();
  const k = (v) => +(v * 512).toFixed(2);
  const fundo = `<rect x="${k(0.03)}" y="${k(0.03)}" width="${k(0.94)}" height="${k(0.94)}" rx="${k(0.2)}" fill="${hex(VERDE)}"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  ${fundo}
  <circle cx="256" cy="256" r="${k(d.anel.r)}" fill="none" stroke="${hex(LATAO)}" stroke-width="${k(d.anel.l)}"/>
  <polyline points="${d.sinal.map(([x, y]) => `${k(x)},${k(y)}`).join(' ')}" fill="none" stroke="${hex(LATAO)}" stroke-width="${k(d.lSinal)}" stroke-linecap="round" stroke-linejoin="round"/>
</svg>
`;
}

mkdirSync(PASTA, { recursive: true });
writeFileSync(path.join(PASTA, 'icone.svg'), svg(DESENHOS.app));
writeFileSync(path.join(PASTA, 'icone.png'), png(rasterizar(DESENHOS.app, 512), 512));
writeFileSync(path.join(PASTA, 'icone.ico'), ico(DESENHOS.app, [16, 20, 24, 32, 40, 48, 64, 128, 256]));
writeFileSync(path.join(PASTA, 'bandeja.png'), png(rasterizar(DESENHOS.bandeja, 16), 16));
writeFileSync(path.join(PASTA, 'bandeja@2x.png'), png(rasterizar(DESENHOS.bandeja, 32), 32));
console.log(`[icones] icone.svg, icone.png, icone.ico, bandeja.png e bandeja@2x.png em ${PASTA}`);
