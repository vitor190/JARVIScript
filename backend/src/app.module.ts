import { Module } from '@nestjs/common';
import type { DynamicModule } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { SaudeModule } from './saude/saude.module.js';
import { GuardaToken } from './seguranca/guarda-token.js';
import { TOKEN_JARVIS } from './seguranca/token.js';

@Module({})
export class AppModule {
  /** Monta o módulo raiz com o token desta abertura. */
  static com(token: string): DynamicModule {
    return {
      module: AppModule,
      imports: [SaudeModule],
      providers: [
        { provide: TOKEN_JARVIS, useValue: token },
        { provide: APP_GUARD, useClass: GuardaToken },
      ],
    };
  }
}
