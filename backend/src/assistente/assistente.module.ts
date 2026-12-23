import { Module } from '@nestjs/common';
import { ConfigModule } from '../config/config.module.js';
import { TarefasModule } from '../tarefas/tarefas.module.js';
import { AssistenteService } from './assistente.service.js';
import { IaModule } from './ia.module.js';

@Module({
  imports: [TarefasModule, ConfigModule, IaModule],
  providers: [AssistenteService],
  exports: [AssistenteService],
})
export class AssistenteModule {}
