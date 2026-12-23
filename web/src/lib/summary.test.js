import test from 'node:test';
import assert from 'node:assert/strict';
import { resumenOperativoHoy } from './summary.js';

const cita = (id, estado) => ({ id, estado });

test('cuenta por cobrar solo citas activas o realizadas sin venta pagada vinculada', () => {
  const citas = [
    cita('a', 'pendiente'),
    cita('b', 'confirmada'),
    cita('c', 'realizada'),
    cita('d', 'realizada'),
    cita('e', 'cancelada'),
    cita('f', 'no_asistio'),
  ];
  const ventasPagadas = [
    { cita_id: 'd', estado: 'pagada' },
    { cita_id: 'e', estado: 'pagada' },
  ];

  assert.deepEqual(
    (() => {
      const { citasPagadas, ...resumen } = resumenOperativoHoy(citas, ventasPagadas);
      return { ...resumen, citasPagadas: [...citasPagadas].sort() };
    })(),
    {
      citasHoy: 6,
      porAtender: 2,
      porCobrar: 3,
      citasPagadas: ['d', 'e'],
    },
  );
});

test('no cuenta ventas sin cita ni ventas que no estén pagadas', () => {
  const citas = [cita('a', 'realizada')];
  const ventas = [
    { cita_id: null, estado: 'pagada' },
    { cita_id: 'a', estado: 'anulada' },
  ];

  const resumen = resumenOperativoHoy(citas, ventas);

  assert.equal(resumen.porCobrar, 1);
  assert.equal(resumen.citasPagadas.size, 0);
});
