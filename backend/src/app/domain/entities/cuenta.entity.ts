import {
  CuentaOrigenNoAutorizadaError,
  SaldoInsuficienteError,
} from '../errors/domain.error';
import { Transferencia } from './transferencia.entity';

export class Cuenta {
  constructor(
    readonly numero: string,
    readonly clienteId: number,
    private _saldo: number,
  ) {
    if (!Number.isSafeInteger(_saldo) || _saldo < 0) {
      throw new Error('El saldo debe ser un entero seguro no negativo');
    }
  }

  saldo(): number {
    return this._saldo;
  }

  perteneceACliente(clienteId: number): boolean {
    return this.clienteId === clienteId;
  }

  asegurarTitularidad(clienteId: number): void {
    if (!this.perteneceACliente(clienteId)) {
      throw new CuentaOrigenNoAutorizadaError();
    }
  }

  debitar(monto: number): void {
    Transferencia.validarMonto(monto);
    if (this._saldo < monto) {
      throw new SaldoInsuficienteError();
    }
    this._saldo -= monto;
  }

  acreditar(monto: number): void {
    Transferencia.validarMonto(monto);
    this._saldo += monto;
  }
}
