// Reservas con la API v2 de Cal.com.
// - GET  /v2/slots     (cal-api-version: 2024-09-04)  → horarios libres
// - POST /v2/bookings  (cal-api-version: 2026-02-25)  → crear la reserva
// Documentación: cal.com/docs/api-reference/v2

const VERSION_SLOTS = '2024-09-04';
const VERSION_BOOKINGS = '2026-02-25';

export function crearClienteCalcom({ apiKey, eventTypeId, base, zonaHoraria }) {
  const encabezados = (version) => ({
    Authorization: `Bearer ${apiKey}`,
    'cal-api-version': version,
    'Content-Type': 'application/json',
  });

  async function leer(r) {
    const datos = await r.json().catch(() => ({}));
    if (!r.ok || datos.status === 'error') {
      const detalle = datos?.error?.message || datos?.message || JSON.stringify(datos).slice(0, 300);
      throw new Error(`Cal.com respondió ${r.status}: ${detalle}`);
    }
    return datos;
  }

  /**
   * Horarios libres entre dos fechas. Devuelve una lista ordenada de inicios en ISO (UTC).
   * Cal.com puede devolver cada horario como texto o como { start }.
   */
  async function horariosLibres(desde, hasta) {
    const params = new URLSearchParams({
      eventTypeId: String(eventTypeId),
      start: desde.toISOString(),
      end: hasta.toISOString(),
      timeZone: zonaHoraria,
    });
    const r = await fetch(`${base}/v2/slots?${params}`, { headers: encabezados(VERSION_SLOTS) });
    const { data } = await leer(r);
    const inicios = [];
    for (const lista of Object.values(data || {})) {
      for (const s of lista || []) {
        const inicio = typeof s === 'string' ? s : s?.start;
        if (inicio) inicios.push(new Date(inicio).toISOString());
      }
    }
    return [...new Set(inicios)].sort();
  }

  async function reservar({ inicio, nombre, telefono, telefonoWhatsApp }) {
    const cuerpo = {
      start: new Date(inicio).toISOString(),
      eventTypeId: Number(eventTypeId),
      attendee: {
        name: nombre,
        timeZone: zonaHoraria,
        language: 'es',
        phoneNumber: telefono,
      },
      metadata: { origen: 'whatsapp', whatsapp: String(telefonoWhatsApp || '').slice(0, 40) },
    };
    const r = await fetch(`${base}/v2/bookings`, {
      method: 'POST',
      headers: encabezados(VERSION_BOOKINGS),
      body: JSON.stringify(cuerpo),
    });
    const { data } = await leer(r);
    const reserva = Array.isArray(data) ? data[0] : data;
    return { uid: reserva?.uid, inicio: reserva?.start || cuerpo.start, estado: reserva?.status };
  }

  return { horariosLibres, reservar };
}

/** "lunes 7/12, 10:30" en la zona horaria del negocio. */
export function etiquetaHorario(iso, zonaHoraria) {
  const f = new Intl.DateTimeFormat('es-AR', {
    timeZone: zonaHoraria,
    weekday: 'long',
    day: 'numeric',
    month: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  const p = Object.fromEntries(f.formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
  return `${p.weekday} ${p.day}/${p.month}, ${p.hour}:${p.minute}`;
}

/**
 * Elige hasta `cantidad` horarios, priorizando días distintos
 * (el primero de cada día; si no alcanza, completa con otros).
 */
export function elegirHorarios(inicios, zonaHoraria, cantidad = 3) {
  const dia = (iso) => new Intl.DateTimeFormat('en-CA', { timeZone: zonaHoraria }).format(new Date(iso));
  const elegidos = [];
  const dias = new Set();
  for (const i of inicios) {
    if (elegidos.length >= cantidad) break;
    if (!dias.has(dia(i))) { dias.add(dia(i)); elegidos.push(i); }
  }
  for (const i of inicios) {
    if (elegidos.length >= cantidad) break;
    if (!elegidos.includes(i)) elegidos.push(i);
  }
  return elegidos.sort();
}
