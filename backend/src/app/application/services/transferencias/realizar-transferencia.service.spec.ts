import { Transferencia } from '../../../domain/entities/transferencia.entity';
import {
  CuentaInvalidaError,
  CuentasIgualesError,
  IdempotencyKeyInvalidaError,
  MontoInvalidoError,
} from '../../../domain/errors/domain.error';
import {
  EjecutarTransferenciaCommand,
  TransferenciasPort,
} from '../../../domain/ports/transferencias.port';
import { RealizarTransferenciaService } from './realizar-transferencia.service';

describe('RealizarTransferenciaService', () => {
  let port: jest.Mocked<TransferenciasPort>;
  let service: RealizarTransferenciaService;

  const command = (
    overrides: Partial<EjecutarTransferenciaCommand> = {},
  ): EjecutarTransferenciaCommand => ({
    clienteAutenticadoId: 1,
    cuentaOrigen: '100-001',
    cuentaDestino: '200-001',
    monto: 15_000,
    ...overrides,
  });

  beforeEach(() => {
    port = { ejecutarTransferenciaAtomica: jest.fn() };
    service = new RealizarTransferenciaService(port);
  });

  it.each([0, -500, 1000.5, NaN, Infinity, 1_000_001])(
    'rechaza monto inválido %p sin invocar el puerto',
    async (monto) => {
      await expect(service.ejecutar(command({ monto }))).rejects.toBeInstanceOf(
        MontoInvalidoError,
      );
      expect(port.ejecutarTransferenciaAtomica).not.toHaveBeenCalled();
    },
  );

  it('rechaza cuentas iguales (incluso con espacios) sin invocar el puerto', async () => {
    await expect(
      service.ejecutar(command({ cuentaOrigen: '100-001', cuentaDestino: ' 100-001 ' })),
    ).rejects.toBeInstanceOf(CuentasIgualesError);
    expect(port.ejecutarTransferenciaAtomica).not.toHaveBeenCalled();
  });

  it('rechaza una Idempotency-Key de más de 100 caracteres sin invocar el puerto', async () => {
    await expect(
      service.ejecutar(command({ idempotencyKey: 'k'.repeat(101) })),
    ).rejects.toBeInstanceOf(IdempotencyKeyInvalidaError);
    expect(port.ejecutarTransferenciaAtomica).not.toHaveBeenCalled();
  });

  it('rechaza cuentas vacías sin invocar el puerto', async () => {
    await expect(
      service.ejecutar(command({ cuentaOrigen: '   ' })),
    ).rejects.toBeInstanceOf(CuentaInvalidaError);
    expect(port.ejecutarTransferenciaAtomica).not.toHaveBeenCalled();
  });

  it('normaliza las cuentas con trim y delega en el puerto', async () => {
    const esperada = Transferencia.crear({
      id: 'tx-1',
      cuentaOrigen: '100-001',
      cuentaDestino: '200-001',
      monto: 15_000,
    });
    port.ejecutarTransferenciaAtomica.mockResolvedValue(esperada);

    const resultado = await service.ejecutar(
      command({
        cuentaOrigen: ' 100-001 ',
        cuentaDestino: '  200-001',
        idempotencyKey: 'key-1',
      }),
    );

    expect(resultado).toBe(esperada);
    expect(port.ejecutarTransferenciaAtomica).toHaveBeenCalledTimes(1);
    expect(port.ejecutarTransferenciaAtomica).toHaveBeenCalledWith({
      clienteAutenticadoId: 1,
      cuentaOrigen: '100-001',
      cuentaDestino: '200-001',
      monto: 15_000,
      idempotencyKey: 'key-1',
    });
  });
});
