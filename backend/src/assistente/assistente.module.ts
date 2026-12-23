import { Module } from '@nestjs/common';
import { ConfigModule } from '../config/config.module.js';
import { TarefasModule } from '../tarefas/tarefas.module.js';
import { AssistenteService } from './assistente.service.js';

@Module({
  imports: [TarefasModule, ConfigModule],
  providers: [AssistenteService],
  exports: [AssistenteService],
})
export class AssistenteModule {}
