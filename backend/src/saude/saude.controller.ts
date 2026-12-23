import { Controller, Get } from '@nestjs/common';

export interface RespostaSaude {
  mensagem: string;
}

@Controller('saude')
export class SaudeController {
  @Get()
  verificar(): RespostaSaude {
    return { mensagem: 'Jarvis no ar' };
  }
}
