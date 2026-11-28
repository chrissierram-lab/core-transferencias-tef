import { Controller, Get, Req, UseGuards } from '@nestjs/common';
import { ObtenerCuentasService } from '../../../application/services/cuentas/obtener-cuentas.service';
import { BearerTokenGuard } from '../../http/guards/bearer-token.guard';
import { RequestAutenticado } from '../../http/types/request-con-cliente';

@Controller('cuentas')
@UseGuards(BearerTokenGuard)
export class CuentasController {
  constructor(private readonly obtenerCuentasService: ObtenerCuentasService) {}

  @Get()
  async listar(@Req() req: RequestAutenticado) {
    const cuentas = await this.obtenerCuentasService.ejecutar(req.cliente.id);
    return cuentas.map((c) => ({ numero: c.numero, saldo: c.saldo() }));
  }
}
