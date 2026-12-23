import { Module } from '@nestjs/common';
import { AssistenteModule } from '../assistente/assistente.module.js';
import { ConfigModule } from '../config/config.module.js';
import { VozModule } from '../voz/voz.module.js';
import { ConversaController } from './conversa.controller.js';
import { OrquestradorConversa } from './orquestrador.js';

/** Conversa: pedidos escritos (/api/conversa) e a conversa por voz (máquina de estados, Tarefa 09). */
@Module({
  imports: [AssistenteModule, ConfigModule, VozModule],
  controllers: [ConversaController],
  providers: [OrquestradorConversa],
})
export class ConversaModule {}
