import { Transferencia } from '../entities/transferencia.entity';

export const TRANSFERENCIAS_PORT = 'TransferenciasPort';

export interface EjecutarTransferenciaCommand {
  clienteAutenticadoId: number;
  cuentaOrigen: string;
  cuentaDestino: string;
  monto: number;
  idempotencyKey?: string;
}

export interface TransferenciasPort {
  ejecutarTransferenciaAtomica(
    command: EjecutarTransferenciaCommand,
  ): Promise<Transferencia>;
}
