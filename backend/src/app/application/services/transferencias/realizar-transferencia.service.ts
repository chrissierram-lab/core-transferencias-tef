import { Transferencia } from '../../../domain/entities/transferencia.entity';
import { IdempotencyKeyInvalidaError } from '../../../domain/errors/domain.error';
import {
  EjecutarTransferenciaCommand,
  TransferenciasPort,
} from '../../../domain/ports/transferencias.port';

export class RealizarTransferenciaService {
  constructor(private readonly transferenciasPort: TransferenciasPort) {}

  async ejecutar(command: EjecutarTransferenciaCommand): Promise<Transferencia> {
    Transferencia.validarCuentas(command.cuentaOrigen, command.cuentaDestino);
    Transferencia.validarMonto(command.monto);
    if ((command.idempotencyKey?.trim().length ?? 0) > 100) {
      throw new IdempotencyKeyInvalidaError();
    }

    return await this.transferenciasPort.ejecutarTransferenciaAtomica({
      ...command,
      cuentaOrigen: command.cuentaOrigen.trim(),
      cuentaDestino: command.cuentaDestino.trim(),
    });
  }
}
