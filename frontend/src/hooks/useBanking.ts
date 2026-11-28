import { useCallback, useEffect, useRef, useState } from 'react';
import {
  BankingApiError,
  crearTransferencia,
  obtenerCuentas,
} from '../services/banking.api';
import {
  CLIENTES_DEMO,
  type ClienteDemo,
  type CrearTransferenciaInput,
  type CuentaDto,
  type TransferenciaCreadaDto,
} from '../types/banking';

function aBankingError(err: unknown): BankingApiError {
  if (err instanceof BankingApiError) return err;
  return new BankingApiError('ERROR_INESPERADO', 'Ocurrió un error inesperado.', 0, false);
}

export function useBanking() {
  const [clienteActual, setClienteActual] = useState<ClienteDemo>(CLIENTES_DEMO[0]);

  const [cuentas, setCuentas] = useState<CuentaDto[]>([]);
  const [cargandoCuentas, setCargandoCuentas] = useState(false);
  const [errorCuentas, setErrorCuentas] = useState<BankingApiError | null>(null);

  const [enviandoTransferencia, setEnviandoTransferencia] = useState(false);
  const [errorTransferencia, setErrorTransferencia] = useState<BankingApiError | null>(null);
  const [ultimaTransferencia, setUltimaTransferencia] =
    useState<TransferenciaCreadaDto | null>(null);
  const [claveIdempotencia, setClaveIdempotencia] = useState<string | null>(null);

  const claveActivaRef = useRef<{ firmaPayload: string; key: string } | null>(null);
  const enviandoRef = useRef(false);
  const tokenRef = useRef(clienteActual.token);
  const cargaIdRef = useRef(0);

  tokenRef.current = clienteActual.token;

  const recargarCuentas = useCallback(async (): Promise<void> => {
    const token = clienteActual.token;
    const cargaId = ++cargaIdRef.current;
    setCargandoCuentas(true);
    setErrorCuentas(null);
    try {
      const data = await obtenerCuentas(token);
      if (cargaId !== cargaIdRef.current) return;
      setCuentas(data);
    } catch (err) {
      if (cargaId !== cargaIdRef.current) return;
      setCuentas([]);
      setErrorCuentas(aBankingError(err));
    } finally {
      if (cargaId === cargaIdRef.current) setCargandoCuentas(false);
    }
  }, [clienteActual.token]);

  useEffect(() => {
    setCuentas([]);
    setErrorTransferencia(null);
    setUltimaTransferencia(null);
    void recargarCuentas();
  }, [recargarCuentas]);

  const transferir = useCallback(
    async (input: CrearTransferenciaInput): Promise<void> => {
      if (enviandoRef.current) return;

      const token = clienteActual.token;
      const payload: CrearTransferenciaInput = {
        cuentaOrigen: input.cuentaOrigen.trim(),
        cuentaDestino: input.cuentaDestino.trim(),
        monto: input.monto,
      };
      const firmaPayload = `${token}|${payload.cuentaOrigen}|${payload.cuentaDestino}|${payload.monto}`;

      // Mismo payload => misma clave (reintento seguro); payload distinto => clave nueva.
      if (claveActivaRef.current?.firmaPayload !== firmaPayload) {
        claveActivaRef.current = { firmaPayload, key: crypto.randomUUID() };
      }
      const key = claveActivaRef.current.key;
      setClaveIdempotencia(key);

      enviandoRef.current = true;
      setEnviandoTransferencia(true);
      setErrorTransferencia(null);

      const rotarClave = () => {
        claveActivaRef.current = { firmaPayload, key: crypto.randomUUID() };
        setClaveIdempotencia(claveActivaRef.current.key);
      };

      try {
        const creada = await crearTransferencia(token, payload, key);
        if (tokenRef.current !== token) return;
        setUltimaTransferencia(creada);
        rotarClave();
        await recargarCuentas();
      } catch (err) {
        const error = aBankingError(err);
        if (tokenRef.current !== token) return;
        setUltimaTransferencia(null);
        setErrorTransferencia(error);
        // Un error de negocio es definitivo; solo un resultado incierto (red o 2xx ilegible) conserva la clave.
        if (!error.resultadoIncierto) rotarClave();
      } finally {
        enviandoRef.current = false;
        setEnviandoTransferencia(false);
      }
    },
    [clienteActual.token, recargarCuentas],
  );

  return {
    clienteActual,
    setClienteActual,
    cuentas,
    cargandoCuentas,
    errorCuentas,
    recargarCuentas,
    enviandoTransferencia,
    errorTransferencia,
    ultimaTransferencia,
    claveIdempotencia,
    transferir,
  };
}
