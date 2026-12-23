// Máquina de estados da conversa (seção 5.4): cada transição do diagrama e cada regra, com relógio falso.
import { describe, it, mock } from 'node:test';
import assert from 'node:assert/strict';
import type { EstadoJarvis } from '../../shared/tipos.js';
import { ehCancelar, MaquinaConversa, SILENCIO_OUVINDO_MS, SURDO_DEPOIS_DA_FALA_MS } from '../src/conversa/maquina.js';
import type { Temporizadores } from '../src/conversa/maquina.js';
import { FilaFalas, FOLGA_FIM_FALA_MS } from '../src/voz/filaFalas.js';

/** Relógio e temporizadores falsos: o tempo só anda com `avancar`. */
class TempoFalso implements Temporizadores {
  t = 0;
  private proximo = 1;
  private readonly pendentes = new Map<number, { em: number; fn: () => void }>();

  agora(): number {
    return this.t;
  }

  depois(ms: number, fn: () => void): () => void {
    const id = this.proximo++;
    this.pendentes.set(id, { em: this.t + ms, fn });
    return () => this.pendentes.delete(id);
  }

  avancar(ms: number): void {
    const fim = this.t + ms;
    for (;;) {
      const vencido = [...this.pendentes.entries()].filter(([, p]) => p.em <= fim).sort((a, b) => a[1].em - b[1].em)[0];
      if (!vencido) break;
      this.pendentes.delete(vencido[0]);
      this.t = vencido[1].em;
      vencido[1].fn();
    }
    this.t = fim;
  }
}

function montar() {
  const tempo = new TempoFalso();
  const estados: EstadoJarvis[] = [];
  const falas: string[] = [];
  const pedidos: string[] = [];
  const ouvidos: string[] = [];
  let paradas = 0;
  const m = new MaquinaConversa({
    temporizadores: tempo,
    tratamento: () => 'senhor',
    efeitos: {
      anunciar: (e) => void estados.push(e),
      falar: (t) => void falas.push(t),
      pedir: (t) => void pedidos.push(t),
      pararFala: () => void paradas++,
      mostrarOuvido: (t) => void ouvidos.push(t),
    },
  });
  return { m, tempo, estados, falas, pedidos, ouvidos, paradas: () => paradas };
}

/** Já carregada, em *dormindo*. */
function pronta() {
  const r = montar();
  r.m.vozPronta(true);
  r.estados.length = 0;
  return r;
}

const comNome = (pedido: string) => ({ texto: `Jarvis, ${pedido}`, nome: true, pedido });
const semNome = (texto: string) => ({ texto, nome: false, pedido: '' });
const soNome = { texto: 'Jarvis.', nome: true, pedido: '' };

/** Pedido falado completo até a resposta começar a ser falada. */
function atePensarEFalar(r: ReturnType<typeof pronta>, resposta: string) {
  r.m.ouviu(comNome('o que eu tenho amanhã?'));
  assert.equal(r.m.estado, 'pensando');
  r.m.falaComecou(); // o assistente emitiu `resposta`, a fila começou
  r.m.resposta(resposta);
  assert.equal(r.m.estado, 'falando');
}

