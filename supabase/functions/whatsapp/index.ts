// Función de Supabase: el webhook de WhatsApp en línea 24/7 con HTTPS.
// URL para Meta: https://<proyecto>.supabase.co/functions/v1/whatsapp
//
//   GET  /whatsapp          → verificación de Meta (hub.mode, hub.verify_token, hub.challenge)
//   POST /whatsapp          → mensajes: valida la firma, responde 200 YA y procesa en segundo plano
//   GET  /whatsapp/salud    → estado y qué claves faltan (solo nombres, nunca valores)
//   POST /whatsapp/prueba   → conversación de prueba: no envía WhatsApp ni reserva (requiere PRUEBA_TOKEN)
//
// La lógica está en src/ (la misma que se prueba localmente con `npm test`).

import { crearClienteWhatsApp } from './src/whatsapp.js';
import { crearClienteCalcom } from './src/calcom.js';
import { crearAgente } from './src/agente.js';
import { crearMemoriaSupabase } from './src/memoria-supabase.js';
import { verificarSuscripcion, recibirWebhook, textoAvisoEquipo } from './src/nucleo.js';

declare const EdgeRuntime: { waitUntil(p: Promise<unknown>): void };

const env = (k: string, def = '') => Deno.env.get(k) || def;
const LIMITE_CUERPO = 3 * 1024 * 1024;

const config = {
  whatsapp: {
    phoneNumberId: env('WHATSAPP_PHONE_NUMBER_ID'),
    token: env('WHATSAPP_TOKEN'),
    appSecret: env('WHATSAPP_APP_SECRET'),
    verifyToken: env('WHATSAPP_VERIFY_TOKEN'),
    graphVersion: env('GRAPH_API_VERSION', 'v27.0'),
    graphBase: 'https://graph.facebook.com',
  },
  openrouter: {
    apiKey: env('OPENROUTER_API_KEY'),
    modelo: env('MODELO', 'anthropic/claude-sonnet-5.5'),
    base: 'https://openrouter.ai/api/v1',
  },
  calcom: { apiKey: env('CALCOM_API_KEY'), eventTypeId: env('CALCOM_EVENT_TYPE_ID'), base: 'https://api.cal.com' },
  zonaHoraria: env('ZONA_HORARIA', 'America/Argentina/Mendoza'),
  numeroEquipo: env('NUMERO_EQUIPO').replace(/\D/g, ''),
};

const OBLIGATORIAS = ['WHATSAPP_PHONE_NUMBER_ID', 'WHATSAPP_TOKEN', 'WHATSAPP_APP_SECRET', 'WHATSAPP_VERIFY_TOKEN', 'OPENROUTER_API_KEY', 'CALCOM_API_KEY', 'CALCOM_EVENT_TYPE_ID', 'NUMERO_EQUIPO'];

const memoria = crearMemoriaSupabase({
  url: env('SUPABASE_URL'),
  clave: env('SUPABASE_SERVICE_ROLE_KEY'),
});
const whatsapp = crearClienteWhatsApp(config.whatsapp);
const calcom = crearClienteCalcom({ ...config.calcom, zonaHoraria: config.zonaHoraria });
const leerPrompt = () => memoria.leerPrompt();
const agente = crearAgente({
  config, memoria, calcom, leerPrompt,
  avisarEquipo: (c: Record<string, string>, motivo: string) => whatsapp.enviarTexto(config.numeroEquipo, textoAvisoEquipo(c, motivo)),
});

const texto = (cuerpo: string, status = 200) => new Response(cuerpo, { status, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
const json = (obj: unknown, status = 200) => new Response(JSON.stringify(obj, null, 2), { status, headers: { 'Content-Type': 'application/json; charset=utf-8' } });

Deno.serve(async (req: Request) => {
  const url = new URL(req.url);
  const ruta = url.pathname.replace(/^.*?\/whatsapp/, '') || '/';

  if (req.method === 'GET' && (ruta === '/' || ruta === '')) {
    const r = verificarSuscripcion(url.searchParams, config.whatsapp.verifyToken);
    return texto(r.cuerpo, r.status);
  }

  if (req.method === 'GET' && ruta === '/salud') {
    const faltan = OBLIGATORIAS.filter((k) => !Deno.env.get(k));
    return json({ ok: true, modelo: config.openrouter.modelo, zona_horaria: config.zonaHoraria, faltan_claves: faltan });
  }

  if (req.method === 'POST' && (ruta === '/' || ruta === '')) {
    const crudo = new Uint8Array(await req.arrayBuffer());
    if (crudo.length > LIMITE_CUERPO) return texto('', 413);
    const r = await recibirWebhook({ crudo, firma: req.headers.get('x-hub-signature-256'), config, memoria, whatsapp, agente });
    if (r.trabajo) EdgeRuntime.waitUntil(r.trabajo);
    return texto('', r.status); // a Meta se le responde YA
  }

  if (req.method === 'POST' && ruta === '/prueba') {
    const token = env('PRUEBA_TOKEN');
    if (token.length < 24 || req.headers.get('x-prueba-token') !== token) return texto('', 403);
    const { telefono, perfil, texto: mensaje } = await req.json();
    if (!/^54900000000\d{2}$/.test(String(telefono))) return json({ error: 'Usá un número de prueba 54900000000NN' }, 400);
    const avisos: string[] = [];
    const herramientas: unknown[] = [];
    const agentePrueba = crearAgente({
      config, memoria, leerPrompt,
      calcom: {
        horariosLibres: (d: Date, h: Date) => calcom.horariosLibres(d, h), // agenda REAL (solo lectura)
        reservar: async (datos: { inicio: string }) => { herramientas.push({ reserva_simulada: datos }); return { uid: 'prueba', inicio: datos.inicio, estado: 'simulada: no se reservó' }; },
      },
      avisarEquipo: async (c: Record<string, string>, motivo: string) => { avisos.push(textoAvisoEquipo(c, motivo)); },
    });
    const t0 = Date.now();
    const respuesta = await agentePrueba.responder({ telefono, perfil: perfil || 'Prueba', texto: String(mensaje).slice(0, 2000) });
    return json({ respuesta, aviso_equipo: avisos, herramientas, segundos: (Date.now() - t0) / 1000 });
  }

  return texto('', 404);
});
