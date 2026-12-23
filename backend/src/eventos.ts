import { EventEmitter } from 'node:events';
import type { Tarefa } from '../../shared/tipos.js';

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
 */
export interface MapaEventos {
  tarefas: [];
  config: [];
  lembrete: [AvisoLembrete];
}

export class EventosJarvis extends EventEmitter<MapaEventos> {}
