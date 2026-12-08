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

## Marco legal (contrato, botón de baja) — 3 de diciembre de 2026
Volvé a correr `schema.sql` entero en **SQL Editor** (se puede correr más de una vez). Agrega:
- Columnas `terminos_version` y `terminos_fecha` en `comercios`, y la tabla `aceptaciones` (cada vez que alguien acepta el contrato: fecha, email, versión y dispositivo). Es la prueba de la firma electrónica.
- La tabla `solicitudes`: los pedidos del **Botón de baja** y del **Botón de arrepentimiento** de `/baja/`. Aparecen en Mi Panel, en "Para hacer hoy". **Hay que confirmarlos con el código dentro de las 24 horas.**
- Mientras no lo corras, la app sigue andando igual y `/baja/` manda el pedido por WhatsApp o email.
Si algún día cambiás el contrato: copiá la versión vieja a `legal/versiones/`, cambiá la fecha en `legal/index.html` y `terminosVersion` en `app/nube-config.js`. La app le pide a cada comercio que acepte la nueva.

## IA incluida en el abono — 7 de diciembre de 2026
Con esto los comercios usan la IA (leer facturas, preguntas, "Qué mirar primero") **sin sacar ninguna clave**: la pagás vos y va dentro del abono.
1. Sacá una clave en https://console.anthropic.com/settings/keys y cargale saldo. Ponele un **límite de gasto mensual** en *Limits* para dormir tranquilo.
2. Volvé a correr `schema.sql` entero en **SQL Editor** (agrega la tabla `ia_uso` y el límite diario).
3. **Edge Functions → Secrets**: `ANTHROPIC_API_KEY` = tu clave. Opcionales: `IA_LIMITE_DIA` (usos por día con abono pago, 30 si no lo ponés) e `IA_LIMITE_PRUEBA` (usos por día en la prueba gratis, 5 si no lo ponés).
4. Desplegar la función `ia` (con verificación de JWT, como `mp-suscribir`).

Cómo funciona:
- Solo la usan comercios con prueba o abono vigente (más 3 días de gracia). Si vence, la app le pide pagar.
- Cada comercio tiene un tope por día, más bajo durante la prueba gratis (así nadie gasta tu clave registrándose con muchos emails).
- El servidor solo deja pasar lo que usa la app: nadie puede sumar herramientas pagas (búsqueda web, ejecución de código). Cuántas veces la usó cada uno queda en la tabla `ia_uso`.
- Si un comercio cargó su propia clave en Ajustes, se usa esa y no gasta la tuya.
- Mientras la función no esté desplegada, los que no tienen clave propia ven "La IA no está disponible ahora".
