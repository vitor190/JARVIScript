import { EventEmitter } from 'node:events';

/** Eventos internos do backend. `tarefas` e `config` avisam que os dados mudaram (o GatewayWs repassa às janelas). */
export interface MapaEventos {
  tarefas: [];
  config: [];
}

export class EventosJarvis extends EventEmitter<MapaEventos> {}
