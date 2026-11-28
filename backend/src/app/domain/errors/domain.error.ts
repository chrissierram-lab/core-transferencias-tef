export class DomainError extends Error {
  constructor(
    readonly codigo: string,
    mensaje: string,
    readonly httpStatus: number,
  ) {
    super(mensaje);
    this.name = new.target.name;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

export class NoAutorizadoError extends DomainError {
  constructor(mensaje = 'Token de autenticación inválido o ausente') {
    super('NO_AUTORIZADO', mensaje, 401);
  }
}

export class MontoInvalidoError extends DomainError {
  constructor(
    mensaje = 'El monto debe ser un número entero mayor que 0 y no superar $1.000.000',
  ) {
    super('MONTO_INVALIDO', mensaje, 400);
  }
}

export class CuentaInvalidaError extends DomainError {
  constructor(
    mensaje = 'Las cuentas de origen y destino son obligatorias y deben ser texto no vacío',
  ) {
    super('CUENTA_INVALIDA', mensaje, 400);
  }
}

export class CuentasIgualesError extends DomainError {
  constructor(
    mensaje = 'La cuenta de destino debe ser distinta de la cuenta de origen',
  ) {
    super('CUENTAS_IGUALES', mensaje, 400);
  }
}

export class CuentaOrigenNoAutorizadaError extends DomainError {
  constructor(
    mensaje = 'La cuenta de origen no existe o no pertenece al cliente autenticado',
  ) {
    super('CUENTA_ORIGEN_NO_AUTORIZADA', mensaje, 403);
  }
}

export class CuentaDestinoNoExisteError extends DomainError {
  constructor(mensaje = 'La cuenta de destino no existe') {
    super('CUENTA_DESTINO_NO_EXISTE', mensaje, 404);
  }
}

export class SaldoInsuficienteError extends DomainError {
  constructor(mensaje = 'La cuenta no tiene saldo suficiente') {
    super('SALDO_INSUFICIENTE', mensaje, 422);
  }
}

export class ConflictoIdempotenciaError extends DomainError {
  constructor(
    mensaje = 'La clave de idempotencia ya fue utilizada con parámetros distintos',
  ) {
    super('CONFLICTO_IDEMPOTENCIA', mensaje, 409);
  }
}

export class IdempotencyKeyInvalidaError extends DomainError {
  constructor(
    mensaje = 'La clave de idempotencia no puede superar los 100 caracteres',
  ) {
    super('IDEMPOTENCY_KEY_INVALIDA', mensaje, 400);
  }
}
