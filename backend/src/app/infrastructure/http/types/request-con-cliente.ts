import { Cliente } from '../../../domain/entities/cliente.entity';

export interface RequestConCliente {
  headers: Record<string, string | string[] | undefined>;
  cliente?: Cliente;
}

export interface RequestAutenticado extends RequestConCliente {
  cliente: Cliente;
}
