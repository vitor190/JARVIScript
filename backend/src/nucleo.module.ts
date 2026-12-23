import { Global, Module } from '@nestjs/common';
import type { DynamicModule } from '@nestjs/common';
import { BANCO, Banco } from './banco/banco.js';
import { OPCOES_IA } from './assistente/openrouter.js';
import type { OpcoesIa } from './assistente/openrouter.js';
import { EventosJarvis } from './eventos.js';
import { PASTA_MODELOS } from './voz/caminhosModelos.js';
import { RELOGIO } from './relogio.js';
import type { Relogio } from './relogio.js';

/** Banco, relógio, eventos, opções do cliente da IA e pasta dos modelos de voz, disponíveis para todos os módulos. */
@Global()
@Module({})
export class NucleoModule {
  static com(banco: Banco, relogio: Relogio, eventos: EventosJarvis, opcoesIa: OpcoesIa, pastaModelos: string | null): DynamicModule {
    return {
      module: NucleoModule,
      providers: [
        { provide: BANCO, useValue: banco },
        { provide: RELOGIO, useValue: relogio },
        { provide: EventosJarvis, useValue: eventos },
        { provide: OPCOES_IA, useValue: opcoesIa },
        { provide: PASTA_MODELOS, useValue: pastaModelos },
      ],
      exports: [BANCO, RELOGIO, EventosJarvis, OPCOES_IA, PASTA_MODELOS],
    };
  }
}
