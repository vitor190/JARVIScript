// Cliente da OpenRouter (seção 5.5): um POST /chat/completions por comando, limite de 25 s,
// só modelos grátis, `response_format: json_schema` com recuo lembrado, cotas e bloqueios.
// O `fetch` e o endereço são injetáveis: os testes usam um servidor simulado local.
import { Inject, Injectable } from '@nestjs/common';
import { CotasIa } from './cotas.js';
import type { Bloqueio } from './cotas.js';
import type { MensagemIa } from './promptSistema.js';
import { TIPOS_ACAO } from './validarAcoes.js';

/** Custo zero: só `openrouter/free` ou modelos terminados em `:free`. */
export function modeloGratis(modelo: string): boolean {
  return modelo === 'openrouter/free' || /^[\w.-]+\/[\w.:-]+:free$/.test(modelo);
}

/** Chave de injeção das opções do cliente. */
export const OPCOES_IA = Symbol('OPCOES_IA');

export interface OpcoesIa {
  /** Base da API, sem barra no fim. */
  url: string;
  /** Limite de cada pedido, em ms. */
  tempoLimiteMs: number;
  fetch: typeof globalThis.fetch;
  /** Só no `npm run dev` (OPENROUTER_MODELO do backend/.env): usado no lugar do modelo de Ajustes. */
  modeloFixo?: string | null;
}

export const OPCOES_IA_PADRAO: Readonly<OpcoesIa> = {
  url: 'https://openrouter.ai/api/v1',
  tempoLimiteMs: 25_000,
  fetch: (entrada, init) => globalThis.fetch(entrada, init),
};

export type TipoFalhaIa =
  | 'semChave'
  | 'modelo'
  | 'chave'
  | 'minuto'
  | 'dia'
  | 'tempo'
  | 'rede'
  | 'invalida'
  | 'http';

/** Por que a IA não respondeu. A mensagem nunca contém a chave. */
export class ErroIa extends Error {
  constructor(
    readonly tipo: TipoFalhaIa,
    mensagem: string,
    readonly status?: number,
    readonly ate?: Date,
  ) {
    super(mensagem);
  }
}

/** Esquema da resposta esperada (fala + ações), para `response_format: json_schema`. */
export const ESQUEMA_RESPOSTA = {
  type: 'object',
  properties: {
    fala: { type: 'string' },
    acoes: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          tipo: { type: 'string', enum: [...TIPOS_ACAO] },
          id: { type: ['integer', 'null'] },
          titulo: { type: ['string', 'null'] },
          descricao: { type: ['string', 'null'] },
          data: { type: ['string', 'null'] },
          hora: { type: ['string', 'null'] },
          prioridade: { type: ['string', 'null'], enum: ['baixa', 'normal', 'alta', null] },
          repeticao: { type: ['string', 'null'], enum: ['nenhuma', 'diaria', 'dias_uteis', 'semanal', 'mensal', null] },
          lembreteMin: { type: ['integer', 'null'] },
          minutos: { type: ['integer', 'null'] },
        },
        required: ['tipo', 'id', 'titulo', 'descricao', 'data', 'hora', 'prioridade', 'repeticao', 'lembreteMin', 'minutos'],
        additionalProperties: false,
      },
    },
  },
  required: ['fala', 'acoes'],
  additionalProperties: false,
} as const;

/** Resultado de GET /key. */
export interface InfoChave {
  gratis: boolean | null;
}

interface RespostaHttp {
  status: number;
  texto: string;
}

@Injectable()
export class ClienteOpenRouter {
  constructor(
    @Inject(OPCOES_IA) private readonly opcoes: OpcoesIa,
    @Inject(CotasIa) private readonly cotas: CotasIa,
  ) {}

  /**
   * Pede a resposta à IA e devolve o texto que ela escreveu (ainda por extrair e validar).
   * Gasta um pedido; dois só quando o modelo recusa o formato estruturado pela primeira vez.
   */
  async conversar(chave: string | null, modeloAjustes: string, mensagens: MensagemIa[]): Promise<string> {
    const modelo = this.opcoes.modeloFixo ?? modeloAjustes;
    if (!chave) throw new ErroIa('semChave', 'falta a chave da OpenRouter (cole em Ajustes).');
    // Custo zero: a trava vale aqui também, não só na validação dos ajustes.
    if (!modeloGratis(modelo)) throw new ErroIa('modelo', `o modelo "${modelo}" não é grátis e foi recusado.`);
    const bloqueio = this.cotas.bloqueio();
    if (bloqueio) throw erroDeBloqueio(bloqueio);

    const comSchema = !this.cotas.semSchema(modelo);
    let resposta = await this.enviar(chave, modelo, mensagens, comSchema);
    if (comSchema && (resposta.status === 400 || resposta.status === 404)) {
      // O modelo (ou o provedor) não aceita json_schema: repete uma vez sem e lembra disso.
      this.cotas.lembrarSemSchema(modelo);
      resposta = await this.enviar(chave, modelo, mensagens, false);
    }
    if (resposta.status !== 200) throw this.erroDeStatus(resposta);

    let corpo: unknown;
    try {
      corpo = JSON.parse(resposta.texto);
    } catch {
      throw new ErroIa('invalida', 'a IA mandou uma resposta que não é JSON.');
    }
    const c = corpo as { error?: { message?: unknown }; choices?: { message?: { content?: unknown } }[] };
    if (c?.error) throw new ErroIa('http', 'a OpenRouter devolveu um erro no lugar da resposta.');
    const conteudo = c?.choices?.[0]?.message?.content;
    if (typeof conteudo !== 'string' || !conteudo.trim()) {
      throw new ErroIa('invalida', 'a IA mandou uma resposta vazia.');
    }
    return conteudo;
  }

