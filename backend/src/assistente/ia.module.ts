import { Module } from '@nestjs/common';
import { ChaveIa } from './chave.js';
import { CotasIa } from './cotas.js';
import { ClienteOpenRouter } from './openrouter.js';

/** Chave (na memória), cotas e cliente da OpenRouter. As opções (OPCOES_IA) vêm do NucleoModule. */
@Module({
  providers: [ChaveIa, CotasIa, ClienteOpenRouter],
  exports: [ChaveIa, CotasIa, ClienteOpenRouter],
})
export class IaModule {}
