import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
} from '@nestjs/common';
import { DomainError } from '../../../domain/errors/domain.error';

interface RespuestaHttp {
  status(code: number): { json(body: unknown): unknown };
}

@Catch()
export class GlobalDomainExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<RespuestaHttp>();

    if (exception instanceof DomainError) {
      response.status(exception.httpStatus).json({
        codigo: exception.codigo,
        mensaje: exception.message,
      });
      return;
    }

    if (exception instanceof HttpException) {
      const detalle = exception.getResponse();
      const mensaje =
        typeof detalle === 'string'
          ? detalle
          : ((detalle as { message?: unknown }).message ?? exception.message);
      response.status(exception.getStatus()).json({
        codigo: 'SOLICITUD_INVALIDA',
        mensaje: Array.isArray(mensaje) ? mensaje.join(', ') : mensaje,
      });
      return;
    }

    console.error('Error inesperado:', exception);
    response.status(500).json({
      codigo: 'ERROR_INTERNO',
      mensaje: 'Ocurrió un error interno procesando la solicitud',
    });
  }
}
