export const LIMITES_COBRO = Object.freeze({
  maxLineas: 50,
  maxCantidad: 1000,
  maxPrecioUnitario: 1000000,
  maxTotal: 99999999.99,
});

export const METODOS_PAGO = Object.freeze(['efectivo', 'yape', 'plin', 'tarjeta']);

let secuenciaLinea = 0;

export function nuevaLinea(servicioId = '') {
  secuenciaLinea += 1;
  return {
    id: `linea-${secuenciaLinea}`,
    servicio_id: servicioId,
    cantidad: '1',
    precio_unitario: '',
  };
}

export function precioParaEditar(precio) {
  if (precio === null || precio === undefined || (typeof precio === 'string' && precio.trim() === '')) return '';
  const numero = Number(precio);
  return Number.isFinite(numero) ? numero.toFixed(2) : '';
}

function precioANumero(valor) {
  if (typeof valor === 'string' && valor.trim() === '') return Number.NaN;
  return Number(valor);
}

function tieneMaximoDosDecimales(numero) {
  const centavos = numero * 100;
  return Number.isFinite(centavos) && Math.abs(centavos - Math.round(centavos)) < 1e-9;
}

export function calcularTotales(lineas, propina = 0) {
  const subtotalCentavos = (Array.isArray(lineas) ? lineas : []).reduce((suma, linea) => {
    const cantidad = Number(linea?.cantidad);
    const precio = precioANumero(linea?.precio_unitario);
    if (!Number.isInteger(cantidad) || cantidad < 1 || !Number.isFinite(precio) || precio < 0) return suma;
    return suma + cantidad * Math.round(precio * 100);
  }, 0);
  const propinaNumero = precioANumero(propina);
  const propinaCentavos = Number.isFinite(propinaNumero) && propinaNumero >= 0
    ? Math.round(propinaNumero * 100)
    : 0;
  return {
    subtotal: subtotalCentavos / 100,
    propina: propinaCentavos / 100,
    total: (subtotalCentavos + propinaCentavos) / 100,
  };
}

export function validarLineas(lineas) {
  if (!Array.isArray(lineas) || lineas.length === 0) {
    return { ok: false, error: 'Agrega al menos un servicio al cobro.' };
  }
  if (lineas.length > LIMITES_COBRO.maxLineas) {
    return { ok: false, error: `El cobro admite como máximo ${LIMITES_COBRO.maxLineas} renglones.` };
  }

  let totalCentavos = 0;
  for (let indice = 0; indice < lineas.length; indice += 1) {
    const linea = lineas[indice] ?? {};
    const numero = indice + 1;

    if (!linea.servicio_id) {
      return { ok: false, indice, campo: 'servicio_id', error: `Selecciona un servicio en el renglón ${numero}.` };
    }

    const cantidad = Number(linea.cantidad);
    if (!Number.isInteger(cantidad) || cantidad < 1) {
      return { ok: false, indice, campo: 'cantidad', error: `La cantidad del renglón ${numero} debe ser un entero mayor que cero.` };
    }
    if (cantidad > LIMITES_COBRO.maxCantidad) {
      return { ok: false, indice, campo: 'cantidad', error: `La cantidad del renglón ${numero} supera el máximo permitido.` };
    }

    const precio = precioANumero(linea.precio_unitario);
    if (!Number.isFinite(precio) || precio < 0) {
      return { ok: false, indice, campo: 'precio_unitario', error: `El precio del renglón ${numero} debe ser un número válido no negativo.` };
    }
    if (precio > LIMITES_COBRO.maxPrecioUnitario) {
      return { ok: false, indice, campo: 'precio_unitario', error: `El precio del renglón ${numero} supera el máximo permitido.` };
    }
    if (!tieneMaximoDosDecimales(precio)) {
      return { ok: false, indice, campo: 'precio_unitario', error: `El precio del renglón ${numero} admite como máximo dos decimales.` };
    }

    totalCentavos += cantidad * Math.round(precio * 100);
  }

  const total = totalCentavos / 100;
  if (total > LIMITES_COBRO.maxTotal) {
    return { ok: false, error: 'El total del cobro supera el máximo permitido.' };
  }

  return {
    ok: true,
    total,
    lineas: lineas.map((linea) => ({
      servicio_id: linea.servicio_id,
      cantidad: Number(linea.cantidad),
      precio_unitario: Number(linea.precio_unitario),
    })),
  };
}

export function validarPropina(propina) {
  const texto = String(propina ?? '').trim();
  const numero = texto === '' ? 0 : Number(texto);
  if (!Number.isFinite(numero) || numero < 0) {
    return { ok: false, error: 'La propina debe ser un número válido no negativo.' };
  }
  if (numero > LIMITES_COBRO.maxTotal) {
    return { ok: false, error: 'La propina supera el máximo permitido.' };
  }
  if (!tieneMaximoDosDecimales(numero)) {
    return { ok: false, error: 'La propina admite como máximo dos decimales.' };
  }
  return { ok: true, valor: numero };
}

export function construirSolicitudCobro({ solicitudId, lineas, propina, metodoPago }) {
  return {
    p_solicitud_id: solicitudId,
    p_lineas: lineas.map((linea) => ({
      servicio_id: linea.servicio_id,
      cantidad: Number(linea.cantidad),
      precio_unitario: Number(linea.precio_unitario),
    })),
    p_propina: Number(propina ?? 0),
    p_metodo_pago: metodoPago,
  };
}
