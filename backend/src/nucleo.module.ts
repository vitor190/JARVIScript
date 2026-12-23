import { Global, Module } from '@nestjs/common';
import type { DynamicModule } from '@nestjs/common';
import { BANCO, Banco } from './banco/banco.js';
import { EventosJarvis } from './eventos.js';
import { RELOGIO } from './relogio.js';
import type { Relogio } from './relogio.js';

/** Banco, relógio e eventos, disponíveis para todos os módulos. */
@Global()
@Module({})
export class NucleoModule {
  static com(banco: Banco, relogio: Relogio, eventos: EventosJarvis): DynamicModule {
    return {
      module: NucleoModule,
      providers: [
        { provide: BANCO, useValue: banco },
        { provide: RELOGIO, useValue: relogio },
        { provide: EventosJarvis, useValue: eventos },
      ],
      exports: [BANCO, RELOGIO, EventosJarvis],
    };
  }
}
