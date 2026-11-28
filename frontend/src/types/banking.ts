export interface ClienteDemo {
  nombre: string;
  token: string;
  descripcionCuentas: string;
}

export const CLIENTES_DEMO: ClienteDemo[] = [
  { nombre: 'Ana', token: 'token-ana', descripcionCuentas: '100-001, 100-002' },
  { nombre: 'Juan', token: 'token-juan', descripcionCuentas: '200-001' },
  { nombre: 'Sofía', token: 'token-sofia', descripcionCuentas: '300-001' },
];

export const CUENTAS_CONOCIDAS_BANCO = ['100-001', '100-002', '200-001', '300-001'];

export interface CuentaDto {
  numero: string;
  saldo: number;
}

export interface CrearTransferenciaInput {
  cuentaOrigen: string;
  cuentaDestino: string;
  monto: number;
}

export interface TransferenciaCreadaDto {
  id: string;
  cuentaOrigen: string;
  cuentaDestino: string;
  monto: number;
  creadaEn: string;
}

export interface ApiErrorPayload {
  codigo: string;
  mensaje: string;
}
