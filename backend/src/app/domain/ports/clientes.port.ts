import { Cliente } from '../entities/cliente.entity';

export const CLIENTES_PORT = 'ClientesPort';

export interface ClientesPort {
  buscarPorToken(token: string): Promise<Cliente | null>;
}
