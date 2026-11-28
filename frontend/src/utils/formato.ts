const formatoCLP = new Intl.NumberFormat('es-CL', {
  style: 'currency',
  currency: 'CLP',
  maximumFractionDigits: 0,
});

export const formatearCLP = (valor: number): string => formatoCLP.format(valor);

export const formatearFechaHora = (iso: string): string =>
  new Intl.DateTimeFormat('es-CL', { dateStyle: 'medium', timeStyle: 'medium' }).format(
    new Date(iso),
  );
