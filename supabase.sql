-- Liquidación: pégalo completo en Supabase > SQL Editor y ejecútalo.
create sequence if not exists public.registros_version_seq;

create table if not exists public.registros (
  user_id uuid not null references auth.users (id),
  clave text not null,
  data jsonb,
  borrado boolean not null default false,
  version bigint not null,
  actualizado timestamptz not null default now(),
  primary key (user_id, clave)
);
create index if not exists registros_version on public.registros (user_id, version);

alter table public.registros enable row level security;
drop policy if exists "leer lo propio" on public.registros;
create policy "leer lo propio" on public.registros
  for select to authenticated using (user_id = (select auth.uid()));

-- Nadie escribe directo en la tabla: solo a través de guardar()
revoke all on public.registros from anon, authenticated, service_role;
grant select on public.registros to authenticated, service_role;
revoke all on sequence public.registros_version_seq from anon, authenticated;

-- Guarda un lote completo o nada. Rechaza si otro dispositivo cambió algún dato.
create or replace function public.guardar(p_cambios jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  yo uuid := auth.uid();
  c jsonb; actual bigint; nueva bigint; salida jsonb := '[]'::jsonb;
begin
  if yo is null then raise exception 'SIN_SESION'; end if;
  perform pg_advisory_xact_lock(hashtextextended(yo::text, 0));
  for c in select * from jsonb_array_elements(p_cambios) loop
    select r.version into actual from public.registros r
      where r.user_id = yo and r.clave = c->>'clave';
    if coalesce(actual, 0) <> (c->>'base')::bigint then raise exception 'CONFLICTO'; end if;
    nueva := nextval('public.registros_version_seq');
    insert into public.registros as r (user_id, clave, data, borrado, version)
      values (yo, c->>'clave', c->'data', (c->>'borrado')::boolean, nueva)
      on conflict (user_id, clave) do update
      set data = excluded.data, borrado = excluded.borrado, version = excluded.version, actualizado = now();
    salida := salida || jsonb_build_object('clave', c->>'clave', 'version', nueva);
  end loop;
  return salida;
end $$;
revoke all on function public.guardar(jsonb) from public, anon;
grant execute on function public.guardar(jsonb) to authenticated;
