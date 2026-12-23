import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { gerarBpeVocab, HOTWORDS } from '../src/voz/bpeVocab.js';
import { comSilencioNasPontas } from '../src/voz/stt.service.js';
import { pcm16ParaFloat } from '../src/voz/ouvir.service.js';

describe('bpeVocab e hotwords', () => {
  it('cada linha "<token> <n>" vira "<token>\\t-<n>", sem o <blk>', () => {
    const tokens = '<unk> 0\n▁d 1\nra 2\n<blk> 3\n';
    assert.equal(gerarBpeVocab(tokens), '<unk>\t-0\n▁d\t-1\nra\t-2\n');
  });

  it('corta no último espaço (há tokens com espaço) e aceita CRLF', () => {
    assert.equal(gerarBpeVocab('a b 7\r\n▁ 8\r\n'), 'a b\t-7\n▁\t-8\n');
  });

  it('o hotwordsFile é uma linha com "Jarvis"', () => {
    assert.equal(HOTWORDS, 'Jarvis\n');
  });

  const tokensReais = path.resolve('modelos', 'ouvir', 'tokens.txt');
  it('com o tokens.txt do modelo: uma linha a menos (o <blk>) e nenhuma linha vazia', { skip: !existsSync(tokensReais) && 'sem os modelos' }, () => {
    const original = readFileSync(tokensReais, 'utf8').split(/\r?\n/).filter(Boolean);
    const vocab = gerarBpeVocab(readFileSync(tokensReais, 'utf8')).split('\n').filter(Boolean);
    assert.equal(vocab.length, original.length - 1);
    assert.ok(vocab.every((l) => /^.+\t-\d+$/.test(l)));
    assert.ok(!vocab.some((l) => l.startsWith('<blk>')));
  });
});

describe('áudio do microfone', () => {
  it('PCM 16 bits vira float de -1 a 1', () => {
    const b = Buffer.alloc(6);
    b.writeInt16LE(0, 0);
    b.writeInt16LE(16384, 2);
    b.writeInt16LE(-32768, 4);
    assert.deepEqual([...pcm16ParaFloat(b)], [0, 0.5, -1]);
  });

  it('0,4 s de silêncio em cada ponta do trecho', () => {
    const r = comSilencioNasPontas(new Float32Array([1, 1]), 16000);
    assert.equal(r.length, 6400 * 2 + 2);
    assert.equal(r[6399], 0);
    assert.equal(r[6400], 1);
    assert.equal(r[6401], 1);
    assert.equal(r[6402], 0);
  });
});
