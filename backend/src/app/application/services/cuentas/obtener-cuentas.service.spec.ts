import { Cuenta } from '../../../domain/entities/cuenta.entity';
import { CuentasPort } from '../../../domain/ports/cuentas.port';
import { ObtenerCuentasService } from './obtener-cuentas.service';

describe('ObtenerCuentasService', () => {
  it('retorna las cuentas del cliente solicitado', async () => {
    const cuentas = [
      new Cuenta('100-001', 1, 500_000),
      new Cuenta('100-002', 1, 0),
    ];
    const port: jest.Mocked<CuentasPort> = {
      listarPorCliente: jest.fn().mockResolvedValue(cuentas),
    };

    const resultado = await new ObtenerCuentasService(port).ejecutar(1);

    expect(port.listarPorCliente).toHaveBeenCalledTimes(1);
    expect(port.listarPorCliente).toHaveBeenCalledWith(1);
    expect(resultado).toBe(cuentas);
  });

  it('retorna lista vacía si el cliente no tiene cuentas', async () => {
    const port: jest.Mocked<CuentasPort> = {
      listarPorCliente: jest.fn().mockResolvedValue([]),
    };

    await expect(new ObtenerCuentasService(port).ejecutar(99)).resolves.toEqual([]);
    expect(port.listarPorCliente).toHaveBeenCalledWith(99);
  });
});