describe('máquina da conversa: transições do diagrama', () => {
  it('carregando → dormindo quando a voz carrega (com o detalhe certo)', () => {
    const r = montar();
    assert.equal(r.m.estado, 'carregando');
    assert.equal(r.m.microfoneAberto(), false, 'microfone fechado carregando');
    r.m.vozPronta(false);
    assert.equal(r.m.estado, 'dormindo');
    assert.equal(r.m.detalhe(), 'pronto, com a voz do Windows');
    assert.deepEqual(r.estados, ['dormindo']);
  });

  it('carregando com fala na fila (saudação) → falando → dormindo', () => {
    const r = montar();
    r.m.falaComecou();
    assert.equal(r.m.estado, 'carregando');
    r.m.vozPronta(true);
    assert.equal(r.m.estado, 'falando');
    r.m.falaTerminou();
    assert.equal(r.m.estado, 'dormindo');
    assert.equal(r.m.detalhe(), 'pronto');
  });

  it('dormindo → ouvindo pelo nome sozinho: "Sim, senhor?"', () => {
    const r = pronta();
    r.m.ouviu(soNome);
    assert.equal(r.m.estado, 'ouvindo');
    assert.deepEqual(r.falas, ['Sim, senhor?']);
    assert.deepEqual(r.pedidos, []);
    assert.deepEqual(r.ouvidos, ['Jarvis.']);
  });

  it('dormindo → ouvindo por clique/atalho (ativar)', () => {
    const r = pronta();
    r.m.ativar();
    assert.equal(r.m.estado, 'ouvindo');
    assert.deepEqual(r.falas, []);
  });

  it('"Jarvis, pedido" numa frase vai direto a pensando', () => {
    const r = pronta();
    r.m.ouviu(comNome('me lembra de ligar pro dentista amanhã às três da tarde'));
    assert.equal(r.m.estado, 'pensando');
    assert.deepEqual(r.pedidos, ['me lembra de ligar pro dentista amanhã às três da tarde']);
    assert.deepEqual(r.estados, ['pensando']);
  });

  it('ouvindo → pensando com um pedido sem o nome', () => {
    const r = pronta();
    r.m.ouviu(soNome);
    r.m.falaComecou();
    assert.equal(r.m.estado, 'ouvindo', '"Sim, senhor?" não tira de ouvindo');
    r.m.falaTerminou();
    r.tempo.avancar(SURDO_DEPOIS_DA_FALA_MS);
    r.m.ouviu(semNome('o que eu tenho amanhã?'));
    assert.equal(r.m.estado, 'pensando');
    assert.deepEqual(r.pedidos, ['o que eu tenho amanhã?']);
  });

  it('pensando → falando → dormindo', () => {
    const r = pronta();
    atePensarEFalar(r, 'Amanhã, senhor, há uma tarefa: às 15:00, ligar pro dentista.');
    r.m.falaTerminou();
    assert.equal(r.m.estado, 'dormindo');
    assert.deepEqual(r.estados, ['pensando', 'falando', 'dormindo']);
  });

  it('ouvindo → dormindo depois de 8 s em silêncio', () => {
    const r = pronta();
    r.m.ativar();
    r.tempo.avancar(SILENCIO_OUVINDO_MS - 1);
    assert.equal(r.m.estado, 'ouvindo');
    r.tempo.avancar(1);
    assert.equal(r.m.estado, 'dormindo');
    assert.deepEqual(r.estados, ['ouvindo', 'dormindo']);
  });

  it('alguém falando recomeça a contar os 8 s', () => {
    const r = pronta();
    r.m.ativar();
    r.tempo.avancar(7000);
    r.m.vozNoMicrofone();
    r.tempo.avancar(7000);
    assert.equal(r.m.estado, 'ouvindo');
    r.tempo.avancar(1000);
    assert.equal(r.m.estado, 'dormindo');
  });

  it('os 8 s só contam depois do "Sim, senhor?"', () => {
    const r = pronta();
    r.m.ouviu(soNome);
    r.m.falaComecou();
    r.tempo.avancar(SILENCIO_OUVINDO_MS + 2000); // a fala demorou
    assert.equal(r.m.estado, 'ouvindo');
    r.m.falaTerminou();
    r.tempo.avancar(SILENCIO_OUVINDO_MS - 1);
    assert.equal(r.m.estado, 'ouvindo');
    r.tempo.avancar(1);
    assert.equal(r.m.estado, 'dormindo');
  });
});

