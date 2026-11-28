import {
  CuentaInvalidaError,
  CuentasIgualesError,
  MontoInvalidoError,
} from '../errors/domain.error';
import { Transferencia } from './transferencia.entity';

const crear = (overrides: Partial<Parameters<typeof Transferencia.crear>[0]> = {}) =>
  Transferencia.crear({
    id: 'tx-1',
    cuentaOrigen: '100-001',
    cuentaDestino: '200-001',
    monto: 1_000,
    ...overrides,
  });

describe('Transferencia', () => {
  describe('crear', () => {
    it.each([1, 1_000_000])('acepta el monto límite %p', (monto) => {
      expect(crear({ monto }).monto).toBe(monto);
    });

    it('hace trim de las cuentas y aplica valores por defecto', () => {
      const t = crear({ cuentaOrigen: ' 100-001 ', cuentaDestino: '  200-001' });
      expect(t.cuentaOrigen).toBe('100-001');
      expect(t.cuentaDestino).toBe('200-001');
      expect(t.idempotencyKey).toBeNull();
      expect(t.creadaEn).toBeInstanceOf(Date);
    });

    it('conserva idempotencyKey y creadaEn cuando se entregan', () => {
      const fecha = new Date('2026-01-01T00:00:00Z');
      const t = crear({ idempotencyKey: 'abc', creadaEn: fecha });
      expect(t.idempotencyKey).toBe('abc');
      expect(t.creadaEn).toBe(fecha);
    });

    it.each([
      ['cero', 0],
      ['negativo', -500],
      ['decimal', 1000.5],
      ['NaN', NaN],
      ['Infinity', Infinity],
      ['superior al máximo', 1_000_001],
    ])('lanza MontoInvalidoError con monto %s', (_, monto) => {
      try {
        crear({ monto });
        throw new Error('debió lanzar');
      } catch (e) {
        expect(e).toBeInstanceOf(MontoInvalidoError);
        expect((e as MontoInvalidoError).httpStatus).toBe(400);
        expect((e as MontoInvalidoError).codigo).toBe('MONTO_INVALIDO');
      }
    });

    it.each([
      ['100-001', '100-001'],
      ['100-001', ' 100-001 '],
    ])('lanza CuentasIgualesError con %p y %p', (cuentaOrigen, cuentaDestino) => {
      try {
        crear({ cuentaOrigen, cuentaDestino });
        throw new Error('debió lanzar');
      } catch (e) {
        expect(e).toBeInstanceOf(CuentasIgualesError);
        expect((e as CuentasIgualesError).httpStatus).toBe(400);
        expect((e as CuentasIgualesError).codigo).toBe('CUENTAS_IGUALES');
      }
    });

    it.each([
      ['origen vacía', { cuentaOrigen: '' }],
      ['origen en blanco', { cuentaOrigen: '   ' }],
      ['destino vacía', { cuentaDestino: '' }],
      ['destino en blanco', { cuentaDestino: '   ' }],
    ])('lanza CuentaInvalidaError (no MontoInvalidoError) si la cuenta de %s', (_, overrides) => {
      try {
        crear(overrides);
        throw new Error('debió lanzar');
      } catch (e) {
        expect(e).toBeInstanceOf(CuentaInvalidaError);
        expect(e).not.toBeInstanceOf(MontoInvalidoError);
        expect((e as CuentaInvalidaError).httpStatus).toBe(400);
        expect((e as CuentaInvalidaError).codigo).toBe('CUENTA_INVALIDA');
        expect((e as CuentaInvalidaError).message).not.toMatch(/monto/i);
      }
    });

    it.each([123, null, undefined, {}, true])(
      'rechaza una cuenta que no es string (%p) con CuentaInvalidaError',
      (valor) => {
        expect(() => crear({ cuentaOrigen: valor as unknown as string })).toThrow(
          CuentaInvalidaError,
        );
        expect(() => crear({ cuentaDestino: valor as unknown as string })).toThrow(
          CuentaInvalidaError,
        );
      },
    );
  });
});
