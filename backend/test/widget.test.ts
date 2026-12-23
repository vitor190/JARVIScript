import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { descreverWidget, ESPACO_BALAO, layoutWidget, MARGEM_WIDGET, posicaoNaTela, posicaoPadrao, TAMANHO_ANEL } from '../../shared/widget.js';
import type { Retangulo } from '../../shared/widget.js';

// Monitor principal 1920×1080 com a barra de tarefas embaixo (área útil 1920×1040) e um segundo à direita.
const principal: Retangulo = { x: 0, y: 0, width: 1920, height: 1040 };
const segundo: Retangulo = { x: 1920, y: 0, width: 1280, height: 984 };

describe('posição do widget', () => {
  it('sem posição salva vai para o canto inferior direito do monitor principal', () => {
    assert.deepEqual(posicaoNaTela(null, [principal], principal), {
      x: 1920 - TAMANHO_ANEL - MARGEM_WIDGET,
      y: 1040 - TAMANHO_ANEL - MARGEM_WIDGET,
    });
    assert.deepEqual(posicaoPadrao(principal), posicaoNaTela(null, [principal], principal));
  });

  it('lembra a posição salva quando ela está na tela', () => {
    assert.deepEqual(posicaoNaTela({ x: 100, y: 200 }, [principal, segundo], principal), { x: 100, y: 200 });
    assert.deepEqual(posicaoNaTela({ x: 2500, y: 500 }, [principal, segundo], principal), { x: 2500, y: 500 });
  });

  it('volta para a tela quando o monitor onde ele estava sumiu', () => {
    // Estava no segundo monitor, que foi desligado.
    assert.deepEqual(posicaoNaTela({ x: 2500, y: 500 }, [principal], principal), posicaoPadrao(principal));
  });

  it('meio fora da borda é puxado para dentro do monitor onde mais aparece', () => {
    assert.deepEqual(posicaoNaTela({ x: -40, y: 1000 }, [principal], principal), { x: 0, y: 1040 - TAMANHO_ANEL });
    // Entre os dois monitores, mais no segundo.
    assert.deepEqual(posicaoNaTela({ x: 1900, y: 10 }, [principal, segundo], principal), { x: 1920, y: 10 });
  });

  it('posição salva inválida vira a padrão', () => {
    assert.deepEqual(posicaoNaTela({ x: Number.NaN, y: 3 }, [principal], principal), posicaoPadrao(principal));
  });
});

describe('janela do widget com o balão', () => {
  it('sem balão é só o anel', () => {
    assert.deepEqual(layoutWidget({ x: 50, y: 60 }, principal, null).janela, {
      x: 50,
      y: 60,
      width: TAMANHO_ANEL,
      height: TAMANHO_ANEL,
    });
  });

  it('anel à direita: o balão abre à esquerda e o anel não sai do lugar', () => {
    const anel = { x: 1800, y: 100 };
    const l = layoutWidget(anel, principal, { largura: 300, altura: 150 });
    assert.equal(l.lado, 'esquerda');
    assert.equal(l.vertical, 'topo');
    assert.deepEqual(l.janela, { x: 1800 - ESPACO_BALAO - 300, y: 100, width: TAMANHO_ANEL + ESPACO_BALAO + 300, height: 150 });
    // O anel fica na ponta direita da janela.
    assert.equal(l.janela.x + l.janela.width - TAMANHO_ANEL, anel.x);
  });

  it('anel à esquerda: o balão abre à direita', () => {
    const l = layoutWidget({ x: 30, y: 100 }, principal, { largura: 300, altura: 150 });
    assert.equal(l.lado, 'direita');
    assert.equal(l.janela.x, 30);
  });

  it('perto da base da tela o balão cresce para cima', () => {
    const anel = posicaoPadrao(principal);
    const l = layoutWidget(anel, principal, { largura: 300, altura: 200 });
    assert.equal(l.vertical, 'base');
    assert.equal(l.janela.y + l.janela.height, anel.y + TAMANHO_ANEL);
  });

  it('balão baixo não deixa a janela menor que o anel', () => {
    assert.equal(layoutWidget({ x: 30, y: 100 }, principal, { largura: 300, altura: 40 }).janela.height, TAMANHO_ANEL);
  });
});

describe('aparência e texto do widget', () => {
  it('cada estado tem aparência e texto para leitor de tela próprios', () => {
    const casos = [
      descreverWidget(false, null, 'ligado'),
      descreverWidget(true, 'carregando', 'ligado'),
      descreverWidget(true, 'dormindo', 'ligado'),
      descreverWidget(true, 'ouvindo', 'ligado'),
      descreverWidget(true, 'pensando', 'desligado'),
      descreverWidget(true, 'falando', 'ligado'),
      descreverWidget(true, 'mudo', 'silenciado'),
      descreverWidget(true, 'dormindo', 'erro'),
    ];
    assert.equal(new Set(casos.map((c) => c.aparencia)).size, casos.length);
    assert.equal(new Set(casos.map((c) => c.texto)).size, casos.length);
    for (const c of casos) assert.match(c.texto, /^Jarvis /);
  });

  it('no modo "só pelo atalho" o texto diz como acordar', () => {
    assert.match(descreverWidget(true, 'dormindo', 'atalho').texto, /atalho/);
    assert.match(descreverWidget(true, 'dormindo', 'ligado').texto, /diga "Jarvis"/);
  });
});
