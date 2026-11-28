import {
  Body,
  Controller,
  Headers,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { RealizarTransferenciaService } from '../../../application/services/transferencias/realizar-transferencia.service';
import { CrearTransferenciaDto } from '../../dtos/transferencias/crear-transferencia.dto';
import { BearerTokenGuard } from '../../http/guards/bearer-token.guard';
import { RequestAutenticado } from '../../http/types/request-con-cliente';

@Controller('transferencias')
@UseGuards(BearerTokenGuard)
export class TransferenciasController {
  constructor(
    private readonly realizarTransferenciaService: RealizarTransferenciaService,
  ) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async crear(
    @Body() body: CrearTransferenciaDto,
    @Req() req: RequestAutenticado,
    @Headers('idempotency-key') idempotencyKey?: string | string[],
  ) {
    const transferencia = await this.realizarTransferenciaService.ejecutar({
      clienteAutenticadoId: req.cliente.id,
      // Sin coerción: 12345 o true no son cuentas válidas; '' hace fallar validarCuentas con 400.
      cuentaOrigen: typeof body?.cuentaOrigen === 'string' ? body.cuentaOrigen : '',
      cuentaDestino: typeof body?.cuentaDestino === 'string' ? body.cuentaDestino : '',
      // Sin coerción: "1000" o true no son montos numéricos válidos.
      monto: typeof body?.monto === 'number' ? body.monto : Number.NaN,
      idempotencyKey: Array.isArray(idempotencyKey) ? idempotencyKey[0] : idempotencyKey,
    });

    return {
      id: transferencia.id,
      cuentaOrigen: transferencia.cuentaOrigen,
      cuentaDestino: transferencia.cuentaDestino,
      monto: transferencia.monto,
      creadaEn: transferencia.creadaEn.toISOString(),
    };
  }
}
