-- Promemoria con gli ordini: alle 18 quelli di domani, alle 7 quelli di oggi.
-- Da incollare UNA volta in Supabase > SQL Editor e premere Run.
-- Si può rilanciare senza danni (per esempio per cambiare il token).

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

-- 2) Orologio preciso: alle 18 e alle 7 (ora italiana) fa partire il promemoria su GitHub.
create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;

create or replace function public.lancia_promemoria(p_quando text, p_ora int) returns void
language plpgsql security definer set search_path = public as $$
declare t text;
begin
  -- l'orologio è in ora inglese: si parte solo quando in Italia è l'ora giusta (solare o legale)
  if extract(hour from now() at time zone 'Europe/Rome') <> p_ora then return; end if;
  select valore into t from segreti where nome = 'github_token';
  if t is null or t like 'INCOLLA%' then return; end if;
  perform net.http_post(
    url := 'https://api.github.com/repos/lcanali0/ordini-backup/actions/workflows/promemoria.yml/dispatches',
    headers := jsonb_build_object('Authorization', 'Bearer ' || t, 'Accept', 'application/vnd.github+json',
      'User-Agent', 'ordini-laboratorio', 'X-GitHub-Api-Version', '2022-11-28', 'Content-Type', 'application/json'),
    body := jsonb_build_object('ref', 'main', 'inputs', jsonb_build_object('quando', p_quando, 'prova', 'false'))
  );
end $$;
revoke execute on function public.lancia_promemoria(text, int) from public, anon, authenticated;

select cron.schedule('promemoria-sera-a', '0 16 * * *', $$select public.lancia_promemoria('sera', 18)$$);
select cron.schedule('promemoria-sera-b', '0 17 * * *', $$select public.lancia_promemoria('sera', 18)$$);
select cron.schedule('promemoria-mattina-a', '0 5 * * *', $$select public.lancia_promemoria('mattina', 7)$$);
select cron.schedule('promemoria-mattina-b', '0 6 * * *', $$select public.lancia_promemoria('mattina', 7)$$);

-- 3) Il permesso per far partire il promemoria su GitHub.
--    Sostituisci INCOLLA_QUI_IL_TOKEN con il token di GitHub (resta tra le virgolette).
insert into public.segreti (nome, valore) values ('github_token', 'INCOLLA_QUI_IL_TOKEN')
on conflict (nome) do update set valore = excluded.valore where excluded.valore not like 'INCOLLA%';
