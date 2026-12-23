import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { setTimeout as esperar } from 'node:timers/promises';
import { FilaFalas } from '../src/voz/filaFalas.js';
import type { AudioGerado, EventoFala, Sintetizador } from '../src/voz/filaFalas.js';

/** Sintetizador falso: cada frase leva `demoraMs` para "gerar" e dura `duracaoMs`. Registra o que gerou e quando. */
function sintetizadorFalso(demoraMs = 30, duracaoMs = 100) {
  const geradas: { frase: string; fim: number }[] = [];
  const motor: Sintetizador = {
    async gerar(frase: string): Promise<AudioGerado> {
      await esperar(demoraMs);
      geradas.push({ frase, fim: Date.now() });
      return { wav: Buffer.from(`wav:${frase}`), duracaoMs };
    },
  };
  return { motor, geradas };
}

function montar(motor: Sintetizador | null, folgaMs = 50) {
  const eventos: (EventoFala & { em: number })[] = [];
  const mudancas: boolean[] = [];
  const fila = new FilaFalas({
    motor: async () => motor,
    enviar: (e) => eventos.push({ ...e, em: Date.now() }),
    velocidade: () => 1.25,
    aoMudar: (f) => mudancas.push(f),
    folgaMs,
    msPorCaractereSistema: 1,
  });
  return { fila, eventos, mudancas };
}

async function ate(condicao: () => boolean, limiteMs = 3000): Promise<void> {
  const inicio = Date.now();
  while (!condicao()) {
    if (Date.now() - inicio > limiteMs) throw new Error('tempo esgotado esperando a condição');
    await esperar(5);
  }
}

type ComHora = { em?: number };
const audios = (eventos: (EventoFala & ComHora)[]) =>
  eventos.filter((e): e is Extract<EventoFala, { tipo: 'audio' }> & ComHora => e.tipo === 'audio');

