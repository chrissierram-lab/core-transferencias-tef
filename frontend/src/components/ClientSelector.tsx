import { CLIENTES_DEMO, type ClienteDemo } from '../types/banking';

interface Props {
  clienteActual: ClienteDemo;
  onChange: (cliente: ClienteDemo) => void;
}

export function ClientSelector({ clienteActual, onChange }: Props) {
  return (
    <section className="card" aria-labelledby="titulo-cliente">
      <h2 id="titulo-cliente">Cliente</h2>
      <div className="tabs" role="tablist" aria-label="Seleccionar cliente">
        {CLIENTES_DEMO.map((cliente) => (
          <button
            key={cliente.token}
            type="button"
            role="tab"
            aria-selected={cliente.token === clienteActual.token}
            className={`tab ${cliente.token === clienteActual.token ? 'tab--active' : ''}`}
            onClick={() => onChange(cliente)}
          >
            {cliente.nombre}
          </button>
        ))}
      </div>
      <p className="muted">
        Autenticado como <strong>{clienteActual.nombre}</strong> · cuentas:{' '}
        {clienteActual.descripcionCuentas}
      </p>
      <p className="muted">
        Authorization: <code>Bearer {clienteActual.token}</code>
      </p>
    </section>
  );
}
