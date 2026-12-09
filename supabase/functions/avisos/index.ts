// Función de Supabase: avisos automáticos por WhatsApp a los comercios.
// La llama pg_cron una vez por día (ver supabase/avisos-cron.sql). Se despliega con --no-verify-jwt
// y se protege con la clave AVISOS_TOKEN (encabezado "x-avisos-token").
//
//   POST /avisos            → manda los avisos que tocan hoy
//   POST /avisos?prueba=1   → solo muestra qué mandaría (no envía nada ni lo anota)
//
// Avisos: bienvenida · faltan 3 días de prueba · se terminó la prueba · el abono vence en 3 días (pago a mano).
// Usan plantillas de WhatsApp aprobadas por Meta (fuera de las 24 h de charla, WhatsApp solo deja mandar plantillas).

import { createClient } from 'npm:@supabase/supabase-js@2.45.4';
import { avisosPendientes, mensajePlantilla, TIPOS } from './src/avisos.js';

const env = (k: string, def = '') => Deno.env.get(k) || def;
const json = (obj: unknown, status = 200) =>
  new Response(JSON.stringify(obj, null, 2), { status, headers: { 'Content-Type': 'application/json; charset=utf-8' } });

// Nombres de plantilla cambiables sin tocar código: AVISO_PLANTILLA_BIENVENIDA, AVISO_PLANTILLA_PRUEBA_3DIAS, ...
const plantillaDe = (tipo: string) => env(`AVISO_PLANTILLA_${tipo.toUpperCase()}`, (TIPOS as Record<string, { plantilla: string }>)[tipo].plantilla);

async function mandar(cuerpo: unknown) {
  const url = `https://graph.facebook.com/${env('GRAPH_API_VERSION', 'v27.0')}/${env('WHATSAPP_PHONE_NUMBER_ID')}/messages`;
  const r = await fetch(url, {
    method: 'POST',
    headers: { Authorization: `Bearer ${env('WHATSAPP_TOKEN')}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(cuerpo),
  });
  const datos = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`WhatsApp ${r.status}: ${datos?.error?.message || 'sin detalle'}`);
  return datos?.messages?.[0]?.id || '';
}

Deno.serve(async (req: Request) => {
  if (req.method !== 'POST') return json({ error: 'Usá POST' }, 405);
  const token = env('AVISOS_TOKEN');
  if (!token || req.headers.get('x-avisos-token') !== token) return json({ error: 'No autorizado' }, 401);

  const prueba = new URL(req.url).searchParams.get('prueba') === '1';
  const faltan = ['WHATSAPP_PHONE_NUMBER_ID', 'WHATSAPP_TOKEN'].filter((k) => !env(k));
  if (!prueba && faltan.length) return json({ error: 'Faltan claves', faltan }, 500);

  const sb = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'));
  const desde = new Date(Date.now() - 60 * 864e5).toISOString();

  const [com, env1, baj] = await Promise.all([
    sb.from('comercios').select('id, email, nombre, telefono, creado, prueba_hasta, pago_hasta, mp_estado')
      .or(`creado.gte.${desde},prueba_hasta.gte.${desde},pago_hasta.gte.${desde}`),
    sb.from('avisos_enviados').select('comercio_id, clave').gte('enviado', desde),
    sb.from('solicitudes').select('email'),
  ]);
  const error = com.error || env1.error || baj.error;
  if (error) return json({ error: error.message }, 500);

  const enviados = new Set((env1.data || []).map((r) => `${r.comercio_id}|${r.clave}`));
  const bajas = new Set((baj.data || []).map((r) => String(r.email || '').toLowerCase()));
  const { pendientes, omitidos } = avisosPendientes({
    comercios: com.data || [], enviados, bajas, caracteristica: env('CARACTERISTICA', '261'),
  });

  if (prueba) return json({ prueba: true, mandaria: pendientes.map(({ para, ...p }) => ({ ...p, para: '…' + para.slice(-4) })), omitidos });

  const resultado = [];
  for (const p of pendientes) {
    const plantilla = plantillaDe(p.tipo);
    let ok = true, detalle = '';
    try {
      detalle = await mandar(mensajePlantilla({ ...p, plantilla, idioma: env('AVISO_IDIOMA', 'es_AR') }));
    } catch (e) {
      ok = false; detalle = String((e as Error).message).slice(0, 300);
    }
    // Se anota aunque falle, para no reintentar todos los días un número que no tiene WhatsApp.
    await sb.from('avisos_enviados').insert({ comercio_id: p.comercio, tipo: p.tipo, clave: p.clave, ok, detalle });
    resultado.push({ comercio: p.comercio, tipo: p.tipo, ok, ...(ok ? {} : { error: detalle }) });
  }
  return json({ enviados: resultado.filter((r) => r.ok).length, fallidos: resultado.filter((r) => !r.ok), omitidos });
});
