import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LIMITES_COBRO,
  calcularTotales,
  construirSolicitudCobro,
  nuevaLinea,
  precioParaEditar,
  validarLineas,
  validarPropina,
} from './cobro.js';

const uuid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

const tresRenglones = [
  { id: 'a', servicio_id: uuid(1), cantidad: '1', precio_unitario: '25.00' },
  { id: 'b', servicio_id: uuid(2), cantidad: '2', precio_unitario: '18.50' },
  { id: 'c', servicio_id: uuid(3), cantidad: '1', precio_unitario: '30.25' },
];

test('tres renglones con precios distintos suman un solo total y separan la propina', () => {
  const validacion = validarLineas(tresRenglones);
  assert.equal(validacion.ok, true);
  assert.equal(validacion.total, 92.25);

  const totales = calcularTotales(tresRenglones, '7.50');
  assert.deepEqual(totales, { subtotal: 92.25, propina: 7.5, total: 99.75 });
});

test('la solicitud conserva los renglones y no incluye cliente', () => {
  const payload = construirSolicitudCobro({
    solicitudId: uuid(9),
    lineas: tresRenglones,
    propina: 7.5,
    metodoPago: 'yape',
  });

  assert.equal(payload.p_solicitud_id, uuid(9));
  assert.equal(payload.p_metodo_pago, 'yape');
  assert.equal(payload.p_propina, 7.5);
  assert.equal(payload.p_lineas.length, 3);
  assert.deepEqual(payload.p_lineas[1], {
    servicio_id: uuid(2),
    cantidad: 2,
    precio_unitario: 18.5,
  });
  assert.equal(Object.hasOwn(payload, 'p_cliente_id'), false);
});

test('rechaza un cobro sin renglones o con demasiados renglones', () => {
  assert.equal(validarLineas([]).ok, false);
  assert.equal(validarLineas(null).ok, false);
  const demasiados = Array.from({ length: LIMITES_COBRO.maxLineas + 1 }, () => tresRenglones[0]);
  assert.equal(validarLineas(demasiados).ok, false);
});

test('rechaza cantidades no enteras, cero, negativas o fuera de límite', () => {
  for (const cantidad of ['0', '-1', '1.5', '1001', 'abc']) {
    const resultado = validarLineas([{ ...tresRenglones[0], cantidad }]);
    assert.equal(resultado.ok, false, `cantidad ${cantidad}`);
  }
});

test('rechaza precios negativos, no finitos, con más de dos decimales o fuera de límite', () => {
  for (const precio of ['-0.01', '1.001', 'Infinity', 'NaN', '', String(LIMITES_COBRO.maxPrecioUnitario + 1)]) {
    const resultado = validarLineas([{ ...tresRenglones[0], precio_unitario: precio }]);
    assert.equal(resultado.ok, false, `precio ${precio}`);
  }
  assert.equal(validarLineas([{ ...tresRenglones[0], precio_unitario: '0' }]).ok, true);
});

test('rechaza un total que excede el límite del servidor', () => {
  const linea = {
    ...tresRenglones[0],
    cantidad: String(LIMITES_COBRO.maxCantidad),
    precio_unitario: String(LIMITES_COBRO.maxPrecioUnitario),
  };
  const resultado = validarLineas(Array.from({ length: LIMITES_COBRO.maxLineas }, () => linea));
  assert.equal(resultado.ok, false);
});

test('valida la propina separada y admite vacío como cero', () => {
  assert.deepEqual(validarPropina(''), { ok: true, valor: 0 });
  assert.deepEqual(validarPropina('7.50'), { ok: true, valor: 7.5 });
  assert.equal(validarPropina('-1').ok, false);
  assert.equal(validarPropina('1.001').ok, false);
  assert.equal(validarPropina('Infinity').ok, false);
  assert.equal(validarPropina(String(LIMITES_COBRO.maxTotal + 1)).ok, false);
});

test('crea renglones editables y formatea el precio del catálogo', () => {
  const linea = nuevaLinea(uuid(1));
  assert.equal(linea.servicio_id, uuid(1));
  assert.equal(linea.cantidad, '1');
  assert.equal(linea.precio_unitario, '');
  assert.equal(precioParaEditar(18.5), '18.50');
  assert.equal(precioParaEditar(0), '0.00');
  assert.equal(precioParaEditar(null), '');
});
