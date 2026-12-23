import test from 'node:test';
import assert from 'node:assert/strict';
import { toInputDate, toInputTime } from './format.js';
import {
  horaMinimaParaFecha,
  siguienteFranja,
  validarInicioCita,
  valoresInicialesCita,
} from './agenda.js';

// Reloj fijo: viernes 23 de octubre de 2026, 10:07:30.250 (hora local).
const AHORA = new Date(2026, 9, 23, 10, 7, 30, 250);
const HOY = '2026-10-23';
const MANANA = '2026-10-24';
const AYER = '2026-10-22';
const CITA_HISTORICA = {
  inicia_en: new Date(2026, 9, 20, 15, 0, 30).toISOString(),
  termina_en: new Date(2026, 9, 20, 15, 30, 30).toISOString(),
};

test('rechaza una cita nueva hoy con hora anterior al reloj actual', () => {
  const resultado = validarInicioCita({ fecha: HOY, hora: '10:00', ahora: AHORA });

  assert.equal(resultado.valido, false);
  assert.match(resultado.error, /hora ya pasó/i);
});

test('permite una cita nueva hoy en cualquier minuto futuro', () => {
  const resultado = validarInicioCita({ fecha: HOY, hora: '10:08', ahora: AHORA });

  assert.equal(resultado.valido, true);
  assert.equal(resultado.sinCambios, false);
  assert.equal(toInputTime(resultado.inicio), '10:08');
});

test('una fecha futura permite horas normales aunque sean anteriores a la hora actual', () => {
  const resultado = validarInicioCita({ fecha: MANANA, hora: '08:00', ahora: AHORA });

  assert.equal(resultado.valido, true);
  assert.equal(resultado.sinCambios, false);
});

test('mantiene el límite de fechas anteriores a hoy', () => {
  const resultado = validarInicioCita({ fecha: AYER, hora: '18:00', ahora: AHORA });

  assert.equal(resultado.valido, false);
  assert.match(resultado.error, /fecha anterior a hoy/i);
});

test('permite editar una cita histórica reenviando exactamente el mismo inicio', () => {
  const inicio = new Date(CITA_HISTORICA.inicia_en);
  const resultado = validarInicioCita({
    fecha: toInputDate(inicio),
    hora: toInputTime(inicio),
    ahora: AHORA,
    inicioOriginal: CITA_HISTORICA.inicia_en,
  });

  assert.equal(resultado.valido, true);
  assert.equal(resultado.sinCambios, true);
  assert.equal(resultado.inicio.toISOString(), CITA_HISTORICA.inicia_en);
});

test('reenvía el inicia_en histórico sin perder microsegundos', () => {
  const base = new Date(2026, 9, 20, 15, 0, 30, 123);
  const conMicrosegundos = base.toISOString().replace(/\.123Z$/, '.123456Z');
  const resultado = validarInicioCita({
    fecha: toInputDate(base),
    hora: toInputTime(base),
    ahora: AHORA,
    inicioOriginal: conMicrosegundos,
  });

  assert.equal(resultado.valido, true);
  assert.equal(resultado.sinCambios, true);
  assert.equal(resultado.iniciaEn, conMicrosegundos);
});

test('rechaza cambiar el inicio de una cita histórica a otro horario pasado', () => {
  const inicio = new Date(CITA_HISTORICA.inicia_en);
  const resultado = validarInicioCita({
    fecha: toInputDate(inicio),
    hora: '14:00',
    ahora: AHORA,
    inicioOriginal: CITA_HISTORICA.inicia_en,
  });

  assert.equal(resultado.valido, false);
  assert.match(resultado.error, /fecha anterior a hoy/i);
});

test('permite mover una cita histórica a una fecha futura', () => {
  const resultado = validarInicioCita({
    fecha: MANANA,
    hora: '09:00',
    ahora: AHORA,
    inicioOriginal: CITA_HISTORICA.inicia_en,
  });

  assert.equal(resultado.valido, true);
  assert.equal(resultado.sinCambios, false);
});

test('calcula la hora mínima solo para hoy con precisión de un minuto', () => {
  assert.equal(horaMinimaParaFecha(HOY, AHORA), '10:08');
  assert.equal(horaMinimaParaFecha(MANANA, AHORA), null);
  assert.equal(horaMinimaParaFecha(HOY, new Date(2026, 9, 23, 10, 15, 0, 0)), '10:15');
  assert.equal(horaMinimaParaFecha(HOY, new Date(2026, 9, 23, 10, 15, 0, 1)), '10:16');
});

test('propone el próximo horario válido al abrir una cita nueva hoy sin hora', () => {
  assert.deepEqual(
    valoresInicialesCita({ inicial: { fecha: HOY }, ahora: AHORA }),
    { fecha: HOY, hora: '10:08' },
  );
  assert.deepEqual(
    valoresInicialesCita({ inicial: { fecha: MANANA }, ahora: AHORA }),
    { fecha: MANANA, hora: '10:00' },
  );
  assert.deepEqual(
    valoresInicialesCita({ inicial: { fecha: HOY, hora: '18:30' }, ahora: AHORA }),
    { fecha: HOY, hora: '18:30' },
  );
});

test('si el día ya terminó, la siguiente franja válida pasa al día siguiente', () => {
  const casiMedianoche = new Date(2026, 9, 23, 23, 59, 30, 0);
  assert.equal(toInputDate(siguienteFranja(casiMedianoche)), MANANA);
  assert.deepEqual(
    valoresInicialesCita({ inicial: { fecha: HOY }, ahora: casiMedianoche }),
    { fecha: MANANA, hora: '00:00' },
  );
});
