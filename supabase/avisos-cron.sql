-- Detrás del Mostrador · avisos automáticos todos los días a las 10 de la mañana (hora de Mendoza = 13 UTC).
-- Pegar en Supabase > SQL Editor DESPUÉS de desplegar la función "avisos" y cargar el secreto AVISOS_TOKEN.
-- Antes de correrlo, cambiá TU-PROYECTO y TU-AVISOS-TOKEN (el mismo valor que pusiste en Edge Functions > Secrets).

create extension if not exists pg_cron;
create extension if not exists pg_net;

-- La clave queda guardada en el Vault de Supabase (cifrada), no escrita en el cron.
select vault.create_secret('TU-AVISOS-TOKEN', 'avisos_token')
where not exists (select 1 from vault.secrets where name = 'avisos_token');

select cron.unschedule('avisos-diarios') where exists (select 1 from cron.job where jobname = 'avisos-diarios');
select cron.schedule('avisos-diarios', '0 13 * * *', $$
  select net.http_post(
    url := 'https://TU-PROYECTO.supabase.co/functions/v1/avisos',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-avisos-token', (select decrypted_secret from vault.decrypted_secrets where name = 'avisos_token')
    ),
    body := '{}'::jsonb
  );
$$);

-- Para ver si corrió:  select * from cron.job_run_details order by start_time desc limit 5;
-- Para ver qué se mandó: select * from public.avisos_enviados order by enviado desc limit 20;
-- Para apagarlo:       select cron.unschedule('avisos-diarios');