  /** GET /key: a chave vale? (não gasta pedido do limite diário). */
  async consultarChave(chave: string): Promise<InfoChave> {
    const resposta = await this.http(`${this.opcoes.url}/key`, { method: 'GET', headers: cabecalhos(chave) });
    if (resposta.status !== 200) throw this.erroDeStatus(resposta, false);
    try {
      const corpo = JSON.parse(resposta.texto) as { data?: { is_free_tier?: unknown } };
      const gratis = corpo?.data?.is_free_tier;
      return { gratis: typeof gratis === 'boolean' ? gratis : null };
    } catch {
      return { gratis: null };
    }
  }

  private async enviar(chave: string, modelo: string, mensagens: MensagemIa[], comSchema: boolean): Promise<RespostaHttp> {
    const corpo: Record<string, unknown> = { model: modelo, messages: mensagens, temperature: 0.3 };
    if (comSchema) {
      corpo.response_format = {
        type: 'json_schema',
        json_schema: { name: 'resposta_jarvis', strict: true, schema: ESQUEMA_RESPOSTA },
      };
    }
    // Cada tentativa enviada conta, como na OpenRouter (mesmo as que dão erro).
    this.cotas.registrarPedido();
    return this.http(`${this.opcoes.url}/chat/completions`, {
      method: 'POST',
      headers: { ...cabecalhos(chave), 'content-type': 'application/json' },
      body: JSON.stringify(corpo),
    });
  }

  /** Um pedido HTTP com limite de tempo (que vale também para ler o corpo). */
  private async http(url: string, init: RequestInit): Promise<RespostaHttp> {
    const sinal = AbortSignal.timeout(this.opcoes.tempoLimiteMs);
    try {
      const r = await this.opcoes.fetch(url, { ...init, signal: sinal });
      return { status: r.status, texto: await r.text() };
    } catch (erro) {
      if (sinal.aborted) {
        throw new ErroIa('tempo', `a IA demorou mais de ${Math.round(this.opcoes.tempoLimiteMs / 1000)} s para responder.`);
      }
      void erro; // o erro do fetch pode citar cabeçalhos: não vai para o log
      throw new ErroIa('rede', 'sem conexão com a OpenRouter.');
    }
  }

  private erroDeStatus({ status, texto }: RespostaHttp, conversa = true): ErroIa {
    if (status === 401 || status === 403) {
      return new ErroIa('chave', `a OpenRouter recusou a chave (erro ${status}). Confira em Ajustes.`, status);
    }
    if (status === 429 && conversa) {
      if (texto.toLowerCase().includes('per-day')) {
        this.cotas.bloquearDia();
        return erroDeBloqueio(this.cotas.bloqueio() ?? { motivo: 'dia', ate: new Date() }, status);
      }
      this.cotas.bloquearMinuto();
      return erroDeBloqueio(this.cotas.bloqueio() ?? { motivo: 'minuto', ate: new Date() }, status);
    }
    if (status === 429) return new ErroIa('minuto', 'muitos pedidos seguidos; tente de novo em um minuto.', status);
    return new ErroIa('http', `a OpenRouter respondeu com erro ${status}.`, status);
  }
}

function cabecalhos(chave: string): Record<string, string> {
  return { authorization: `Bearer ${chave}`, 'x-title': 'Jarvis Script' };
}

function horaCurta(d: Date): string {
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function erroDeBloqueio(bloqueio: Bloqueio, status?: number): ErroIa {
  if (bloqueio.motivo === 'dia') {
    return new ErroIa(
      'dia',
      `acabaram os pedidos grátis de hoje na OpenRouter; a IA volta às ${horaCurta(bloqueio.ate)}.`,
      status,
      bloqueio.ate,
    );
  }
  return new ErroIa('minuto', 'limite de pedidos por minuto da IA grátis; volto a usá-la em 1 minuto.', status, bloqueio.ate);
}
