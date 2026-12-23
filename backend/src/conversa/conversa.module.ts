import { Module } from '@nestjs/common';
import { AssistenteModule } from '../assistente/assistente.module.js';
import { ConversaController } from './conversa.controller.js';

@Module({
  imports: [AssistenteModule],
  controllers: [ConversaController],
})
export class ConversaModule {}
