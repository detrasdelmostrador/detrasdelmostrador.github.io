import { test } from 'node:test';
import assert from 'node:assert/strict';
import { telefonoWhatsApp, avisosPendientes, mensajePlantilla, fechaCorta } from './avisos.js';

test('teléfonos argentinos al formato de WhatsApp', () => {
  assert.equal(telefonoWhatsApp('261 15 555-1234'), '5492615551234');
  assert.equal(telefonoWhatsApp('+54 9 261 555 1234'), '5492615551234');
  assert.equal(telefonoWhatsApp('0261 155551234'), '5492615551234');
  assert.equal(telefonoWhatsApp('15 555 1234'), '5492615551234');
  assert.equal(telefonoWhatsApp('5551234'), '5492615551234');
  assert.equal(telefonoWhatsApp('2622 15 123456'), '5492622123456');
  assert.equal(telefonoWhatsApp('11 15 5555 1234'), '5491155551234');
  assert.equal(telefonoWhatsApp(''), '');
  assert.equal(telefonoWhatsApp('123'), '');
});

test('fecha corta en hora de Mendoza', () => {
  assert.equal(fechaCorta('2026-12-19T02:00:00Z'), '18/12');
});

const ahora = new Date('2026-12-09T13:00:00Z');
const d = (dias) => new Date(ahora.getTime() + dias * 864e5).toISOString();
const base = { telefono: '261 555 1234', email: 'a@b.com', mp_estado: null, pago_hasta: null };

test('elige el aviso que corresponde', () => {
  const comercios = [
    { ...base, id: 'nuevo', nombre: 'Kiosco Ana', creado: d(-1), prueba_hasta: d(13) },
    { ...base, id: 'por-vencer', nombre: 'Almacén Luis', creado: d(-12), prueba_hasta: d(2) },
    { ...base, id: 'vencio', nombre: 'Despensa', creado: d(-15), prueba_hasta: d(-1) },
    { ...base, id: 'vencio-hace-mucho', nombre: 'X', creado: d(-40), prueba_hasta: d(-26) },
    { ...base, id: 'paga-a-mano', nombre: 'Y', creado: d(-60), prueba_hasta: d(-46), pago_hasta: d(1) },
    { ...base, id: 'paga-con-mp', nombre: 'Z', creado: d(-60), prueba_hasta: d(-46), pago_hasta: d(1), mp_estado: 'authorized' },
    { ...base, id: 'prueba-pero-ya-pago', nombre: 'W', creado: d(-12), prueba_hasta: d(2), pago_hasta: d(30) },
  ];
  const { pendientes } = avisosPendientes({ comercios, ahora });
  const tipos = Object.fromEntries(pendientes.map((p) => [p.comercio, p.tipo]));
  assert.deepEqual(tipos, { nuevo: 'bienvenida', 'por-vencer': 'prueba_3dias', vencio: 'prueba_vencio', 'paga-a-mano': 'pago_vence' });
  const p = pendientes.find((x) => x.comercio === 'por-vencer');
  assert.equal(p.para, '5492615551234');
  assert.deepEqual(p.variables, ['Almacén Luis', '11/12']);
});

test('no repite, respeta la baja y omite sin celular', () => {
  const c = { ...base, id: 'c1', nombre: 'A', creado: d(-12), prueba_hasta: d(2) };
  const clave = `c1|prueba_3dias:${d(2).slice(0, 10)}`;
  assert.equal(avisosPendientes({ comercios: [c], ahora, enviados: new Set([clave]) }).pendientes.length, 0);
  const baja = avisosPendientes({ comercios: [c], ahora, bajas: new Set(['a@b.com']) });
  assert.equal(baja.pendientes.length, 0);
  assert.equal(baja.omitidos[0].motivo, 'pidió la baja');
  const sinTel = avisosPendientes({ comercios: [{ ...c, telefono: '' }], ahora });
  assert.equal(sinTel.omitidos[0].motivo, 'sin celular válido');
});

test('si le extienden la prueba, el aviso vuelve a valer', () => {
  const c = { ...base, id: 'c1', nombre: 'A', creado: d(-12), prueba_hasta: d(2) };
  const enviados = new Set([`c1|prueba_3dias:${d(-5).slice(0, 10)}`]);
  assert.equal(avisosPendientes({ comercios: [c], ahora, enviados }).pendientes.length, 1);
});

test('mensaje de plantilla', () => {
  const m = mensajePlantilla({ para: '549261', plantilla: 'ddm_bienvenida', variables: ['Ana'] });
  assert.equal(m.type, 'template');
  assert.equal(m.template.language.code, 'es_AR');
  assert.deepEqual(m.template.components[0].parameters, [{ type: 'text', text: 'Ana' }]);
});
