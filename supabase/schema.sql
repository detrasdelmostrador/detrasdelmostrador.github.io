-- Detrás del Mostrador · base de datos del servicio con abono (Supabase / Postgres)
-- Se pega entero en Supabase > SQL Editor > New query > Run. Se puede correr más de una vez.

-- ---------- Tablas ----------
create table if not exists public.comercios (
  id            uuid primary key default gen_random_uuid(),
  owner         uuid not null unique references auth.users(id) on delete cascade,
  email         text,
  nombre        text not null,
  rubro         text default '',
  barrio        text default '',
  telefono      text default '',
  plan          text not null default 'barrio' check (plan in ('barrio', 'empresa')),
  servicio      text default '',          -- qué servicio contrató (lo elige el admin)
  precio        numeric not null default 0,  -- abono mensual de ESTE comercio (lo pone el admin)
  prueba_hasta  timestamptz not null default now() + interval '14 days',
  pago_hasta    timestamptz,
  mp_preapproval text,
  mp_estado     text,
  acepta_ver    boolean not null default true,  -- aceptó que Detrás del Mostrador vea sus números
  nota_admin    text default '',
  creado        timestamptz not null default now()
);

create table if not exists public.datos (
  comercio_id   uuid primary key references public.comercios(id) on delete cascade,
  estado        jsonb not null default '{}'::jsonb,  -- todo lo de la app (movimientos, clientes, stock...)
  kpis          jsonb not null default '{}'::jsonb,  -- resumen chico para el panel del dueño
  actualizado   timestamptz not null default now()
);

create table if not exists public.pagos (
  id            bigint generated always as identity primary key,
  comercio_id   uuid not null references public.comercios(id) on delete cascade,
  monto         numeric not null default 0,
  meses         int not null default 1,
  medio         text not null default 'mercadopago',  -- mercadopago | efectivo | transferencia
  ref           text unique,                           -- id del pago en Mercado Pago (evita duplicados)
  creado        timestamptz not null default now()
);

create table if not exists public.admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);

-- ---------- Funciones ----------
create or replace function public.es_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from admins where user_id = auth.uid());
$$;

create or replace function public.mi_comercio_vigente(cid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from comercios c where c.id = cid and c.owner = auth.uid()
                 and (c.prueba_hasta > now() or coalesce(c.pago_hasta, '-infinity') > now() - interval '3 days'));
$$;

-- Alta del comercio: la prueba gratis la pone el servidor, no el celular
create or replace function public.crear_comercio(p_nombre text, p_rubro text, p_barrio text, p_telefono text, p_acepta boolean)
returns public.comercios
language plpgsql security definer set search_path = public as $$
declare c comercios;
begin
  if auth.uid() is null then raise exception 'Tenés que entrar con tu email'; end if;
  select * into c from comercios where owner = auth.uid();
  if found then return c; end if;
  insert into comercios (owner, email, nombre, rubro, barrio, telefono, acepta_ver)
  values (auth.uid(), auth.jwt() ->> 'email', left(p_nombre, 60), left(coalesce(p_rubro, ''), 40),
          left(coalesce(p_barrio, ''), 60), left(coalesce(p_telefono, ''), 30), coalesce(p_acepta, true))
  returning * into c;
  return c;
end $$;

-- Pago a mano (efectivo o transferencia), solo el dueño del servicio
create or replace function public.registrar_pago(p_comercio uuid, p_meses int, p_monto numeric, p_medio text)
returns public.comercios
language plpgsql security definer set search_path = public as $$
declare c comercios;
begin
  if not es_admin() then raise exception 'Solo el administrador'; end if;
  update comercios
     set pago_hasta = greatest(coalesce(pago_hasta, now()), now()) + make_interval(months => p_meses)
   where id = p_comercio returning * into c;
  insert into pagos (comercio_id, monto, meses, medio) values (p_comercio, coalesce(p_monto, 0), p_meses, p_medio);
  return c;
end $$;

-- Servicio y precio de cada comercio, según lo que contrate
create or replace function public.set_abono(p_comercio uuid, p_servicio text, p_precio numeric, p_plan text)
returns public.comercios
language plpgsql security definer set search_path = public as $$
declare c comercios;
begin
  if not es_admin() then raise exception 'Solo el administrador'; end if;
  update comercios set servicio = left(coalesce(p_servicio, ''), 80), precio = greatest(coalesce(p_precio, 0), 0),
         plan = case when p_plan in ('barrio', 'empresa') then p_plan else plan end
   where id = p_comercio returning * into c;
  return c;
end $$;

create or replace function public.extender_prueba(p_comercio uuid, p_dias int)
returns public.comercios
language plpgsql security definer set search_path = public as $$
declare c comercios;
begin
  if not es_admin() then raise exception 'Solo el administrador'; end if;
  update comercios set prueba_hasta = greatest(prueba_hasta, now()) + make_interval(days => p_dias)
   where id = p_comercio returning * into c;
  return c;
end $$;

-- ---------- Seguridad: cada comercio ve solo lo suyo; el admin ve todo ----------
alter table public.comercios enable row level security;
alter table public.datos     enable row level security;
alter table public.pagos     enable row level security;
alter table public.admins    enable row level security;

drop policy if exists comercios_ver on public.comercios;
create policy comercios_ver on public.comercios for select using (owner = auth.uid() or es_admin());
drop policy if exists comercios_editar on public.comercios;
create policy comercios_editar on public.comercios for update using (owner = auth.uid() or es_admin());
revoke update on public.comercios from authenticated, anon;
grant update (nombre, rubro, barrio, telefono, acepta_ver) on public.comercios to authenticated;
revoke insert, delete on public.comercios from authenticated, anon;

drop policy if exists datos_ver on public.datos;
create policy datos_ver on public.datos for select
  using (exists (select 1 from comercios c where c.id = comercio_id and (c.owner = auth.uid() or (es_admin() and c.acepta_ver))));
drop policy if exists datos_subir on public.datos;
create policy datos_subir on public.datos for insert with check (mi_comercio_vigente(comercio_id));
drop policy if exists datos_actualizar on public.datos;
create policy datos_actualizar on public.datos for update
  using (mi_comercio_vigente(comercio_id)) with check (mi_comercio_vigente(comercio_id));

drop policy if exists pagos_ver on public.pagos;
create policy pagos_ver on public.pagos for select
  using (es_admin() or exists (select 1 from comercios c where c.id = comercio_id and c.owner = auth.uid()));

drop policy if exists admins_ver on public.admins;
create policy admins_ver on public.admins for select using (user_id = auth.uid());

grant execute on function public.crear_comercio(text, text, text, text, boolean) to authenticated;
grant execute on function public.registrar_pago(uuid, int, numeric, text) to authenticated;
grant execute on function public.extender_prueba(uuid, int) to authenticated;
grant execute on function public.set_abono(uuid, text, numeric, text) to authenticated;

-- Si la base ya estaba creada antes de esta versión:
alter table public.comercios add column if not exists servicio text default '';
alter table public.comercios add column if not exists precio numeric not null default 0;

-- ---------- Después de entrar una vez al panel con tu email, corré esto (cambiá el email): ----------
-- insert into public.admins (user_id) select id from auth.users where email = 'TU-EMAIL@gmail.com';
