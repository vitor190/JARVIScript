import { Module } from '@nestjs/common';
import { TarefasModule } from '../tarefas/tarefas.module.js';
import { LembretesService } from './lembretes.service.js';

@Module({
  imports: [TarefasModule],
  providers: [LembretesService],
  exports: [LembretesService],
})
export class LembretesModule {}
