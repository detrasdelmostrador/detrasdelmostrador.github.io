// Crea la suscripción mensual en Mercado Pago para el comercio que está logueado
// y devuelve el link de pago. Variables (Supabase > Edge Functions > Secrets):
//   MP_ACCESS_TOKEN  token de producción de Mercado Pago (APP_USR-...)
//   APP_URL          https://detrasdelmostrador.github.io/app/
import { createClient } from "npm:@supabase/supabase-js@2.45.4";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const json = (b: unknown, status = 200) =>
    new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });
  try {
    const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
    });
    const { data: { user } } = await sb.auth.getUser();
    if (!user) return json({ error: "Entrá con tu email primero" }, 401);
    const { data: c } = await sb.from("comercios").select("*").eq("owner", user.id).single();
    if (!c) return json({ error: "No encontramos tu comercio" }, 404);

    // Cada comercio paga el precio de su servicio, que pone el admin en el panel
    const precio = Number(c.precio) || 0;
    if (precio <= 0) return json({ error: "Todavía no tenés un servicio elegido. Escribinos por WhatsApp y lo armamos." }, 400);
    const r = await fetch("https://api.mercadopago.com/preapproval", {
      method: "POST",
      headers: { Authorization: `Bearer ${Deno.env.get("MP_ACCESS_TOKEN")}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        reason: `Detrás del Mostrador · ${c.servicio || "Abono mensual"} · ${c.nombre}`,
        external_reference: c.id,
        payer_email: user.email,
        back_url: Deno.env.get("APP_URL") ?? "https://detrasdelmostrador.github.io/app/",
        auto_recurring: { frequency: 1, frequency_type: "months", transaction_amount: precio, currency_id: "ARS" },
        status: "pending",
      }),
    });
    const mp = await r.json();
    if (!r.ok || !mp.init_point) return json({ error: "Mercado Pago no respondió bien", detalle: mp }, 502);

    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    await admin.from("comercios").update({ mp_preapproval: mp.id, mp_estado: mp.status }).eq("id", c.id);
    return json({ url: mp.init_point });
  } catch (e) {
    return json({ error: String(e) }, 500);
  }
});
