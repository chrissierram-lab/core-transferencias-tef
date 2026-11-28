import { Injectable, Logger } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { Cuenta } from '../../domain/entities/cuenta.entity';
import { Transferencia } from '../../domain/entities/transferencia.entity';
import {
  CuentaDestinoNoExisteError,
  CuentaOrigenNoAutorizadaError,
  ConflictoIdempotenciaError,
} from '../../domain/errors/domain.error';
import {
  EjecutarTransferenciaCommand,
  TransferenciasPort,
} from '../../domain/ports/transferencias.port';
import { PgDatabaseService } from './pg-database.service';

const SELECT_POR_IDEMPOTENCY_KEY = `SELECT t.id, t.cuenta_origen, t.cuenta_destino, t.monto, t.creada_en, t.idempotency_key, c.cliente_id AS origen_cliente_id
FROM transferencias t
JOIN cuentas c ON c.numero = t.cuenta_origen
WHERE t.idempotency_key = $1
LIMIT 1`;

@Injectable()
export class TransferenciasAdapter implements TransferenciasPort {
  private readonly logger = new Logger(TransferenciasAdapter.name);

  constructor(private readonly db: PgDatabaseService) {}

  async ejecutarTransferenciaAtomica(
    command: EjecutarTransferenciaCommand,
  ): Promise<Transferencia> {
    const idempotencyKey = command.idempotencyKey?.trim() || null;
    const client = await this.db.connect();
    // Si el ROLLBACK falla, release(err) hace que pg destruya la conexión en vez de reciclarla en el pool
    let errorRollback: Error | boolean = false;

    try {
      await client.query('BEGIN');

      // A. Idempotencia previa
      if (idempotencyKey !== null) {
        const previa = await client.query(
          `${SELECT_POR_IDEMPOTENCY_KEY} FOR UPDATE OF t`,
          [idempotencyKey],
        );
        const row = previa.rows[0];
        if (row) {
          this.validarReplay(row, command);
          await client.query('COMMIT');
          return this.hidratar(row);
        }
      }

      // B. Bloqueo pesimista en orden determinista (previene deadlocks)
      const cuentasOrdenadas = [command.cuentaOrigen, command.cuentaDestino].sort();
      const cuentasResult = await client.query(
        'SELECT numero, cliente_id, saldo FROM cuentas WHERE numero IN ($1, $2) ORDER BY numero ASC FOR UPDATE',
        cuentasOrdenadas,
      );

      const rowOrigen = cuentasResult.rows.find(
        (r) => r.numero === command.cuentaOrigen,
      );
      if (!rowOrigen) {
        throw new CuentaOrigenNoAutorizadaError();
      }
      const cuentaOrigen = this.hidratarCuenta(rowOrigen);
      cuentaOrigen.asegurarTitularidad(command.clienteAutenticadoId);

      const rowDestino = cuentasResult.rows.find(
        (r) => r.numero === command.cuentaDestino,
      );
      if (!rowDestino) {
        throw new CuentaDestinoNoExisteError();
      }
      const cuentaDestino = this.hidratarCuenta(rowDestino);

      // C. Reglas de dominio
      cuentaOrigen.debitar(command.monto);
      cuentaDestino.acreditar(command.monto);
      const nuevaTransferencia = Transferencia.crear({
        id: randomUUID(),
        cuentaOrigen: command.cuentaOrigen,
        cuentaDestino: command.cuentaDestino,
        monto: command.monto,
        idempotencyKey,
      });

      // D. Persistencia atómica
      await client.query('UPDATE cuentas SET saldo = $1 WHERE numero = $2', [
        cuentaOrigen.saldo(),
        cuentaOrigen.numero,
      ]);
      await client.query('UPDATE cuentas SET saldo = $1 WHERE numero = $2', [
        cuentaDestino.saldo(),
        cuentaDestino.numero,
      ]);
      const insertResult = await client.query(
        'INSERT INTO transferencias (id, cuenta_origen, cuenta_destino, monto, idempotency_key) VALUES ($1, $2, $3, $4, $5) RETURNING id, cuenta_origen, cuenta_destino, monto, creada_en, idempotency_key',
        [
          nuevaTransferencia.id,
          nuevaTransferencia.cuentaOrigen,
          nuevaTransferencia.cuentaDestino,
          nuevaTransferencia.monto,
          nuevaTransferencia.idempotencyKey,
        ],
      );
      await client.query('COMMIT');
      return this.hidratar(insertResult.rows[0]);
    } catch (error) {
      try {
        await client.query('ROLLBACK');
      } catch (rollbackErr) {
        errorRollback =
          rollbackErr instanceof Error ? rollbackErr : new Error(String(rollbackErr));
        this.logger.warn(
          `Falló el ROLLBACK (${errorRollback.message}); la conexión será descartada del pool. ` +
            `Error original de la transacción: ${error instanceof Error ? error.message : String(error)}`,
        );
      }

      // E. Carrera de idempotencia: otro request con la misma clave ganó el INSERT
      if ((error as any)?.code === '23505' && idempotencyKey !== null) {
        const ganadora = await this.db.query(SELECT_POR_IDEMPOTENCY_KEY, [
          idempotencyKey,
        ]);
        const row = ganadora.rows[0];
        if (row) {
          this.validarReplay(row, command);
          return this.hidratar(row);
        }
      }
      throw error;
    } finally {
      client.release(errorRollback || undefined);
    }
  }

  // El titular se valida antes que el payload para no revelar claves de otros clientes
  private validarReplay(row: any, command: EjecutarTransferenciaCommand): void {
    if (Number(row.origen_cliente_id) !== command.clienteAutenticadoId) {
      throw new CuentaOrigenNoAutorizadaError();
    }
    if (!this.coincide(row, command)) {
      throw new ConflictoIdempotenciaError();
    }
  }

  private coincide(row: any, command: EjecutarTransferenciaCommand): boolean {
    return (
      row.cuenta_origen === command.cuentaOrigen &&
      row.cuenta_destino === command.cuentaDestino &&
      PgDatabaseService.parseSafeBigInt(row.monto, 'monto') === command.monto
    );
  }

  private hidratarCuenta(row: any): Cuenta {
    return new Cuenta(
      row.numero,
      Number(row.cliente_id),
      PgDatabaseService.parseSafeBigInt(row.saldo, 'saldo'),
    );
  }

  private hidratar(row: any): Transferencia {
    return Transferencia.crear({
      id: row.id,
      cuentaOrigen: row.cuenta_origen,
      cuentaDestino: row.cuenta_destino,
      monto: PgDatabaseService.parseSafeBigInt(row.monto, 'monto'),
      creadaEn: row.creada_en,
      idempotencyKey: row.idempotency_key,
    });
  }
}
