import { Module } from '@nestjs/common';
import { ObtenerCuentasService } from './application/services/cuentas/obtener-cuentas.service';
import { RealizarTransferenciaService } from './application/services/transferencias/realizar-transferencia.service';
import { CLIENTES_PORT } from './domain/ports/clientes.port';
import { CUENTAS_PORT, CuentasPort } from './domain/ports/cuentas.port';
import {
  TRANSFERENCIAS_PORT,
  TransferenciasPort,
} from './domain/ports/transferencias.port';
import { ClientesAdapter } from './infrastructure/adapters/clientes.adapter';
import { CuentasAdapter } from './infrastructure/adapters/cuentas.adapter';
import { PgDatabaseService } from './infrastructure/adapters/pg-database.service';
import { TransferenciasAdapter } from './infrastructure/adapters/transferencias.adapter';
import { CuentasController } from './infrastructure/controllers/cuentas/cuentas.controller';
import { TransferenciasController } from './infrastructure/controllers/transferencias/transferencias.controller';
import { BearerTokenGuard } from './infrastructure/http/guards/bearer-token.guard';

@Module({
  controllers: [CuentasController, TransferenciasController],
  providers: [
    PgDatabaseService,
    BearerTokenGuard,
    { provide: CLIENTES_PORT, useClass: ClientesAdapter },
    { provide: CUENTAS_PORT, useClass: CuentasAdapter },
    { provide: TRANSFERENCIAS_PORT, useClass: TransferenciasAdapter },
    {
      provide: ObtenerCuentasService,
      useFactory: (port: CuentasPort) => new ObtenerCuentasService(port),
      inject: [CUENTAS_PORT],
    },
    {
      provide: RealizarTransferenciaService,
      useFactory: (port: TransferenciasPort) =>
        new RealizarTransferenciaService(port),
      inject: [TRANSFERENCIAS_PORT],
    },
  ],
})
export class AppModule {}
