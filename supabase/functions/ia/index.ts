// IA incluida en el abono: la app le pide acá a Claude, con la clave del negocio guardada en el servidor.
// Los comercios no cargan ninguna clave. Solo pasa si la prueba o el abono están vigentes, y con un límite por día.
// Variables (Supabase > Edge Functions > Secrets):
//   ANTHROPIC_API_KEY  clave de Claude (console.anthropic.com). Secreta: nunca va en la página.
//   IA_LIMITE_DIA      usos de IA por comercio por día con abono pago (opcional, 30 si no está)
//   IA_LIMITE_PRUEBA   usos de IA por día durante la prueba gratis (opcional, 5 si no está)
import { createClient } from "npm:@supabase/supabase-js@2.45.4";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const MODELOS = ["claude-opus-5-5"]; // los que usa la app; cualquier otro se rechaza
const MAX_TOKENS = 12000;
const GRACIA_DIAS = 3;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const json = (b: unknown, status = 200) =>
    new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });
  const error = (message: string, status: number) => json({ error: { message } }, status);
  try {
    const key = Deno.env.get("ANTHROPIC_API_KEY");
    if (!key) return error("La IA todavía no está activada en el servidor.", 503);

    const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
    });
    const { data: { user } } = await sb.auth.getUser();
    if (!user) return error("Entrá con tu email para usar la IA.", 401);
    const { data: c } = await sb.from("comercios").select("id, prueba_hasta, pago_hasta").eq("owner", user.id).single();
    if (!c) return error("No encontramos tu comercio.", 404);
    const ahora = Date.now();
    const pago = !!c.pago_hasta && Date.parse(c.pago_hasta) + GRACIA_DIAS * 864e5 > ahora;
    const enPrueba = !pago && Date.parse(c.prueba_hasta) > ahora;
    if (!pago && !enPrueba) return error("Tu abono está vencido. Pagalo desde Ajustes para seguir usando la IA.", 402);

    const pedido = await req.json();
    if (!MODELOS.includes(pedido?.model)) return error("Modelo no permitido.", 400);
    if (!Array.isArray(pedido.messages)) return error("Pedido inválido.", 400);
    // Solo pasan los campos que usa la app. Así nadie puede sumar herramientas pagas
    // (búsqueda web, ejecución de código, etc.) que se cobrarían de la clave del negocio.
    const body: Record<string, unknown> = {
      model: pedido.model,
      max_tokens: Math.min(Number(pedido.max_tokens) || 4000, MAX_TOKENS),
      messages: pedido.messages,
    };
    if (pedido.system !== undefined) body.system = pedido.system;
    if (pedido.fallbacks !== undefined) body.fallbacks = pedido.fallbacks;
    const oc = pedido.output_config;
    if (oc && typeof oc === "object") {
      body.output_config = {
        ...(oc.effort !== undefined && { effort: oc.effort }),
        ...(oc.format !== undefined && { format: oc.format }),
      };
    }

    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    // En la prueba gratis el tope es más bajo: registrarse con muchos emails no puede gastar la clave del negocio.
    const limite = enPrueba
      ? Number(Deno.env.get("IA_LIMITE_PRUEBA")) || 5
      : Number(Deno.env.get("IA_LIMITE_DIA")) || 30;
    const { data: puede, error: e } = await admin.rpc("ia_contar", { p_comercio: c.id, p_limite: limite });
    if (e) return error("No se pudo usar la IA ahora. Probá de nuevo en un rato.", 500);
    if (!puede) {
      return error(enPrueba
        ? `En la prueba gratis la IA se puede usar ${limite} veces por día. Con el abono son más. Mañana se renueva.`
        : `Llegaste a ${limite} usos de IA por hoy. Mañana se renueva.`, 429);
    }

    const r = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "content-type": "application/json", "x-api-key": key, "anthropic-version": "2026-10-21",
        "anthropic-beta": "server-side-fallback-2026-07-01",
      },
      body: JSON.stringify(body),
    });
    const out = await r.text();
    // Un error de la clave del negocio no es culpa del comercio: no le pedimos que revise "su" clave.
    if (r.status === 401 || r.status === 403 || r.status === 402) return error("La IA no está disponible ahora. Avisanos por WhatsApp.", 503);
    return new Response(out, { status: r.status, headers: { ...cors, "Content-Type": "application/json" } });
  } catch (_e) {
    return error("No se pudo usar la IA ahora. Probá de nuevo en un rato.", 500);
  }
});
