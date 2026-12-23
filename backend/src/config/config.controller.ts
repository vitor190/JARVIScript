import { Body, Controller, Get, HttpCode, Inject, Patch, Post } from '@nestjs/common';
import type { RespostaConfig, ResultadoTesteChave } from '../../../shared/tipos.js';
import { ChaveIa } from '../assistente/chave.js';
import { ClienteOpenRouter, ErroIa } from '../assistente/openrouter.js';
import { ConfigService } from './config.service.js';

@Controller('config')
export class ConfigController {
  constructor(
    @Inject(ConfigService) private readonly config: ConfigService,
    @Inject(ChaveIa) private readonly chave: ChaveIa,
    @Inject(ClienteOpenRouter) private readonly cliente: ClienteOpenRouter,
  ) {}

  @Get()
  ler(): RespostaConfig {
    return this.config.resposta();
  }

  @Patch()
  alterar(@Body() corpo: unknown): RespostaConfig {
    return this.config.alterar(corpo);
  }

  /** Confere a chave guardada com GET https://openrouter.ai/api/v1/key (não gasta pedido do dia). */
  @Post('testar-chave')
  @HttpCode(200)
  async testarChave(): Promise<ResultadoTesteChave> {
    const chave = this.chave.obter();
    if (!chave) return { ok: false, mensagem: 'Nenhuma chave guardada. Cole a chave da OpenRouter e salve.' };
    try {
      const info = await this.cliente.consultarChave(chave);
      const plano =
        info.gratis === true ? ' Conta no plano grátis: até 50 pedidos por dia.' : info.gratis === false ? ' A conta tem créditos comprados, mas o Jarvis só usa modelos grátis.' : '';
      return { ok: true, mensagem: `Chave aceita pela OpenRouter.${plano}` };
    } catch (erro) {
      const motivo = erro instanceof ErroIa ? erro.message : 'erro inesperado.';
      return { ok: false, mensagem: `A chave não funcionou: ${motivo}` };
    }
  }
}
