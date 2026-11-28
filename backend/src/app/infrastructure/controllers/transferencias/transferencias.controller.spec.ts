// @nestjs/common es ESM-only y Jest corre en CommonJS; solo se necesitan los decoradores
jest.mock('@nestjs/common', () => {
  const decorador = () => () => undefined;
  return {
    Body: decorador,
    Controller: decorador,
    Headers: decorador,
    HttpCode: decorador,
    HttpStatus: { CREATED: 201 },
    Inject: decorador,
    Injectable: decorador,
    Post: decorador,
    Req: decorador,
    UseGuards: decorador,
  };
});

import { RealizarTransferenciaService } from '../../../application/services/transferencias/realizar-transferencia.service';
import { Cliente } from '../../../domain/entities/cliente.entity';
import { Transferencia } from '../../../domain/entities/transferencia.entity';
import {
  CuentaInvalidaError,
  MontoInvalidoError,
} from '../../../domain/errors/domain.error';
import { TransferenciasPort } from '../../../domain/ports/transferencias.port';
import { CrearTransferenciaDto } from '../../dtos/transferencias/crear-transferencia.dto';
import { RequestAutenticado } from '../../http/types/request-con-cliente';
import { TransferenciasController } from './transferencias.controller';

describe('TransferenciasController', () => {
  let port: jest.Mocked<TransferenciasPort>;
  let controller: TransferenciasController;
  const req: RequestAutenticado = {
    headers: {},
    cliente: new Cliente(1, 'Ana', 'token-ana'),
  };

  // Simula un JSON con tipos inválidos, que TypeScript no puede impedir en runtime
  const bodyCon = (overrides: Record<string, unknown> = {}) =>
    ({
      cuentaOrigen: '100-001',
      cuentaDestino: '200-001',
      monto: 15_000,
      ...overrides,
    }) as unknown as CrearTransferenciaDto;

  beforeEach(() => {
    port = {
      ejecutarTransferenciaAtomica: jest.fn(async (command) =>
        Transferencia.crear({ id: 'tx-1', ...command }),
      ),
    };
    controller = new TransferenciasController(new RealizarTransferenciaService(port));
  });

  it('delega en el caso de uso con el cliente autenticado y responde el recibo', async () => {
    const respuesta = await controller.crear(bodyCon(), req, 'key-1');

    expect(port.ejecutarTransferenciaAtomica).toHaveBeenCalledWith({
      clienteAutenticadoId: 1,
      cuentaOrigen: '100-001',
      cuentaDestino: '200-001',
      monto: 15_000,
      idempotencyKey: 'key-1',
    });
    expect(respuesta).toMatchObject({
      id: 'tx-1',
      cuentaOrigen: '100-001',
      cuentaDestino: '200-001',
      monto: 15_000,
    });
    expect(typeof respuesta.creadaEn).toBe('string');
  });

  it.each([
    ['string numérico', '1000'],
    ['booleano', true],
    ['null', null],
    ['undefined', undefined],
    ['NaN', Number.NaN],
    ['objeto', {}],
  ])('rechaza monto %s con MontoInvalidoError sin invocar el puerto', async (_, monto) => {
    await expect(controller.crear(bodyCon({ monto }), req)).rejects.toBeInstanceOf(
      MontoInvalidoError,
    );
    expect(port.ejecutarTransferenciaAtomica).not.toHaveBeenCalled();
  });

  it.each([
    ['número', 123],
    ['booleano', true],
    ['null', null],
    ['undefined', undefined],
    ['objeto', {}],
    ['arreglo', ['100-001']],
  ])('rechaza cuentaOrigen %s con CuentaInvalidaError sin coerción', async (_, valor) => {
    await expect(
      controller.crear(bodyCon({ cuentaOrigen: valor }), req),
    ).rejects.toBeInstanceOf(CuentaInvalidaError);
    expect(port.ejecutarTransferenciaAtomica).not.toHaveBeenCalled();
  });

  it.each([
    ['número', 123],
    ['null', null],
    ['undefined', undefined],
    ['objeto', {}],
  ])('rechaza cuentaDestino %s con CuentaInvalidaError sin coerción', async (_, valor) => {
    await expect(
      controller.crear(bodyCon({ cuentaDestino: valor }), req),
    ).rejects.toBeInstanceOf(CuentaInvalidaError);
    expect(port.ejecutarTransferenciaAtomica).not.toHaveBeenCalled();
  });

  it('rechaza un body ausente sin lanzar TypeError', async () => {
    await expect(
      controller.crear(undefined as unknown as CrearTransferenciaDto, req),
    ).rejects.toBeInstanceOf(CuentaInvalidaError);
  });

  describe('Idempotency-Key', () => {
    const keyEnviada = async (header?: string | string[]) => {
      await controller.crear(bodyCon(), req, header);
      return port.ejecutarTransferenciaAtomica.mock.calls[0][0].idempotencyKey;
    };

    it('acepta el header como string', async () => {
      expect(await keyEnviada('abc')).toBe('abc');
    });

    it('toma el primer valor si el header llega como arreglo', async () => {
      expect(await keyEnviada(['abc', 'def'])).toBe('abc');
    });

    it('queda undefined si el header no llega o es un arreglo vacío', async () => {
      expect(await keyEnviada(undefined)).toBeUndefined();
      port.ejecutarTransferenciaAtomica.mockClear();
      expect(await keyEnviada([])).toBeUndefined();
    });
  });
});
