import { Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import type { CanActivate, ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';
import { CABECALHO_TOKEN, TOKEN_JARVIS, tokenConfere } from './token.js';

/** Guarda global: sem o token desta abertura, a chamada recebe 401. */
@Injectable()
export class GuardaToken implements CanActivate {
  constructor(@Inject(TOKEN_JARVIS) private readonly token: string) {}

  canActivate(contexto: ExecutionContext): boolean {
    const pedido = contexto.switchToHttp().getRequest<Request>();
    if (!tokenConfere(pedido.headers[CABECALHO_TOKEN], this.token)) {
      throw new UnauthorizedException('Token ausente ou inválido.');
    }
    return true;
  }
}
