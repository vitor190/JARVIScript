// Relógio injetável: o serviço nunca chama `new Date()` direto, para os testes controlarem o tempo.

/** Chave de injeção do relógio. */
export const RELOGIO = Symbol('RELOGIO');

export interface Relogio {
  agora(): Date;
}

export const relogioDoSistema: Relogio = { agora: () => new Date() };

/** Relógio parado num instante, que só anda quando mandado. Usado nos testes. */
export class RelogioControlavel implements Relogio {
  private instante: Date;

  constructor(inicio: Date | string) {
    this.instante = new Date(inicio);
  }

  agora(): Date {
    return new Date(this.instante);
  }

  definir(instante: Date | string): void {
    this.instante = new Date(instante);
  }

  avancarMinutos(minutos: number): void {
    this.instante = new Date(this.instante.getTime() + minutos * 60_000);
  }
}
