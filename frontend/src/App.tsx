import { AccountsPanel } from './components/AccountsPanel';
import { ClientSelector } from './components/ClientSelector';
import { TransferForm } from './components/TransferForm';
import { useBanking } from './hooks/useBanking';

export default function App() {
  const banking = useBanking();

  return (
    <div className="layout">
      <header className="header">
        <h1>Banca en Línea</h1>
        <p>Consulta tus cuentas y realiza transferencias</p>
      </header>

      <main className="grid">
        <ClientSelector
          clienteActual={banking.clienteActual}
          onChange={banking.setClienteActual}
        />
        <AccountsPanel
          cuentas={banking.cuentas}
          cargando={banking.cargandoCuentas}
          error={banking.errorCuentas}
          onRecargar={() => void banking.recargarCuentas()}
        />
        <TransferForm
          key={banking.clienteActual.token}
          cuentas={banking.cuentas}
          enviando={banking.enviandoTransferencia}
          error={banking.errorTransferencia}
          ultimaTransferencia={banking.ultimaTransferencia}
          claveIdempotencia={banking.claveIdempotencia}
          onTransferir={(input) => void banking.transferir(input)}
        />
      </main>
    </div>
  );
}
