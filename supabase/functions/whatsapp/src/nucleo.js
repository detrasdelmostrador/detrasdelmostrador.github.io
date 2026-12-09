// Lógica del webhook, igual en Supabase (Deno) y en el servidor local (Node.js).
// Solo usa APIs web estándar.

import { firmaValida, extraerMensajes } from './whatsapp.js';

export const AYUDA_EQUIPO = `Comandos del equipo:
• pausar 5492611234567 → el asistente deja de responder a ese número (lo atendés vos)
• activar 5492611234567 → el asistente vuelve a responderle
Escribile al cliente desde el WhatsApp Business del negocio.`;

/** GET de verificación de Meta: devuelve { status, cuerpo }. */
export function verificarSuscripcion(params, verifyToken) {
  if (params.get('hub.mode') === 'subscribe' && verifyToken && params.get('hub.verify_token') === verifyToken) {
    return { status: 200, cuerpo: params.get('hub.challenge') || '' };
  }
  return { status: 403, cuerpo: '' };
}

export async function comandoEquipo(texto, memoria) {
  const m = String(texto).trim().match(/^(pausar|activar)\s+\+?([\d\s-]{8,20})$/i);
  if (!m) return AYUDA_EQUIPO;
  const numero = m[2].replace(/\D/g, '');
  const pausar = m[1].toLowerCase() === 'pausar';
  await memoria.ponerHumano(numero, pausar);
  return pausar
    ? `Listo: el asistente no le responde a +${numero}. Atendelo vos.`
    : `Listo: el asistente vuelve a responderle a +${numero}.`;
}

/**
 * POST de Meta. Valida la firma y devuelve enseguida { status, trabajo }:
 * hay que responder `status` a Meta YA y dejar `trabajo` corriendo en segundo plano.
 */
export async function recibirWebhook({ crudo, firma, config, memoria, whatsapp, agente }) {
  if (!(await firmaValida(crudo, firma, config.whatsapp.appSecret))) {
    console.warn('[webhook] firma inválida: se descarta');
    return { status: 401, trabajo: null };
  }
  let body;
  try { body = JSON.parse(new TextDecoder().decode(crudo)); } catch { return { status: 200, trabajo: null }; }
  const mensajes = extraerMensajes(body);
  if (!mensajes.length) return { status: 200, trabajo: null }; // avisos de estado y otros eventos

  const trabajo = (async () => {
    // Mensajes del mismo cliente, en orden; clientes distintos, en paralelo.
    const porCliente = new Map();
    for (const m of mensajes) {
      if (!porCliente.has(m.telefono)) porCliente.set(m.telefono, []);
      porCliente.get(m.telefono).push(m);
    }
    await Promise.all([...porCliente.values()].map(async (lista) => {
      for (const msg of lista) {
        try {
          if (!(await memoria.marcarProcesado(msg.wamid))) continue; // repetido
          whatsapp.marcarLeido(msg.wamid).catch(() => {});
          const respuesta = config.numeroEquipo && msg.telefono === config.numeroEquipo
            ? await comandoEquipo(msg.texto, memoria)
            : await agente.responder(msg);
          if (respuesta) await whatsapp.enviarTexto(msg.telefono, respuesta);
        } catch (err) {
          console.error(`[${msg.telefono}]`, err.message);
        }
      }
    }));
  })();
  return { status: 200, trabajo };
}

/** Texto del aviso que recibe el equipo cuando el asistente deriva. */
export function textoAvisoEquipo(c, motivo) {
  return [
    '🔔 Cliente para atender',
    `Nombre: ${c.nombre || c.perfil || 'sin nombre'}`,
    `WhatsApp: +${c.telefono}`,
    c.busca && `Busca: ${c.busca}`,
    c.presupuesto && `Presupuesto: ${c.presupuesto}`,
    c.plazo && `Plazo: ${c.plazo}`,
    `Motivo: ${motivo}`,
    `Escribile: https://wa.me/${c.telefono}`,
    `Cuando termines, mandá: activar ${c.telefono}`,
  ].filter(Boolean).join('\n');
}
