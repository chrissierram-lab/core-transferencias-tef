import { Cuenta } from '../../../domain/entities/cuenta.entity';
import { CuentasPort } from '../../../domain/ports/cuentas.port';

export class ObtenerCuentasService {
  constructor(private readonly cuentasPort: CuentasPort) {}

  ejecutar(clienteId: number): Promise<Cuenta[]> {
    return this.cuentasPort.listarPorCliente(clienteId);
  }
}