describe('fila de falas', () => {
  it('manda a primeira frase antes de a segunda ficar pronta; marca a última', async () => {
    const { motor, geradas } = sintetizadorFalso(40);
    const { fila, eventos } = montar(motor);
    const id = fila.falar('Anotado, senhor. Dentista amanhã às 15:00. Quer que eu avise antes?');
    assert.equal(typeof id, 'number');
    await ate(() => audios(eventos).length === 3);

    const [a, b, c] = audios(eventos);
    assert.equal(Buffer.from(a!.wav, 'base64').toString(), 'wav:Anotado, senhor.');
    assert.equal(Buffer.from(b!.wav, 'base64').toString(), 'wav:Dentista amanhã às 15 horas.');
    assert.deepEqual([a!.ultimo, b!.ultimo, c!.ultimo], [false, false, true]);
    assert.ok([a, b, c].every((e) => e!.fala === id));
    // A primeira frase saiu antes de a segunda terminar de ser gerada.
    assert.ok(a!.em! < geradas[1]!.fim, 'a primeira frase deveria sair antes da segunda ficar pronta');
    fila.parar();
  });

  it('espera o fimFala da janela antes da próxima fala', async () => {
    const { motor } = sintetizadorFalso(5, 10_000);
    const { fila, eventos } = montar(motor);
    const primeira = fila.falar('Primeira fala completa.')!;
    const segunda = fila.falar('Segunda fala completa.')!;
    await ate(() => audios(eventos).length === 1);
    await esperar(100);
    assert.equal(audios(eventos).length, 1, 'a segunda não pode sair enquanto a primeira toca');
    fila.fimFala(segunda); // fim de outra fala não conta
    await esperar(50);
    assert.equal(audios(eventos).length, 1);
    fila.fimFala(primeira);
    await ate(() => audios(eventos).length === 2);
    assert.equal((audios(eventos)[1] as Extract<EventoFala, { tipo: 'audio' }>).fala, segunda);
    fila.parar();
  });

  it('sem fimFala, segue sozinha após a duração do áudio + a folga', async () => {
    const { motor } = sintetizadorFalso(5, 120);
    const { fila, eventos, mudancas } = montar(motor, 80);
    fila.falar('Primeira fala completa.');
    fila.falar('Segunda fala completa.');
    await ate(() => audios(eventos).length === 2);
    const [a, b] = audios(eventos);
    const intervalo = b!.em! - a!.em!;
    assert.ok(intervalo >= 190, `esperou só ${intervalo} ms (áudio 120 + folga 80)`);
    await ate(() => !fila.falando);
    assert.deepEqual(mudancas, [true, false]);
  });

  it('parar esvazia a fila, descarta o que estava sendo gerado e manda pararAudio', async () => {
    const { motor, geradas } = sintetizadorFalso(60);
    const { fila, eventos } = montar(motor);
    fila.falar('Uma frase bem comprida. Outra frase bem comprida. Mais uma frase comprida.');
    fila.falar('Esta nunca deveria tocar.');
    await ate(() => audios(eventos).length === 1);
    fila.parar();
    assert.equal(eventos.at(-1)!.tipo, 'pararAudio');
    await esperar(300);
    assert.equal(audios(eventos).length, 1, 'nada mais pode sair depois de parar');
    assert.ok(!geradas.some((g) => g.frase.startsWith('Esta nunca')));
    await ate(() => !fila.falando);

    // Depois de parar, a fila volta a funcionar.
    fila.falar('De novo, senhor.');
    await ate(() => audios(eventos).length === 2);
    fila.parar();
  });

  it('sem a voz própria, manda o texto limpo em falaSistema com a velocidade', async () => {
    const { fila, eventos } = montar(null);
    const id = fila.falar('**Pronto**, senhor! Às 15:30 🎉')!;
    await ate(() => eventos.length === 1);
    assert.deepEqual(
      { ...eventos[0], em: 0 },
      { tipo: 'falaSistema', fala: id, texto: 'Pronto, senhor! Às 15 e 30.', velocidade: 1.25, em: 0 },
    );
    fila.fimFala(id);
    await ate(() => !fila.falando);
  });

  it('se a voz própria falhar no meio, o resto vai para a voz do Windows', async () => {
    let n = 0;
    const motor: Sintetizador = {
      async gerar(frase) {
        if (++n === 2) throw new Error('falhou');
        return { wav: Buffer.from(frase), duracaoMs: 10 };
      },
    };
    const { fila, eventos } = montar(motor);
    fila.falar('Primeira frase aqui. Segunda frase aqui. Terceira frase aqui.');
    await ate(() => eventos.length === 2);
    assert.equal(eventos[0]!.tipo, 'audio');
    assert.equal(eventos[1]!.tipo, 'falaSistema');
    assert.equal((eventos[1] as Extract<EventoFala, { tipo: 'falaSistema' }>).texto, 'Segunda frase aqui. Terceira frase aqui.');
    fila.parar();
  });

  it('texto sem nada para falar não entra na fila', () => {
    const { fila, eventos } = montar(null);
    assert.equal(fila.falar('  🎉 **  '), null);
    assert.equal(fila.falando, false);
    assert.equal(eventos.length, 0);
  });

  it('"primeiro" fura a fila (saudação antes dos lembretes que esperavam)', async () => {
    const { motor } = sintetizadorFalso(5, 10);
    let liberar!: () => void;
    const pronto = new Promise<void>((r) => (liberar = r));
    const eventos: EventoFala[] = [];
    const fila = new FilaFalas({
      liberada: () => pronto,
      motor: async () => motor,
      enviar: (e) => eventos.push(e),
      velocidade: () => 1,
      folgaMs: 10,
    });
    fila.falar('Lembrete, senhor: dentista.');
    fila.falar('Lembrete, senhor: mercado.');
    fila.falar('Boa tarde, senhor.', true);
    liberar();
    await ate(() => audios(eventos).length === 3);
    const textos = audios(eventos).map((e) => Buffer.from((e as Extract<EventoFala, { tipo: 'audio' }>).wav, 'base64').toString());
    assert.deepEqual(textos, ['wav:Boa tarde, senhor.', 'wav:Lembrete, senhor: dentista.', 'wav:Lembrete, senhor: mercado.']);
    fila.parar();
  });
});
