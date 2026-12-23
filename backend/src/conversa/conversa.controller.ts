import { Body, Controller, Delete, Get, Inject, Post } from '@nestjs/common';
import type { Mensagem, RespostaConversa } from '../../../shared/tipos.js';
import { AssistenteService } from '../assistente/assistente.service.js';
import { ErroRegra } from '../tarefas/regras.js';

/** GET histórico, POST pedido digitado ({ texto }), DELETE limpa a conversa (seção 5.2). */
@Controller('conversa')
export class ConversaController {
  constructor(@Inject(AssistenteService) private readonly assistente: AssistenteService) {}

  @Get()
  historico(): Mensagem[] {
    return this.assistente.historico();
  }

  @Post()
  async pedir(@Body() corpo: unknown): Promise<RespostaConversa> {
    if (typeof corpo !== 'object' || corpo === null || Array.isArray(corpo)) {
      throw new ErroRegra('Envie um objeto JSON com o campo "texto".');
    }
    const extras = Object.keys(corpo).filter((c) => c !== 'texto');
    if (extras.length > 0) throw new ErroRegra(`Campo desconhecido: "${extras[0]}". Envie só "texto".`);
    return this.assistente.pedir((corpo as { texto?: unknown }).texto);
  }

  @Delete()
  limpar(): { apagadas: number } {
    return this.assistente.limpar();
  }
}
