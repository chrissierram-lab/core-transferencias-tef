import { useEffect, useState, type FormEvent } from 'react';
import type { BankingApiError } from '../services/banking.api';
import {
  CUENTAS_CONOCIDAS_BANCO,
  type CrearTransferenciaInput,
  type CuentaDto,
  type TransferenciaCreadaDto,
} from '../types/banking';
import { formatearCLP, formatearFechaHora } from '../utils/formato';

const MONTO_MAXIMO = 1_000_000;

// Replica la regla del backend (entero > 0 y <= $1.000.000) para dar feedback antes de enviar
function validarMonto(texto: string): string | null {
  if (texto.trim() === '') return null;
  const valor = Number(texto);
  if (!Number.isFinite(valor)) return 'Ingresa un monto numérico válido';
  if (!Number.isInteger(valor)) return 'El monto debe ser un número entero, sin decimales';
  if (valor <= 0) return 'El monto debe ser mayor a $0';
  if (valor > MONTO_MAXIMO) return `El monto no puede superar ${formatearCLP(MONTO_MAXIMO)}`;
  return null;
}

interface Props {
  cuentas: CuentaDto[];
  enviando: boolean;
  error: BankingApiError | null;
  ultimaTransferencia: TransferenciaCreadaDto | null;
  claveIdempotencia: string | null;
  onTransferir: (input: CrearTransferenciaInput) => void;
}

export function TransferForm({
  cuentas,
  enviando,
  error,
  ultimaTransferencia,
  claveIdempotencia,
  onTransferir,
}: Props) {
  const [cuentaOrigen, setCuentaOrigen] = useState('');
  const [cuentaDestino, setCuentaDestino] = useState('');
  const [monto, setMonto] = useState('');

  // Al cambiar de cliente (o recargar), conserva la selección si sigue vigente; si no, usa la primera cuenta.
  useEffect(() => {
    setCuentaOrigen((actual) =>
      cuentas.some((c) => c.numero === actual) ? actual : (cuentas[0]?.numero ?? ''),
    );
  }, [cuentas]);

  // Tras una transferencia exitosa se limpia el monto para evitar reenviar la misma operación por error
  useEffect(() => {
    if (ultimaTransferencia) setMonto('');
  }, [ultimaTransferencia]);

  const payload = (): CrearTransferenciaInput => ({
    cuentaOrigen,
    cuentaDestino,
    monto: Number(monto),
  });

  const errorMonto = validarMonto(monto);
  const formularioValido =
    cuentaOrigen !== '' && cuentaDestino.trim() !== '' && monto.trim() !== '' && errorMonto === null;
  const puedeEnviar = !enviando && formularioValido;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (puedeEnviar) onTransferir(payload());
  };

  return (
    <section className="card" aria-labelledby="titulo-transferir">
      <h2 id="titulo-transferir">Transferir</h2>

      <form onSubmit={handleSubmit} className="form">
        <label className="field">
          <span>Cuenta de origen</span>
          <select
            value={cuentaOrigen}
            onChange={(e) => setCuentaOrigen(e.target.value)}
            disabled={enviando || cuentas.length === 0}
          >
            {cuentas.map((c) => (
              <option key={c.numero} value={c.numero}>
                {c.numero} · {formatearCLP(c.saldo)}
              </option>
            ))}
          </select>
        </label>

        <div className="field">
          <label htmlFor="cuenta-destino">Cuenta de destino</label>
          <input
            id="cuenta-destino"
            type="text"
            value={cuentaDestino}
            placeholder="Ej: 200-001"
            onChange={(e) => setCuentaDestino(e.target.value)}
            disabled={enviando}
          />
          <div className="chips" aria-label="Cuentas conocidas del banco">
            {CUENTAS_CONOCIDAS_BANCO.map((numero) => (
              <button
                key={numero}
                type="button"
                className={`chip ${cuentaDestino === numero ? 'chip--active' : ''}`}
                onClick={() => setCuentaDestino(numero)}
                disabled={enviando}
              >
                {numero}
              </button>
            ))}
          </div>
        </div>

        <div className="field">
          <label htmlFor="monto">Monto (CLP)</label>
          <input
            id="monto"
            type="number"
            inputMode="numeric"
            step="1"
            value={monto}
            placeholder="Ej: 50000"
            onChange={(e) => setMonto(e.target.value)}
            disabled={enviando}
            aria-invalid={errorMonto !== null}
            aria-describedby="monto-ayuda"
          />
          <small id="monto-ayuda" className={errorMonto ? 'field-error' : 'muted'}>
            {errorMonto ?? 'Entero mayor a $0 y hasta $1.000.000'}
          </small>
        </div>

        <button type="submit" className="btn btn--primary" disabled={!puedeEnviar}>
          {enviando ? 'Procesando transferencia...' : 'Transferir'}
        </button>
      </form>

      <p className="muted idem">
        Idempotency-Key vigente: <code>{claveIdempotencia ?? 'se generará al enviar'}</code>
      </p>

      {error && (
        <div className="alert alert--error" role="alert">
          <p>
            <strong>[{error.codigo}]</strong> {error.message}
          </p>
          {error.resultadoIncierto && (
            <button
              type="button"
              className="btn btn--secondary"
              onClick={() => onTransferir(payload())}
              disabled={!puedeEnviar}
            >
              Reintentar con la misma Idempotency-Key
            </button>
          )}
        </div>
      )}

      {ultimaTransferencia && (
        <div className="alert alert--success" role="status">
          <h3>Transferencia exitosa</h3>
          <dl className="receipt">
            <dt>ID de operación</dt>
            <dd>{ultimaTransferencia.id}</dd>
            <dt>Cuenta origen</dt>
            <dd>{ultimaTransferencia.cuentaOrigen}</dd>
            <dt>Cuenta destino</dt>
            <dd>{ultimaTransferencia.cuentaDestino}</dd>
            <dt>Monto</dt>
            <dd>{formatearCLP(ultimaTransferencia.monto)}</dd>
            <dt>Fecha/Hora</dt>
            <dd>{formatearFechaHora(ultimaTransferencia.creadaEn)}</dd>
          </dl>
        </div>
      )}
    </section>
  );
}
