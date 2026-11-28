import type { BankingApiError } from '../services/banking.api';
import type { CuentaDto } from '../types/banking';
import { formatearCLP } from '../utils/formato';

interface Props {
  cuentas: CuentaDto[];
  cargando: boolean;
  error: BankingApiError | null;
  onRecargar: () => void;
}

export function AccountsPanel({ cuentas, cargando, error, onRecargar }: Props) {
  return (
    <section className="card" aria-labelledby="titulo-cuentas">
      <div className="card__header">
        <h2 id="titulo-cuentas">Mis cuentas</h2>
        <button type="button" className="btn btn--secondary" onClick={onRecargar} disabled={cargando}>
          Refrescar
        </button>
      </div>

      {cargando && <p className="muted" role="status">Cargando cuentas...</p>}

      {error && (
        <div className="alert alert--error" role="alert">
          <p>
            <strong>[{error.codigo}]</strong> {error.message}
          </p>
          <button type="button" className="btn btn--secondary" onClick={onRecargar}>
            Reintentar
          </button>
        </div>
      )}

      {!cargando && !error && cuentas.length === 0 && (
        <p className="muted">Este cliente no tiene cuentas.</p>
      )}

      {cuentas.length > 0 && (
        <ul className="accounts">
          {cuentas.map((cuenta) => (
            <li key={cuenta.numero} className="account">
              <span className="account__number">Cuenta {cuenta.numero}</span>
              <span className="account__balance">{formatearCLP(cuenta.saldo)}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
