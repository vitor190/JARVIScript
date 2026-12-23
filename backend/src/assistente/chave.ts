// Chave da OpenRouter: chega do processo principal do Electron (que a guarda com safeStorage)
// e fica só na memória deste processo. Nunca vai para o banco, para o log nem para a tela.
import { Inject, Injectable } from '@nestjs/common';
import { EventosJarvis } from '../eventos.js';

@Injectable()
export class ChaveIa {
  private chave: string | null = null;

  constructor(@Inject(EventosJarvis) private readonly eventos: EventosJarvis) {}

  get tem(): boolean {
    return this.chave !== null;
  }

  obter(): string | null {
    return this.chave;
  }

  /** Troca (ou apaga, com null) a chave e avisa a tela que `temChave` mudou. */
  definir(chave: string | null): void {
    const nova = typeof chave === 'string' && chave.trim() ? chave.trim() : null;
    if (nova === this.chave) return;
    this.chave = nova;
    this.eventos.emit('config');
  }

  /** Nunca imprime a chave, nem sem querer (console.log, JSON.stringify). */
  toJSON(): string {
    return '[chave oculta]';
  }
}
