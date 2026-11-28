import { Injectable } from '@nestjs/common';
import { Cuenta } from '../../domain/entities/cuenta.entity';
import { CuentasPort } from '../../domain/ports/cuentas.port';
import { PgDatabaseService } from './pg-database.service';

@Injectable()
export class CuentasAdapter implements CuentasPort {
  constructor(private readonly db: PgDatabaseService) {}

  async listarPorCliente(clienteId: number): Promise<Cuenta[]> {
    const result = await this.db.query(
      'SELECT numero, cliente_id, saldo FROM cuentas WHERE cliente_id = $1 ORDER BY numero ASC',
      [clienteId],
    );
    return result.rows.map(
      (row) =>
        new Cuenta(
          row.numero,
          Number(row.cliente_id),
          PgDatabaseService.parseSafeBigInt(row.saldo, 'saldo'),
        ),
    );
  }
}
