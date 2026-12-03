# Servicio con abono: cómo se activa

Mientras `app/nube-config.js` tenga `supabaseUrl` vacío, la app sigue como siempre (todo en el celular, sin cuenta).
Para ver cómo queda sin configurar nada:

- App con cuenta y abono: https://detrasdelmostrador.github.io/app/?nube=demo
- Panel del dueño: https://detrasdelmostrador.github.io/panel/?demo=1

## 1. Supabase (base de datos y cuentas, plan gratis)
1. Crear cuenta en https://supabase.com con el Gmail del negocio → **New project** (región São Paulo).
2. **SQL Editor → New query** → pegar `supabase/schema.sql` → **Run**.
3. **Authentication → Emails → Magic Link**: cambiar el texto para que muestre el código: `Tu código es {{ .Token }}`.
4. **Authentication → URL Configuration**: Site URL `https://detrasdelmostrador.github.io/app/`.
5. **Project Settings → API**: copiar *Project URL* y *anon public key* a `app/nube-config.js`.
6. Entrar una vez a `/panel/` con tu email y correr en SQL Editor:
   `insert into public.admins (user_id) select id from auth.users where email = 'TU-EMAIL';`

## 2. Mercado Pago (cobro mensual)
1. https://www.mercadopago.com.ar/developers → **Tus integraciones → Crear aplicación** (Suscripciones).
2. Copiar el **Access Token de producción** (APP_USR-…). Es secreto: va solo en Supabase, nunca en la página.
3. En Supabase: **Edge Functions → Secrets**: `MP_ACCESS_TOKEN` y `APP_URL` (el precio de cada comercio lo elegís en el panel).
4. Desplegar las funciones `mp-suscribir` y `mp-webhook` (esta última con `--no-verify-jwt`).
5. En Mercado Pago → **Webhooks**: URL `https://<proyecto>.supabase.co/functions/v1/mp-webhook`, evento *Planes y suscripciones*.

## Cómo funciona
- Cada comercio entra con su email y un código de 6 números. La prueba gratis la pone el servidor.
- Los datos siguen guardándose en el celular (anda sin internet) y se suben a la nube unos segundos después de cada cambio.
- Si no paga, la app muestra la pantalla de pago (con 3 días de gracia). Los datos no se borran.
- El precio depende del servicio de cada cliente: en el panel, ficha del comercio → **Servicio y abono**.
- Pagos en efectivo o transferencia: en el panel, botón **Cobrar**.
- Cada comercio solo ve lo suyo. El panel solo muestra números de los comercios que aceptaron compartirlos.
