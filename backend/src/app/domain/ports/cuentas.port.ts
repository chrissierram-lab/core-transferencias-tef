import { Cuenta } from '../entities/cuenta.entity';

export const CUENTAS_PORT = 'CuentasPort';

export interface CuentasPort {
  listarPorCliente(clienteId: number): Promise<Cuenta[]>;
}
