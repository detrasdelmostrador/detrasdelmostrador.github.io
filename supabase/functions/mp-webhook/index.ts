// Recibe los avisos de Mercado Pago. No confía en lo que llega: vuelve a consultar
// a Mercado Pago con nuestro token y recién ahí extiende el abono un mes.
// En Mercado Pago > Tus integraciones > Webhooks poné esta URL:
//   https://<tu-proyecto>.supabase.co/functions/v1/mp-webhook
// y marcá los eventos "Planes y suscripciones". Desplegar con --no-verify-jwt.
import { createClient } from "npm:@supabase/supabase-js@2.45.4";

const MP = "https://api.mercadopago.com";
const mpGet = async (path: string) => {
  const r = await fetch(MP + path, { headers: { Authorization: `Bearer ${Deno.env.get("MP_ACCESS_TOKEN")}` } });
  return r.ok ? r.json() : null;
};

Deno.serve(async (req) => {
  const url = new URL(req.url);
  let body: any = {};
  try { body = await req.json(); } catch { /* algunos avisos vienen por query */ }
  const tipo = body.type ?? url.searchParams.get("type") ?? url.searchParams.get("topic") ?? "";
  const id = String(body?.data?.id ?? url.searchParams.get("data.id") ?? url.searchParams.get("id") ?? "");
  if (!id) return new Response("ok");

  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

  if (tipo === "subscription_preapproval") {
    const pre = await mpGet(`/preapproval/${id}`);
    if (pre?.external_reference) {
      await sb.from("comercios").update({ mp_preapproval: pre.id, mp_estado: pre.status }).eq("id", pre.external_reference);
    }
  }

  if (tipo === "subscription_authorized_payment") {
    const pago = await mpGet(`/authorized_payments/${id}`);
    const aprobado = pago && (pago.status === "processed" || pago?.payment?.status === "approved");
    if (aprobado) {
      const pre = await mpGet(`/preapproval/${pago.preapproval_id}`);
      const cid = pre?.external_reference;
      if (cid) {
        // ref única: si Mercado Pago avisa dos veces, no se suma dos veces
        const { error } = await sb.from("pagos").insert({
          comercio_id: cid, monto: pago.transaction_amount ?? 0, meses: 1, medio: "mercadopago", ref: String(pago.id),
        });
        if (!error) {
          const { data: c } = await sb.from("comercios").select("pago_hasta").eq("id", cid).single();
          const base = Math.max(Date.now(), c?.pago_hasta ? Date.parse(c.pago_hasta) : 0);
          const hasta = new Date(base); hasta.setMonth(hasta.getMonth() + 1);
          await sb.from("comercios").update({ pago_hasta: hasta.toISOString(), mp_estado: "authorized" }).eq("id", cid);
        }
      }
    }
  }
  return new Response("ok");
});
