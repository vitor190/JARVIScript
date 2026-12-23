import { EventEmitter } from 'node:events';
import type { EventoServidor, FonteResposta, MensagemJanela, Tarefa } from '../../shared/tipos.js';

/** Lembretes que acabaram de vencer, já marcados com `lembradoEm`. */
export interface AvisoLembrete {
  tarefas: Tarefa[];
  /** true no aviso único dos lembretes que venceram com o computador desligado. */
  perdidos: boolean;
  /** Título e corpo prontos para a notificação e para o aviso na tela. */
  titulo: string;
  corpo: string;
}

/**
 * Eventos internos do backend. `tarefas` e `config` avisam que os dados mudaram (o GatewayWs repassa às janelas).
 * `lembrete` vai ao processo principal (notificação do Windows) e às janelas como `aviso`.
 * `resposta` é o que o Jarvis respondeu a um pedido, com a fonte (`ia`, `local` ou `sistema`).
 * `aviso` é um texto curto para a tela (ex.: "Respondi sem IA: …"), nunca falado.
 */
export interface MapaEventos {
  tarefas: [];
  config: [];
  lembrete: [AvisoLembrete];
  resposta: [{ texto: string; fonte: FonteResposta }];
  aviso: [string];
  /** Mande este evento às janelas pelo /ws (voz: `audio`, `falaSistema`, `pararAudio`, `estado`). */
  janelas: [EventoServidor];
  /** Mensagem JSON que chegou de uma janela pelo /ws (`parar`, `fimFala`, `ativar`, `mudo`, `erroMic`). */
  daJanela: [MensagemJanela];
  /** Quadro binário do microfone que chegou de uma janela (PCM 16 bits, mono, 16 kHz). */
  audioJanela: [Buffer];
  /** Uma janela abriu o /ws (para mandar o estado atual e a saudação ao abrir). */
  janelaConectou: [];
  /** A voz terminou de carregar: true = voz própria (Piper); false = a janela fala com a voz do Windows. */
  vozCarregada: [boolean];
  /** A fila de falas começou (true) ou terminou (false) de falar. */
  falaFila: [boolean];
}

export class EventosJarvis extends EventEmitter<MapaEventos> {}
