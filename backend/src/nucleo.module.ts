import { Global, Module } from '@nestjs/common';
import type { DynamicModule } from '@nestjs/common';
import { BANCO, Banco } from './banco/banco.js';
import { OPCOES_IA } from './assistente/openrouter.js';
import type { OpcoesIa } from './assistente/openrouter.js';
import { EventosJarvis } from './eventos.js';
import { RELOGIO } from './relogio.js';
import type { Relogio } from './relogio.js';

/** Banco, relógio, eventos e opções do cliente da IA, disponíveis para todos os módulos. */
@Global()
@Module({})
export class NucleoModule {
  static com(banco: Banco, relogio: Relogio, eventos: EventosJarvis, opcoesIa: OpcoesIa): DynamicModule {
    return {
      module: NucleoModule,
      providers: [
        { provide: BANCO, useValue: banco },
        { provide: RELOGIO, useValue: relogio },
        { provide: EventosJarvis, useValue: eventos },
        { provide: OPCOES_IA, useValue: opcoesIa },
      ],
      exports: [BANCO, RELOGIO, EventosJarvis, OPCOES_IA],
    };
  }
}
