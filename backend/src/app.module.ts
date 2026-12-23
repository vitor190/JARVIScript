import { Module } from '@nestjs/common';
import type { DynamicModule } from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import type { OpcoesIa } from './assistente/openrouter.js';
import type { Banco } from './banco/banco.js';
import { ConfigModule } from './config/config.module.js';
import { ConversaModule } from './conversa/conversa.module.js';
import type { EventosJarvis } from './eventos.js';
import { FiltroErros } from './filtro-erros.js';
import { NucleoModule } from './nucleo.module.js';
import type { Relogio } from './relogio.js';
import { SaudeModule } from './saude/saude.module.js';
import { LembretesModule } from './lembretes/lembretes.module.js';
import { GuardaToken } from './seguranca/guarda-token.js';
import { TOKEN_JARVIS } from './seguranca/token.js';
import { TarefasModule } from './tarefas/tarefas.module.js';
import { GatewayWs, ORIGENS_JARVIS } from './ws/gateway.js';

export interface DependenciasApp {
  token: string;
  origens: string[];
  banco: Banco;
  relogio: Relogio;
  eventos: EventosJarvis;
  opcoesIa: OpcoesIa;
}

@Module({})
export class AppModule {
  /** Monta o módulo raiz com o token desta abertura, as origens da tela, o banco e o relógio. */
  static com({ token, origens, banco, relogio, eventos, opcoesIa }: DependenciasApp): DynamicModule {
    return {
      module: AppModule,
      imports: [NucleoModule.com(banco, relogio, eventos, opcoesIa), SaudeModule, TarefasModule, ConfigModule, LembretesModule, ConversaModule],
      providers: [
        { provide: TOKEN_JARVIS, useValue: token },
        { provide: ORIGENS_JARVIS, useValue: origens },
        GatewayWs,
        { provide: APP_GUARD, useClass: GuardaToken },
        { provide: APP_FILTER, useClass: FiltroErros },
      ],
    };
  }
}
