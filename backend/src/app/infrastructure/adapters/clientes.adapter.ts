import { Injectable } from '@nestjs/common';
import { Cliente } from '../../domain/entities/cliente.entity';
import { ClientesPort } from '../../domain/ports/clientes.port';
import { PgDatabaseService } from './pg-database.service';

@Injectable()
export class ClientesAdapter implements ClientesPort {
  constructor(private readonly db: PgDatabaseService) {}

  async buscarPorToken(token: string): Promise<Cliente | null> {
    const result = await this.db.query(
      'SELECT id, nombre, token FROM clientes WHERE token = $1 LIMIT 1',
      [token],
    );
    const row = result.rows[0];
    if (!row) {
      return null;
    }
    return new Cliente(Number(row.id), row.nombre, row.token);
  }
}
