import {
  CanActivate,
  ExecutionContext,
  Inject,
  Injectable,
} from '@nestjs/common';
import { NoAutorizadoError } from '../../../domain/errors/domain.error';
import {
  CLIENTES_PORT,
  ClientesPort,
} from '../../../domain/ports/clientes.port';
import { RequestConCliente } from '../types/request-con-cliente';

@Injectable()
export class BearerTokenGuard implements CanActivate {
  constructor(
    @Inject(CLIENTES_PORT) private readonly clientesPort: ClientesPort,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<RequestConCliente>();
    const header = request.headers['authorization'];
    const valor = Array.isArray(header) ? header[0] : header;

    const match =
      typeof valor === 'string' ? /^Bearer\s+(\S+)$/i.exec(valor.trim()) : null;
    if (!match) {
      throw new NoAutorizadoError();
    }

    const cliente = await this.clientesPort.buscarPorToken(match[1]);
    if (!cliente) {
      throw new NoAutorizadoError();
    }

    request.cliente = cliente;
    return true;
  }
}