describe('máquina da conversa: regras', () => {
  it('sem o nome, em dormindo, é descartado sem mostrar nada', () => {
    const r = pronta();
    r.m.ouviu(semNome('as chaves estão em cima da mesa'));
    assert.equal(r.m.estado, 'dormindo');
    assert.deepEqual([r.ouvidos, r.pedidos, r.estados], [[], [], []]);
  });

  it('resposta terminada em "?" volta a ouvindo, sem exigir o nome', () => {
    const r = pronta();
    atePensarEFalar(r, 'Para que horas, senhor?');
    r.m.falaTerminou();
    assert.equal(r.m.estado, 'ouvindo');
    r.tempo.avancar(SURDO_DEPOIS_DA_FALA_MS);
    r.m.ouviu(semNome('às três da tarde'));
    assert.equal(r.m.estado, 'pensando');
    assert.deepEqual(r.pedidos, ['o que eu tenho amanhã?', 'às três da tarde']);
  });

  it('com a voz desligada (nada é falado), segue direto da resposta', () => {
    const r = pronta();
    r.m.ouviu(comNome('o que tenho hoje?'));
    r.m.resposta('Para hoje, senhor, nada.');
    assert.equal(r.m.estado, 'dormindo');
    r.m.ouviu(comNome('anota estudar'));
    r.m.resposta('Para quando, senhor?');
    assert.equal(r.m.estado, 'ouvindo');
  });

  it('microfone ignorado em pensando e falando, e por 250 ms depois da fala', () => {
    const r = pronta();
    r.m.ouviu(comNome('o que tenho hoje?'));
    assert.equal(r.m.microfoneAberto(), false);
    r.m.ouviu(comNome('apaga tudo')); // a própria voz ou ruído: ignorado
    assert.deepEqual(r.pedidos, ['o que tenho hoje?']);
    r.m.falaComecou();
    r.m.resposta('Para hoje, senhor, estudar NoSQL. Jarvis, anota isso.');
    assert.equal(r.m.microfoneAberto(), false);
    r.m.ouviu(comNome('anota isso')); // ele ouvindo a si mesmo
    r.m.falaTerminou();
    assert.equal(r.m.estado, 'dormindo');
    r.tempo.avancar(SURDO_DEPOIS_DA_FALA_MS - 1);
    assert.equal(r.m.microfoneAberto(), false);
    r.m.ouviu(comNome('anota isso')); // o fim da própria fala, chegando atrasado
    assert.deepEqual(r.pedidos, ['o que tenho hoje?']);
    r.tempo.avancar(1);
    assert.equal(r.m.microfoneAberto(), true);
    r.m.ouviu(comNome('obrigado'));
    assert.deepEqual(r.pedidos, ['o que tenho hoje?', 'obrigado']);
  });

  it('clique/atalho durante a fala interrompe e passa a ouvindo', () => {
    const r = pronta();
    atePensarEFalar(r, 'Para que horas, senhor?');
    r.m.ativar();
    assert.equal(r.m.estado, 'ouvindo');
    assert.equal(r.paradas(), 1);
    assert.equal(r.m.microfoneAberto(), false, 'até a fila confirmar o corte');
    r.m.falaTerminou();
    assert.equal(r.m.estado, 'ouvindo');
    r.tempo.avancar(SURDO_DEPOIS_DA_FALA_MS);
    assert.equal(r.m.microfoneAberto(), true);
    r.tempo.avancar(SILENCIO_OUVINDO_MS);
    assert.equal(r.m.estado, 'dormindo');
  });

  it('clique em pensando, carregando ou mudo não muda nada', () => {
    const r = montar();
    r.m.ativar();
    assert.equal(r.m.estado, 'carregando');
    r.m.vozPronta(true);
    r.m.ouviu(comNome('o que tenho hoje?'));
    r.m.ativar();
    assert.equal(r.m.estado, 'pensando');
    r.m.resposta('Nada, senhor.');
    r.m.mudo(true);
    r.m.ativar();
    assert.equal(r.m.estado, 'mudo');
  });

  for (const frase of ['deixa pra lá', 'Esquece.', 'cancela', 'Ah, deixa para lá', 'esquece isso', 'Cancela, Jarvis.']) {
    it(`"${frase}" em ouvindo encerra sem chamar a IA`, () => {
      const r = pronta();
      r.m.ativar();
      r.m.ouviu(semNome(frase));
      assert.equal(r.m.estado, 'dormindo');
      assert.deepEqual(r.pedidos, []);
    });
  }

  it('"Jarvis, deixa pra lá" numa frase também não chama a IA', () => {
    const r = pronta();
    r.m.ouviu(comNome('deixa pra lá'));
    assert.equal(r.m.estado, 'dormindo');
    assert.deepEqual(r.pedidos, []);
  });

  it('"cancela a reunião" é um pedido, não um cancelamento', () => {
    assert.equal(ehCancelar('cancela a reunião de amanhã'), false);
    assert.equal(ehCancelar('esquece o dentista'), false);
    assert.equal(ehCancelar('Deixa pra lá!'), true);
  });

  it('"parar" em ouvindo volta a dormindo; "parar" na fala não volta a ouvir mesmo com "?"', () => {
    const r = pronta();
    r.m.ativar();
    r.m.parar();
    assert.equal(r.m.estado, 'dormindo');
    atePensarEFalar(r, 'Para que horas, senhor?');
    r.m.parar();
    r.m.falaTerminou();
    assert.equal(r.m.estado, 'dormindo');
  });

  it('lembretes esperam a conversa terminar', () => {
    const r = pronta();
    r.m.ativar();
    r.m.lembrete('Lembrete, senhor: Dentista.');
    assert.deepEqual(r.falas, []);
    r.m.ouviu(semNome('o que tenho hoje?'));
    r.m.lembrete('Lembrete, senhor: Mercado.');
    r.m.falaComecou();
    r.m.resposta('Para que horas, senhor?');
    r.m.falaTerminou(); // volta a ouvindo: a conversa continua
    assert.deepEqual(r.falas, []);
    assert.equal(r.m.lembretesEsperando, 2);
    r.tempo.avancar(SILENCIO_OUVINDO_MS + SURDO_DEPOIS_DA_FALA_MS); // desistiu
    assert.equal(r.m.estado, 'dormindo');
    assert.deepEqual(r.falas, ['Lembrete, senhor: Dentista.', 'Lembrete, senhor: Mercado.']);
    assert.equal(r.m.lembretesEsperando, 0);
  });

  it('lembrete em dormindo, carregando ou mudo é falado na hora', () => {
    const r = montar();
    r.m.lembrete('A');
    r.m.vozPronta(true);
    r.m.lembrete('B');
    r.m.mudo(true);
    r.m.lembrete('C');
    assert.deepEqual(r.falas, ['A', 'B', 'C']);
  });

  it('mudo: estado próprio, microfone ignorado; ao sair volta a dormindo (ou carregando)', () => {
    const r = pronta();
    r.m.ativar();
    r.m.mudo(true);
    assert.equal(r.m.estado, 'mudo');
    assert.equal(r.m.detalhe(), 'microfone silenciado');
    assert.equal(r.m.microfoneAberto(), false);
    r.m.ouviu(comNome('o que tenho hoje?'));
    assert.deepEqual(r.pedidos, []);
    r.tempo.avancar(SILENCIO_OUVINDO_MS * 2);
    assert.equal(r.m.estado, 'mudo', 'o silêncio não tira do mudo');
    r.m.mudo(false);
    assert.equal(r.m.estado, 'dormindo');

    const c = montar();
    c.m.mudo(true);
    c.m.vozPronta(true);
    assert.equal(c.m.estado, 'mudo');
    c.m.mudo(false);
    assert.equal(c.m.estado, 'dormindo');
    const d = montar();
    d.m.mudo(true);
    d.m.mudo(false);
    assert.equal(d.m.estado, 'carregando');
  });

  it('pedido escrito (fala sem pedido falado) em dormindo: falando → dormindo, nunca volta a ouvir', () => {
    const r = pronta();
    r.m.falaComecou();
    assert.equal(r.m.estado, 'falando');
    r.m.resposta('Para que horas, senhor?'); // não era de um pedido falado: ignorada
    r.m.falaTerminou();
    assert.equal(r.m.estado, 'dormindo');
  });
});

describe('máquina da conversa com a fila de falas', () => {
  it('sem fimFala, segue sozinho após a duração do áudio + 2,5 s', async () => {
    mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 0 });
    try {
      const r = pronta();
      const fila = new FilaFalas({
        motor: async () => ({ gerar: async () => ({ wav: Buffer.from('x'), duracaoMs: 1000 }) }),
        enviar: () => undefined,
        velocidade: () => 1,
        aoMudar: (falando) => (falando ? r.m.falaComecou() : r.m.falaTerminou()),
      });
      const girar = async () => {
        for (let i = 0; i < 10; i++) await new Promise((ok) => setImmediate(ok));
      };
      r.m.ouviu(comNome('o que tenho hoje?'));
      fila.falar('Para hoje, senhor, nada.');
      r.m.resposta('Para hoje, senhor, nada.');
      await girar();
      assert.equal(r.m.estado, 'falando');
      mock.timers.tick(1000 + FOLGA_FIM_FALA_MS - 10);
      await girar();
      assert.equal(r.m.estado, 'falando', 'ainda dentro da duração + 2,5 s');
      mock.timers.tick(10);
      await girar();
      assert.equal(r.m.estado, 'dormindo');
    } finally {
      mock.timers.reset();
    }
  });
});
