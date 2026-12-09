// Avisos automáticos por WhatsApp: bienvenida, fin de la prueba gratis y abono por vencer.
// Lógica pura (sin red ni base de datos) para poder probarla con `node --test`.

const DIA = 24 * 60 * 60 * 1000;

/** Los tipos de aviso y la plantilla de WhatsApp (aprobada en Meta) que usa cada uno. */
export const TIPOS = {
  bienvenida:    { plantilla: 'ddm_bienvenida',    variables: (c) => [nombrePila(c)] },
  prueba_3dias:  { plantilla: 'ddm_prueba_3dias',  variables: (c) => [nombrePila(c), fechaCorta(c.prueba_hasta)] },
  prueba_vencio: { plantilla: 'ddm_prueba_vencio', variables: (c) => [nombrePila(c)] },
  pago_vence:    { plantilla: 'ddm_pago_vence',    variables: (c) => [nombrePila(c), fechaCorta(c.pago_hasta)] },
};

/**
 * Pasa un teléfono argentino al formato que pide WhatsApp: 549 + característica + número, sin el 15.
 * Devuelve '' si no parece un celular válido.
 *   "261 15 555-1234" → "5492615551234"   "+54 9 261 555 1234" → "5492615551234"
 */
export function telefonoWhatsApp(tel, caracteristica = '261') {
  let d = String(tel || '').replace(/\D/g, '');
  if (!d) return '';
  if (d.startsWith('00')) d = d.slice(2);
  if (d.startsWith('54')) d = d.slice(2);
  if (d.startsWith('9')) d = d.slice(1);
  if (d.startsWith('0')) d = d.slice(1);
  // Número local sin característica (ej. 155551234 o 5551234): se le pone la de Mendoza
  if (d.length <= 9 && d.startsWith('15')) d = caracteristica + d.slice(2);
  else if (d.length === 7) d = caracteristica + d;
  // Característica + 15 + número (ej. 261 15 5551234) → se saca el 15
  if (d.length === 12) {
    for (const largo of [2, 3, 4]) {
      if (d.slice(largo, largo + 2) === '15') { d = d.slice(0, largo) + d.slice(largo + 2); break; }
    }
  }
  return d.length === 10 ? '549' + d : '';
}

export function nombrePila(c) {
  const n = String(c.nombre || '').trim();
  return n.slice(0, 40) || 'comerciante';
}

/** "18/12" en hora de Mendoza. */
export function fechaCorta(iso) {
  const f = new Date(new Date(iso).getTime() - 3 * 60 * 60 * 1000); // Argentina: UTC-3 todo el año
  return `${f.getUTCDate()}/${f.getUTCMonth() + 1}`;
}

const dia = (iso) => new Date(iso).toISOString().slice(0, 10);

/**
 * Decide qué avisos tocan hoy. No repite: cada aviso tiene una clave y si ya se mandó, no va de nuevo.
 * Si se extiende la prueba o se renueva el abono, la clave cambia (lleva la fecha) y el aviso vuelve a valer.
 *
 * @param comercios   filas de public.comercios
 * @param enviados    Set con "comercio_id|clave" de avisos ya mandados
 * @param bajas       Set con emails (en minúscula) que pidieron baja o arrepentimiento
 * @param ahora       Date
 * @returns [{ comercio, tipo, clave, para, plantilla, variables }]  y aparte los omitidos con el motivo
 */
export function avisosPendientes({ comercios, enviados = new Set(), bajas = new Set(), ahora = new Date(), caracteristica = '261' }) {
  const t = ahora.getTime();
  const pendientes = [];
  const omitidos = [];

  for (const c of comercios) {
    const prueba = c.prueba_hasta ? new Date(c.prueba_hasta).getTime() : 0;
    const pago = c.pago_hasta ? new Date(c.pago_hasta).getTime() : 0;
    const pagoVigente = pago > t;
    const creado = c.creado ? new Date(c.creado).getTime() : 0;

    let tipo = null, clave = null;
    if (pago && pagoVigente && pago - t <= 3 * DIA && c.mp_estado !== 'authorized') {
      // Paga a mano (efectivo/transferencia): con Mercado Pago autorizado se renueva solo
      tipo = 'pago_vence'; clave = `pago_vence:${dia(c.pago_hasta)}`;
    } else if (!pagoVigente && prueba && prueba <= t && t - prueba <= 2 * DIA) {
      tipo = 'prueba_vencio'; clave = `prueba_vencio:${dia(c.prueba_hasta)}`;
    } else if (!pagoVigente && prueba > t && prueba - t <= 3 * DIA) {
      tipo = 'prueba_3dias'; clave = `prueba_3dias:${dia(c.prueba_hasta)}`;
    } else if (creado && t - creado <= 7 * DIA) {
      tipo = 'bienvenida'; clave = 'bienvenida';
    }
    if (!tipo) continue;
    if (enviados.has(`${c.id}|${clave}`)) continue;
    if (bajas.has(String(c.email || '').toLowerCase())) { omitidos.push({ comercio: c.id, tipo, motivo: 'pidió la baja' }); continue; }
    const para = telefonoWhatsApp(c.telefono, caracteristica);
    if (!para) { omitidos.push({ comercio: c.id, tipo, motivo: 'sin celular válido' }); continue; }

    pendientes.push({ comercio: c.id, tipo, clave, para, plantilla: TIPOS[tipo].plantilla, variables: TIPOS[tipo].variables(c) });
  }
  return { pendientes, omitidos };
}

/** Cuerpo del mensaje de plantilla para la API de WhatsApp (Cloud API). */
export function mensajePlantilla({ para, plantilla, variables, idioma = 'es_AR' }) {
  return {
    messaging_product: 'whatsapp',
    to: para,
    type: 'template',
    template: {
      name: plantilla,
      language: { code: idioma },
      components: variables.length
        ? [{ type: 'body', parameters: variables.map((v) => ({ type: 'text', text: String(v) })) }]
        : [],
    },
  };
}
