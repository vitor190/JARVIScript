import { Catch, HttpStatus } from '@nestjs/common';
import type { ArgumentsHost, ExceptionFilter } from '@nestjs/common';
import type { Response } from 'express';
import { ErroRegra } from './tarefas/regras.js';
import { ErroNaoEncontrado } from './tarefas/tarefas.service.js';

/** Transforma erros de regra em 400 e "não encontrado" em 404, com a mensagem em português. */
@Catch(ErroRegra, ErroNaoEncontrado)
export class FiltroErros implements ExceptionFilter {
  catch(erro: ErroRegra | ErroNaoEncontrado, host: ArgumentsHost): void {
    const status = erro instanceof ErroNaoEncontrado ? HttpStatus.NOT_FOUND : HttpStatus.BAD_REQUEST;
    host.switchToHttp().getResponse<Response>().status(status).json({ statusCode: status, message: erro.message });
  }
}
