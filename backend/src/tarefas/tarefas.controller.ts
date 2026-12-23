import { Body, Controller, Delete, Get, HttpCode, Inject, Param, Patch, Post, Query } from '@nestjs/common';
import { dataValida } from '../../../shared/datas.js';
import type { Tarefa } from '../../../shared/tipos.js';
import { ErroRegra } from './regras.js';
import { TarefasService } from './tarefas.service.js';
import type { ResultadoConclusao } from './tarefas.service.js';

function lerId(texto: string): number {
  const id = Number(texto);
  if (!/^\d+$/.test(texto) || !Number.isSafeInteger(id) || id < 1) {
    throw new ErroRegra(`Id de tarefa inválido: "${texto}". Use um número inteiro positivo.`);
  }
  return id;
}

function lerDataFiltro(nome: string, valor: unknown): string | undefined {
  if (valor === undefined || valor === '') return undefined;
  if (!dataValida(valor)) {
    throw new ErroRegra(`Filtro "${nome}" inválido: ${JSON.stringify(valor)}. Use uma data AAAA-MM-DD que exista.`);
  }
  return valor;
}

@Controller('tarefas')
export class TarefasController {
  constructor(@Inject(TarefasService) private readonly tarefas: TarefasService) {}

  @Get()
  listar(@Query('de') de?: unknown, @Query('ate') ate?: unknown): Tarefa[] {
    const inicio = lerDataFiltro('de', de);
    const fim = lerDataFiltro('ate', ate);
    if (inicio && fim && inicio > fim) {
      throw new ErroRegra('O filtro "de" precisa ser anterior ou igual a "ate".');
    }
    return this.tarefas.listar(inicio, fim);
  }

  @Post()
  criar(@Body() corpo: unknown): Tarefa {
    return this.tarefas.criar(corpo);
  }

  // Antes de ":id" para "desfazer" não ser lido como id.
  @Post('desfazer')
  @HttpCode(200)
  desfazer(): Tarefa {
    return this.tarefas.desfazer();
  }

  @Get(':id')
  obter(@Param('id') id: string): Tarefa {
    return this.tarefas.obter(lerId(id));
  }

  @Patch(':id')
  alterar(@Param('id') id: string, @Body() corpo: unknown): Tarefa {
    return this.tarefas.alterar(lerId(id), corpo);
  }

  @Post(':id/concluir')
  @HttpCode(200)
  concluir(@Param('id') id: string): ResultadoConclusao {
    return this.tarefas.concluir(lerId(id));
  }

  @Post(':id/reabrir')
  @HttpCode(200)
  reabrir(@Param('id') id: string): Tarefa {
    return this.tarefas.reabrir(lerId(id));
  }

  @Delete(':id')
  excluir(@Param('id') id: string): Tarefa {
    return this.tarefas.excluir(lerId(id));
  }
}
