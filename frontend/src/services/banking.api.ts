import type {
  ApiErrorPayload,
  CrearTransferenciaInput,
  CuentaDto,
  TransferenciaCreadaDto,
} from '../types/banking';

const API_BASE_URL: string = import.meta.env.VITE_API_URL ?? 'http://localhost:3000';

export const CODIGO_RESPUESTA_INVALIDA = 'RESPUESTA_INVALIDA';

export class BankingApiError extends Error {
  readonly codigo: string;
  readonly status: number;
  readonly esErrorDeRed: boolean;

  constructor(codigo: string, mensaje: string, status: number, esErrorDeRed = false) {
    super(mensaje);
    this.name = 'BankingApiError';
    this.codigo = codigo;
    this.status = status;
    this.esErrorDeRed = esErrorDeRed;
  }

  // Sin respuesta (red) o con 2xx ilegible: la operación pudo haberse aplicado, así que el reintento debe conservar la Idempotency-Key
  get resultadoIncierto(): boolean {
    return this.esErrorDeRed || this.codigo === CODIGO_RESPUESTA_INVALIDA;
  }
}

const MENSAJE_RESPUESTA_INVALIDA = 'El servidor devolvió una respuesta inválida. Intenta nuevamente.';

// Devuelve el JSON parseado o undefined si el cuerpo está vacío o no es JSON válido
async function leerJson(res: Response): Promise<unknown> {
  try {
    return await res.json();
  } catch {
    return undefined;
  }
}

function esObjeto(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === 'object' && valor !== null && !Array.isArray(valor);
}

async function request<T>(
  path: string,
  init: RequestInit,
  mensajePorDefecto: string,
  esRespuestaValida: (data: unknown) => data is T,
): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_BASE_URL}${path}`, init);
  } catch {
    throw new BankingApiError(
      'ERROR_RED',
      'No fue posible conectar con el servidor. Verifica tu conexión e intenta nuevamente.',
      0,
      true,
    );
  }

  const data = await leerJson(res);

  if (!res.ok) {
    // El cuerpo puede ser null, un string o HTML de un proxy: solo se confía en campos string
    const body: Partial<ApiErrorPayload> = esObjeto(data) ? data : {};
    throw new BankingApiError(
      typeof body.codigo === 'string' ? body.codigo : 'ERROR_API',
      typeof body.mensaje === 'string' ? body.mensaje : mensajePorDefecto,
      res.status,
      false,
    );
  }

  if (!esRespuestaValida(data)) {
    throw new BankingApiError(
      CODIGO_RESPUESTA_INVALIDA,
      MENSAJE_RESPUESTA_INVALIDA,
      res.status,
      false,
    );
  }
  return data;
}

const esCuentaDto = (v: unknown): v is CuentaDto =>
  esObjeto(v) && typeof v.numero === 'string' && typeof v.saldo === 'number';

const esListaDeCuentas = (v: unknown): v is CuentaDto[] => Array.isArray(v) && v.every(esCuentaDto);

const esTransferenciaCreada = (v: unknown): v is TransferenciaCreadaDto =>
  esObjeto(v) &&
  typeof v.id === 'string' &&
  typeof v.cuentaOrigen === 'string' &&
  typeof v.cuentaDestino === 'string' &&
  typeof v.monto === 'number' &&
  typeof v.creadaEn === 'string';

export function obtenerCuentas(token: string): Promise<CuentaDto[]> {
  return request<CuentaDto[]>(
    '/cuentas',
    { method: 'GET', headers: { Authorization: `Bearer ${token}` } },
    'Error al obtener las cuentas',
    esListaDeCuentas,
  );
}

export function crearTransferencia(
  token: string,
  payload: CrearTransferenciaInput,
  idempotencyKey: string,
): Promise<TransferenciaCreadaDto> {
  return request<TransferenciaCreadaDto>(
    '/transferencias',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
        'Idempotency-Key': idempotencyKey,
      },
      body: JSON.stringify(payload),
    },
    'Error al realizar la transferencia',
    esTransferenciaCreada,
  );
}
