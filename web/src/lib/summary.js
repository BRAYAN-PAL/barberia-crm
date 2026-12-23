export const ESTADOS_POR_ATENDER = ['pendiente', 'confirmada'];
export const ESTADOS_CON_COBRO_PENDIENTE = ['pendiente', 'confirmada', 'realizada'];

// Solo una venta pagada vinculada descuenta una cita de "por cobrar".
// Las ventas manuales sin cita no participan en este cálculo.
export function resumenOperativoHoy(citas = [], ventasPagadas = []) {
  const citasPagadas = new Set(
    ventasPagadas
      .filter((venta) => venta?.estado === 'pagada' && venta?.cita_id)
      .map((venta) => venta.cita_id),
  );

  return {
    citasHoy: citas.length,
    porAtender: citas.filter((cita) => ESTADOS_POR_ATENDER.includes(cita?.estado)).length,
    porCobrar: citas.filter((cita) => (
      ESTADOS_CON_COBRO_PENDIENTE.includes(cita?.estado) && !citasPagadas.has(cita.id)
    )).length,
    citasPagadas,
  };
}
