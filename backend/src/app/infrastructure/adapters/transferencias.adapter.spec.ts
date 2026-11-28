const mockLoggerWarn = jest.fn();

// @nestjs/common es ESM-only y Jest corre en CommonJS; solo se necesitan los decoradores y Logger
jest.mock('@nestjs/common', () => ({
  Injectable: () => () => undefined,
  Logger: class {
    warn(mensaje: string) {
      mockLoggerWarn(mensaje);
    }
  },
}));

import { Transferencia } from '../../domain/entities/transferencia.entity';
import {
  ConflictoIdempotenciaError,
  CuentaDestinoNoExisteError,
  CuentaOrigenNoAutorizadaError,
  SaldoInsuficienteError,
} from '../../domain/errors/domain.error';
import { EjecutarTransferenciaCommand } from '../../domain/ports/transferencias.port';
import { PgDatabaseService } from './pg-database.service';
import { TransferenciasAdapter } from './transferencias.adapter';

type QueryResponse = { rows: any[] } | Error;
type Matcher = (sql: string) => boolean;

const CLIENTE_ID = 1;
const CREADA_EN = new Date('2026-01-01T10:00:00Z');

describe('TransferenciasAdapter', () => {
  let client: { query: jest.Mock; release: jest.Mock };
  let db: { connect: jest.Mock; query: jest.Mock };
  let adapter: TransferenciasAdapter;
  let respuestas: Array<[Matcher, QueryResponse]>;

  const command = (
    overrides: Partial<EjecutarTransferenciaCommand> = {},
  ): EjecutarTransferenciaCommand => ({
    clienteAutenticadoId: CLIENTE_ID,
    cuentaOrigen: '100-001',
    cuentaDestino: '200-001',
    monto: 15_000,
    ...overrides,
  });

  const sqls = (): string[] => client.query.mock.calls.map(([sql]) => sql as string);
  const llamadasA = (fragmento: string) =>
    client.query.mock.calls.filter(([sql]) => (sql as string).includes(fragmento));
  const responder = (matcher: Matcher, respuesta: QueryResponse) =>
    respuestas.push([matcher, respuesta]);
  const esSelectCuentas: Matcher = (s) => s.startsWith('SELECT numero, cliente_id, saldo');
  const esSelectIdempotencia: Matcher = (s) => s.includes('WHERE t.idempotency_key');
  const esInsert: Matcher = (s) => s.startsWith('INSERT INTO transferencias');

  const filaPrevia = (overrides: Record<string, unknown> = {}) => ({
    id: 'tx-previa',
    cuenta_origen: '100-001',
    cuenta_destino: '200-001',
    monto: '15000',
    creada_en: CREADA_EN,
    idempotency_key: 'key-1',
    origen_cliente_id: String(CLIENTE_ID),
    ...overrides,
  });

  const cuentasDefault = () => ({
    rows: [
      { numero: '100-001', cliente_id: '1', saldo: '500000' },
      { numero: '200-001', cliente_id: '2', saldo: '1200000' },
    ],
  });

  beforeEach(() => {
    mockLoggerWarn.mockClear();
    respuestas = [];
    client = {
      query: jest.fn(async (sql: string) => {
        const match = respuestas.find(([m]) => m(sql));
        if (match) {
          if (match[1] instanceof Error) throw match[1];
          return match[1];
        }
        if (esSelectCuentas(sql)) return cuentasDefault();
        if (esInsert(sql)) {
          return {
            rows: [
              {
                id: 'tx-nueva',
                cuenta_origen: '100-001',
                cuenta_destino: '200-001',
                monto: '15000',
                creada_en: CREADA_EN,
                idempotency_key: null,
              },
            ],
          };
        }
        return { rows: [] };
      }),
      release: jest.fn(),
    };
    db = { connect: jest.fn().mockResolvedValue(client), query: jest.fn() };
    adapter = new TransferenciasAdapter(db as unknown as PgDatabaseService);
  });

  describe('flujo exitoso', () => {
    it('bloquea cuentas ordenadas, actualiza saldos numéricos, inserta y hace COMMIT', async () => {
      responder(esSelectCuentas, {
        rows: [
          { numero: '200-001', cliente_id: '1', saldo: '1200000' },
          { numero: '100-001', cliente_id: '2', saldo: '500000' },
        ],
      });
      const resultado = await adapter.ejecutarTransferenciaAtomica(
        command({ cuentaOrigen: '200-001', cuentaDestino: '100-001' }),
      );

      // origen 200-001 (saldo 1.200.000) -> destino 100-001 (saldo 500.000)
      const [sqlLock, paramsLock] = llamadasA('FOR UPDATE')[0];
      expect(sqlLock).toContain('ORDER BY numero ASC FOR UPDATE');
      expect(paramsLock).toEqual(['100-001', '200-001']);

      const updates = llamadasA('UPDATE cuentas');
      expect(updates).toHaveLength(2);
      expect(updates[0][1]).toEqual([1_185_000, '200-001']);
      expect(updates[1][1]).toEqual([515_000, '100-001']);
      expect(typeof updates[0][1][0]).toBe('number');
      expect(typeof updates[1][1][0]).toBe('number');

      const [insertSql, insertParams] = llamadasA('INSERT INTO transferencias')[0];
      expect(insertSql).toContain('INSERT INTO transferencias');
      expect(insertParams.slice(1)).toEqual(['200-001', '100-001', 15_000, null]);

      const ordenSql = sqls();
      expect(ordenSql[0]).toBe('BEGIN');
      expect(ordenSql[ordenSql.length - 1]).toBe('COMMIT');
      expect(ordenSql).not.toContain('ROLLBACK');
      expect(client.release).toHaveBeenCalledTimes(1);
      expect(client.release).toHaveBeenCalledWith(undefined);
      expect(mockLoggerWarn).not.toHaveBeenCalled();
      expect(resultado).toBeInstanceOf(Transferencia);
      expect(resultado.monto).toBe(15_000);
    });

    it('parsea saldos BIGINT string y deja saldos 485000 y 1215000', async () => {
      await adapter.ejecutarTransferenciaAtomica(command({ monto: 15_000 }));

      const updates = llamadasA('UPDATE cuentas');
      expect(updates[0][1]).toEqual([485_000, '100-001']);
      expect(updates[1][1]).toEqual([1_215_000, '200-001']);
    });

    it('no consulta idempotencia cuando no hay idempotencyKey', async () => {
      await adapter.ejecutarTransferenciaAtomica(command());
      expect(sqls().some((s) => s.includes('idempotency_key = $1'))).toBe(false);
    });
  });

  describe('idempotencia', () => {
    const conKey = (overrides: Partial<EjecutarTransferenciaCommand> = {}) =>
      command({ idempotencyKey: ' key-1 ', ...overrides });

    it('consulta con JOIN y FOR UPDATE OF t usando la clave sin espacios', async () => {
      responder(esSelectIdempotencia, { rows: [filaPrevia()] });
      await adapter.ejecutarTransferenciaAtomica(conKey());

      const [sql, params] = llamadasA('idempotency_key = $1')[0];
      expect(sql).toContain('JOIN cuentas c ON c.numero = t.cuenta_origen');
      expect(sql).toContain('c.cliente_id AS origen_cliente_id');
      expect(sql).toContain('FOR UPDATE OF t');
      expect(params).toEqual(['key-1']);
    });

    it('replay válido: COMMIT, devuelve la original y no ejecuta UPDATE', async () => {
      responder(esSelectIdempotencia, { rows: [filaPrevia()] });

      const resultado = await adapter.ejecutarTransferenciaAtomica(conKey());

      expect(resultado.id).toBe('tx-previa');
      expect(resultado.monto).toBe(15_000);
      expect(llamadasA('UPDATE cuentas')).toHaveLength(0);
      expect(llamadasA('SELECT numero, cliente_id')).toHaveLength(0);
      expect(sqls()).toEqual([
        'BEGIN',
        expect.stringContaining('FOR UPDATE OF t'),
        'COMMIT',
      ]);
      expect(client.release).toHaveBeenCalledTimes(1);
    });

    it.each([
      ['distinto monto', { monto: '20000' }],
      ['distinto destino', { cuenta_destino: '300-001' }],
      ['distinto origen', { cuenta_origen: '100-002' }],
    ])('conflicto 409 con %s: ROLLBACK y libera el cliente', async (_, fila) => {
      responder(esSelectIdempotencia, { rows: [filaPrevia(fila)] });

      const error = await adapter
        .ejecutarTransferenciaAtomica(conKey())
        .catch((e) => e);

      expect(error).toBeInstanceOf(ConflictoIdempotenciaError);
      expect(error.httpStatus).toBe(409);
      expect(sqls()).toContain('ROLLBACK');
      expect(sqls()).not.toContain('COMMIT');
      expect(llamadasA('UPDATE cuentas')).toHaveLength(0);
      expect(client.release).toHaveBeenCalledTimes(1);
    });

    it('cliente ajeno 403: ROLLBACK, sin revelar conflicto aunque el payload difiera', async () => {
      responder(esSelectIdempotencia, {
        rows: [filaPrevia({ origen_cliente_id: '2', monto: '99999' })],
      });

      const error = await adapter
        .ejecutarTransferenciaAtomica(conKey())
        .catch((e) => e);

      expect(error).toBeInstanceOf(CuentaOrigenNoAutorizadaError);
      expect(error.httpStatus).toBe(403);
      expect(sqls()).toContain('ROLLBACK');
      expect(sqls()).not.toContain('COMMIT');
      expect(llamadasA('UPDATE cuentas')).toHaveLength(0);
      expect(client.release).toHaveBeenCalledTimes(1);
    });

    describe('carrera 23505', () => {
      const errorUnique = () => Object.assign(new Error('duplicate key'), { code: '23505' });

      beforeEach(() => {
        responder(esSelectIdempotencia, { rows: [] });
        responder(esInsert, errorUnique());
      });

      it('hace ROLLBACK, consulta la ganadora y la retorna si coincide', async () => {
        db.query.mockResolvedValue({ rows: [filaPrevia({ id: 'tx-ganadora' })] });

        const resultado = await adapter.ejecutarTransferenciaAtomica(conKey());

        expect(sqls()).toContain('ROLLBACK');
        expect(sqls()).not.toContain('COMMIT');
        expect(db.query).toHaveBeenCalledTimes(1);
        expect(db.query.mock.calls[0][0]).toContain('JOIN cuentas c');
        expect(db.query.mock.calls[0][1]).toEqual(['key-1']);
        expect(resultado.id).toBe('tx-ganadora');
        expect(client.release).toHaveBeenCalledTimes(1);
      });

      it('lanza 409 si la ganadora tiene distinto payload', async () => {
        db.query.mockResolvedValue({ rows: [filaPrevia({ monto: '1' })] });

        await expect(adapter.ejecutarTransferenciaAtomica(conKey())).rejects.toBeInstanceOf(
          ConflictoIdempotenciaError,
        );
        expect(client.release).toHaveBeenCalledTimes(1);
      });

      it('lanza 403 si la ganadora pertenece a otro cliente', async () => {
        db.query.mockResolvedValue({ rows: [filaPrevia({ origen_cliente_id: '7' })] });

        await expect(adapter.ejecutarTransferenciaAtomica(conKey())).rejects.toBeInstanceOf(
          CuentaOrigenNoAutorizadaError,
        );
        expect(client.release).toHaveBeenCalledTimes(1);
      });

      it('relanza el error original si la ganadora no se encuentra', async () => {
        db.query.mockResolvedValue({ rows: [] });

        await expect(adapter.ejecutarTransferenciaAtomica(conKey())).rejects.toMatchObject({
          code: '23505',
        });
      });
    });

    it('un 23505 sin idempotencyKey se relanza sin consultar la ganadora', async () => {
      responder(esInsert, Object.assign(new Error('dup'), { code: '23505' }));

      await expect(adapter.ejecutarTransferenciaAtomica(command())).rejects.toMatchObject({
        code: '23505',
      });
      expect(db.query).not.toHaveBeenCalled();
    });
  });

  describe('errores de dominio', () => {
    it('cuenta origen de otro cliente: 403, ROLLBACK y release', async () => {
      responder(esSelectCuentas, {
        rows: [
          { numero: '100-001', cliente_id: '2', saldo: '500000' },
          { numero: '200-001', cliente_id: '2', saldo: '1200000' },
        ],
      });

      await expect(adapter.ejecutarTransferenciaAtomica(command())).rejects.toBeInstanceOf(
        CuentaOrigenNoAutorizadaError,
      );
      expect(sqls()).toContain('ROLLBACK');
      expect(llamadasA('UPDATE cuentas')).toHaveLength(0);
      expect(client.release).toHaveBeenCalledTimes(1);
    });

    it('cuenta origen inexistente: 403, ROLLBACK y release', async () => {
      responder(esSelectCuentas, {
        rows: [{ numero: '200-001', cliente_id: '2', saldo: '1200000' }],
      });

      await expect(adapter.ejecutarTransferenciaAtomica(command())).rejects.toBeInstanceOf(
        CuentaOrigenNoAutorizadaError,
      );
      expect(sqls()).toContain('ROLLBACK');
      expect(client.release).toHaveBeenCalledTimes(1);
    });

    it('cuenta destino inexistente: 404, ROLLBACK y release', async () => {
      responder(esSelectCuentas, {
        rows: [{ numero: '100-001', cliente_id: '1', saldo: '500000' }],
      });

      await expect(adapter.ejecutarTransferenciaAtomica(command())).rejects.toBeInstanceOf(
        CuentaDestinoNoExisteError,
      );
      expect(sqls()).toContain('ROLLBACK');
      expect(llamadasA('UPDATE cuentas')).toHaveLength(0);
      expect(client.release).toHaveBeenCalledTimes(1);
    });

    it('saldo insuficiente: 422, ROLLBACK y release', async () => {
      responder(esSelectCuentas, {
        rows: [
          { numero: '100-001', cliente_id: '1', saldo: '100' },
          { numero: '200-001', cliente_id: '2', saldo: '1200000' },
        ],
      });

      await expect(adapter.ejecutarTransferenciaAtomica(command())).rejects.toBeInstanceOf(
        SaldoInsuficienteError,
      );
      expect(sqls()).toContain('ROLLBACK');
      expect(sqls()).not.toContain('COMMIT');
      expect(llamadasA('UPDATE cuentas')).toHaveLength(0);
      expect(client.release).toHaveBeenCalledTimes(1);
    });

    it('ROLLBACK exitoso: recicla la conexión (release sin error) y no registra advertencias', async () => {
      responder(esSelectCuentas, { rows: [] });

      await expect(adapter.ejecutarTransferenciaAtomica(command())).rejects.toBeInstanceOf(
        CuentaOrigenNoAutorizadaError,
      );
      expect(client.release).toHaveBeenCalledTimes(1);
      expect(client.release).toHaveBeenCalledWith(undefined);
      expect(mockLoggerWarn).not.toHaveBeenCalled();
    });

    it('si el ROLLBACK falla: preserva el error original, registra la advertencia y descarta la conexión', async () => {
      const errorRollback = new Error('conexión rota');
      responder(esSelectCuentas, { rows: [] });
      responder((s) => s === 'ROLLBACK', errorRollback);

      await expect(adapter.ejecutarTransferenciaAtomica(command())).rejects.toBeInstanceOf(
        CuentaOrigenNoAutorizadaError,
      );
      expect(client.release).toHaveBeenCalledTimes(1);
      expect(client.release).toHaveBeenCalledWith(errorRollback);
      expect(mockLoggerWarn).toHaveBeenCalledTimes(1);
      expect(mockLoggerWarn.mock.calls[0][0]).toContain('conexión rota');
      expect(mockLoggerWarn.mock.calls[0][0]).toContain('descartada del pool');
    });

    it('si el ROLLBACK rechaza con un valor que no es Error, lo envuelve en Error antes de release', async () => {
      responder(esSelectCuentas, { rows: [] });
      const original = client.query.getMockImplementation()!;
      client.query.mockImplementation(async (sql: string) => {
        if (sql === 'ROLLBACK') throw 'timeout';
        return original(sql);
      });

      await expect(adapter.ejecutarTransferenciaAtomica(command())).rejects.toBeInstanceOf(
        CuentaOrigenNoAutorizadaError,
      );
      const [arg] = client.release.mock.calls[0];
      expect(arg).toBeInstanceOf(Error);
      expect(arg.message).toBe('timeout');
    });
  });
});
