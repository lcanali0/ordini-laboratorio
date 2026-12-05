-- Avviso sul telefono con gli ordini: alle 18 quelli di domani, alle 7 quelli di oggi.
-- Niente la domenica sera e nei giorni di chiusura senza ordini (lo decide la funzione).
-- Da incollare UNA volta in Supabase > SQL Editor e premere Run, DOPO aver creato la funzione "promemoria".
-- Si può rilanciare senza danni.

-- 1) Avvisi sul telefono: elenco dei dispositivi che li hanno attivati.
create table if not exists public.push_iscrizioni (
  endpoint text primary key,
  dati jsonb not null,
  email text,
  dispositivo text,
  aggiornato timestamptz not null default now()
);
alter table public.push_iscrizioni enable row level security;

create or replace function public.iscrivi_push(p_dati jsonb, p_dispositivo text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not sono_ammesso() then raise exception 'Accesso non abilitato'; end if;
  insert into push_iscrizioni (endpoint, dati, email, dispositivo)
  values (p_dati ->> 'endpoint', p_dati, auth.jwt() ->> 'email', left(p_dispositivo, 200))
  on conflict (endpoint) do update set dati = excluded.dati, email = excluded.email,
    dispositivo = excluded.dispositivo, aggiornato = now();
end $$;

create or replace function public.togli_push(p_endpoint text) returns void
language sql security definer set search_path = public as $$
  delete from push_iscrizioni where endpoint = p_endpoint and sono_ammesso();
$$;

-- la chiave pubblica per gli avvisi (la crea da sola il primo promemoria)
create or replace function public.chiave_push() returns text
language sql stable security definer set search_path = public as $$
  select valore from segreti where nome = 'vapid_pubblica' and sono_ammesso();
$$;

-- 2) Orologio: alle 18 e alle 7 (ora italiana) fa partire la funzione "promemoria"
--    (Edge Function, da creare prima: vedi supabase/functions/promemoria/index.ts).
create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;

-- parola segreta tra l'orologio e la funzione: si crea da sola e resta solo nel database
insert into public.segreti (nome, valore) values ('promemoria_segreto', encode(extensions.gen_random_bytes(24), 'hex'))
on conflict (nome) do nothing;

create or replace function public.lancia_promemoria(p_quando text, p_ora int) returns void
language plpgsql security definer set search_path = public as $$
begin
  -- l'orologio è in ora inglese: si parte solo quando in Italia è l'ora giusta (solare o legale)
  if p_ora is not null and extract(hour from now() at time zone 'Europe/Rome') <> p_ora then return; end if;
  perform net.http_post(
    url := 'https://kzvzatvgpurjajijewyh.supabase.co/functions/v1/promemoria',
    headers := jsonb_build_object('Content-Type', 'application/json'),
    body := jsonb_build_object('quando', p_quando, 'segreto', (select valore from segreti where nome = 'promemoria_segreto')),
    timeout_milliseconds := 30000
  );
end $$;
revoke execute on function public.lancia_promemoria(text, int) from public, anon, authenticated;

select cron.schedule('promemoria-sera-a', '0 16 * * *', $$select public.lancia_promemoria('sera', 18)$$);
select cron.schedule('promemoria-sera-b', '0 17 * * *', $$select public.lancia_promemoria('sera', 18)$$);
select cron.schedule('promemoria-mattina-a', '0 5 * * *', $$select public.lancia_promemoria('mattina', 7)$$);
select cron.schedule('promemoria-mattina-b', '0 6 * * *', $$select public.lancia_promemoria('mattina', 7)$$);

-- 3) Prepara subito le chiavi per gli avvisi, così si possono attivare sui telefoni.
select public.lancia_promemoria('chiavi', null);
