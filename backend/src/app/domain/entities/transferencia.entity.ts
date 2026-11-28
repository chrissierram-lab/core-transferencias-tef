import {
  CuentaInvalidaError,
  CuentasIgualesError,
  MontoInvalidoError,
} from '../errors/domain.error';

export const MONTO_MAXIMO_TRANSFERENCIA = 1_000_000;

export class Transferencia {
  constructor(
    readonly id: string,
    readonly cuentaOrigen: string,
    readonly cuentaDestino: string,
    readonly monto: number,
    readonly creadaEn: Date,
    readonly idempotencyKey: string | null,
  ) {}

  static validarMonto(monto: number): void {
    if (
      !(
        typeof monto === 'number' &&
        Number.isInteger(monto) &&
        Number.isSafeInteger(monto) &&
        monto > 0 &&
        monto <= MONTO_MAXIMO_TRANSFERENCIA
      )
    ) {
      throw new MontoInvalidoError();
    }
  }

  static validarCuentas(cuentaOrigen: string, cuentaDestino: string): void {
    if (
      typeof cuentaOrigen !== 'string' ||
      typeof cuentaDestino !== 'string' ||
      cuentaOrigen.trim() === '' ||
      cuentaDestino.trim() === ''
    ) {
      throw new CuentaInvalidaError();
    }
    if (cuentaOrigen.trim() === cuentaDestino.trim()) {
      throw new CuentasIgualesError();
    }
  }

  static crear(params: {
    id: string;
    cuentaOrigen: string;
    cuentaDestino: string;
    monto: number;
    creadaEn?: Date;
    idempotencyKey?: string | null;
  }): Transferencia {
    Transferencia.validarCuentas(params.cuentaOrigen, params.cuentaDestino);
    Transferencia.validarMonto(params.monto);
    return new Transferencia(
      params.id,
      params.cuentaOrigen.trim(),
      params.cuentaDestino.trim(),
      params.monto,
      params.creadaEn ?? new Date(),
      params.idempotencyKey ?? null,
    );
  }
}
