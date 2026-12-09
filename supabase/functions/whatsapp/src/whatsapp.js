// Todo lo de WhatsApp Cloud API (Meta):
// - verificar la firma X-Hub-Signature-256
// - leer los mensajes que llegan al webhook
// - enviar respuestas
// Documentación: developers.facebook.com/docs/whatsapp/cloud-api

// Usa solo APIs web estándar (fetch y Web Crypto): corre igual en Node.js y en Supabase (Deno).

const enc = new TextEncoder();

/**
 * Comprueba que el cuerpo lo firmó Meta con la clave secreta de la app.
 * El encabezado llega como "sha256=<hex>" y se calcula sobre el cuerpo CRUDO (bytes tal cual llegaron).
 */
export async function firmaValida(cuerpoCrudo, encabezado, claveSecreta) {
  if (!encabezado || !claveSecreta || !encabezado.startsWith('sha256=')) return false;
  const clave = await crypto.subtle.importKey('raw', enc.encode(claveSecreta), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const bytes = typeof cuerpoCrudo === 'string' ? enc.encode(cuerpoCrudo) : cuerpoCrudo;
  const firma = new Uint8Array(await crypto.subtle.sign('HMAC', clave, bytes));
  const esperada = Array.from(firma, (b) => b.toString(16).padStart(2, '0')).join('');
  const recibida = encabezado.slice('sha256='.length).toLowerCase();
  if (recibida.length !== esperada.length) return false;
  let dif = 0; // comparación en tiempo constante
  for (let i = 0; i < esperada.length; i++) dif |= esperada.charCodeAt(i) ^ recibida.charCodeAt(i);
  return dif === 0;
}

const DESCRIPCION_TIPO = {
  image: 'una imagen',
  audio: 'un audio',
  video: 'un video',
  document: 'un documento',
  sticker: 'un sticker',
  location: 'una ubicación',
  contacts: 'un contacto',
};

/**
 * Saca del webhook solo los mensajes de clientes.
 * Los avisos de estado (sent, delivered, read) vienen en value.statuses y se ignoran.
 */
export function extraerMensajes(body) {
  const salida = [];
  if (body?.object !== 'whatsapp_business_account') return salida;
  for (const entry of body.entry || []) {
    for (const change of entry.changes || []) {
      if (change.field !== 'messages') continue;
      const v = change.value || {};
      const perfiles = new Map((v.contacts || []).map((c) => [c.wa_id || c.user_id, c.profile?.name]));
      for (const m of v.messages || []) {
        // Si el usuario usa "nombre de usuario", Meta puede omitir "from" y mandar solo el BSUID.
        const telefono = m.from || m.from_user_id;
        if (!m.id || !telefono) continue;
        let texto;
        if (m.type === 'text') texto = m.text?.body || '';
        else if (m.type === 'button') texto = m.button?.text || '';
        else if (m.type === 'interactive') {
          texto = m.interactive?.button_reply?.title || m.interactive?.list_reply?.title || '';
        } else {
          const desc = DESCRIPCION_TIPO[m.type] || 'un mensaje que no es texto';
          texto = `[El cliente envió ${desc}. El asistente solo puede leer texto.]`;
          if (m.type === 'image' && m.image?.caption) texto += ` Texto que acompaña: ${m.image.caption}`;
        }
        salida.push({
          wamid: m.id,
          telefono,
          perfil: perfiles.get(telefono) || null,
          tipo: m.type,
          texto,
        });
      }
    }
  }
  return salida;
}

export function crearClienteWhatsApp({ phoneNumberId, token, graphVersion, graphBase }) {
  const url = `${graphBase}/${graphVersion}/${phoneNumberId}/messages`;

  async function llamar(cuerpo) {
    const r = await fetch(url, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ messaging_product: 'whatsapp', ...cuerpo }),
    });
    const datos = await r.json().catch(() => ({}));
    if (!r.ok) {
      const err = new Error(`WhatsApp respondió ${r.status}: ${datos?.error?.message || 'sin detalle'}`);
      err.codigo = datos?.error?.code;
      throw err;
    }
    return datos;
  }

  return {
    /** Envía un texto. WhatsApp admite hasta 4096 caracteres por mensaje. */
    enviarTexto(para, texto) {
      return llamar({
        recipient_type: 'individual',
        to: para,
        type: 'text',
        text: { body: texto.slice(0, 4096), preview_url: false },
      });
    },
    /** Marca el mensaje del cliente como leído (los dos tildes azules). */
    marcarLeido(wamid) {
      return llamar({ status: 'read', message_id: wamid });
    },
  };
}
