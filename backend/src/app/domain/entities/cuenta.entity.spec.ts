import {
  CuentaOrigenNoAutorizadaError,
  MontoInvalidoError,
  SaldoInsuficienteError,
} from '../errors/domain.error';
import { Cuenta } from './cuenta.entity';

describe('Cuenta', () => {
  const crear = (saldo = 10_000) => new Cuenta('100-001', 1, saldo);

  describe('construcción', () => {
    it('crea una cuenta válida y expone su saldo', () => {
      const cuenta = crear(5_000);
      expect(cuenta.numero).toBe('100-001');
      expect(cuenta.clienteId).toBe(1);
      expect(cuenta.saldo()).toBe(5_000);
    });

    it('acepta saldo 0', () => {
      expect(crear(0).saldo()).toBe(0);
    });

    it.each([
      ['negativo', -1],
      ['decimal', 10.5],
      ['NaN', NaN],
      ['Infinity', Infinity],
      ['fuera del rango seguro', Number.MAX_SAFE_INTEGER + 1],
    ])('rechaza saldo %s', (_, saldo) => {
      expect(() => crear(saldo)).toThrow(
        'El saldo debe ser un entero seguro no negativo',
      );
    });
  });

  describe('asegurarTitularidad', () => {
    it('pasa si el cliente es el titular', () => {
      expect(() => crear().asegurarTitularidad(1)).not.toThrow();
    });

    it('lanza CuentaOrigenNoAutorizadaError si es de otro cliente', () => {
      try {
        crear().asegurarTitularidad(2);
        throw new Error('debió lanzar');
      } catch (e) {
        expect(e).toBeInstanceOf(CuentaOrigenNoAutorizadaError);
        expect((e as CuentaOrigenNoAutorizadaError).httpStatus).toBe(403);
        expect((e as CuentaOrigenNoAutorizadaError).codigo).toBe(
          'CUENTA_ORIGEN_NO_AUTORIZADA',
        );
      }
    });
  });

  describe('debitar', () => {
    it('descuenta cuando hay saldo suficiente', () => {
      const cuenta = crear(10_000);
      cuenta.debitar(3_000);
      expect(cuenta.saldo()).toBe(7_000);
    });

    it('permite dejar el saldo en 0', () => {
      const cuenta = crear(1_000);
      cuenta.debitar(1_000);
      expect(cuenta.saldo()).toBe(0);
    });

    it('lanza SaldoInsuficienteError si el monto supera el saldo y no modifica el saldo', () => {
      const cuenta = crear(1_000);
      try {
        cuenta.debitar(1_001);
        throw new Error('debió lanzar');
      } catch (e) {
        expect(e).toBeInstanceOf(SaldoInsuficienteError);
        expect((e as SaldoInsuficienteError).httpStatus).toBe(422);
        expect((e as SaldoInsuficienteError).codigo).toBe('SALDO_INSUFICIENTE');
      }
      expect(cuenta.saldo()).toBe(1_000);
    });

    it.each([0, -5, 10.5, NaN, Infinity, 1_000_001])(
      'lanza MontoInvalidoError con monto %p',
      (monto) => {
        const cuenta = crear(5_000_000);
        expect(() => cuenta.debitar(monto)).toThrow(MontoInvalidoError);
        expect(cuenta.saldo()).toBe(5_000_000);
      },
    );
  });

  describe('acreditar', () => {
    it('incrementa el saldo', () => {
      const cuenta = crear(1_000);
      cuenta.acreditar(500);
      expect(cuenta.saldo()).toBe(1_500);
    });

    it.each([0, -5, 10.5, NaN, Infinity, 1_000_001])(
      'lanza MontoInvalidoError con monto %p',
      (monto) => {
        const cuenta = crear(1_000);
        expect(() => cuenta.acreditar(monto)).toThrow(MontoInvalidoError);
        expect(cuenta.saldo()).toBe(1_000);
      },
    );
  });
});
