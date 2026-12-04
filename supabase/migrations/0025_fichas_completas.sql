-- =====================================================================
-- 0025 · Fichas que convencen (versión 14, fase 45.1; plan en docs/PLAN-V14.md)
--   - Platos o servicios estrella («Qué pedir» / «Lo más pedido»): hasta 3 por ficha, con nombre y precio opcional.
--     Tabla aparte (place_dishes) para que cada nombre pase por el filtro de palabras (0006) y tenga su tope.
--   - Accesibilidad (rampa, baño adaptado) y formas de pago (efectivo, tarjeta, transferencia): listas fijas en places.
--   - El horario por día YA existe (places.opening_hours, 0007, y src/lib/horario.ts): no se crea nada nuevo.
-- Todo es opcional y lo escribe solo el servidor (clave de servicio), después de comprobar que la ficha es de la
-- cuenta: no se da permiso de escritura a nadie con la clave pública. Las fichas que no llenen nada se ven igual que hoy.
-- =====================================================================

alter table public.places
  add column accessibility   text[] not null default '{}'
    check (cardinality(accessibility) <= 2 and accessibility <@ array['rampa', 'bano_adaptado']::text[]),
  add column payment_methods text[] not null default '{}'
    check (cardinality(payment_methods) <= 3 and payment_methods <@ array['efectivo', 'tarjeta', 'transferencia']::text[]);

-- El público lo lee junto con el resto de la ficha publicada (la política de lectura de places ya limita a publicados)
grant select (accessibility, payment_methods) on public.places to anon, authenticated;

-- ---------- Platos o servicios estrella ----------
create table public.place_dishes (
  place_id  uuid not null references public.places (id) on delete cascade,
  position  smallint not null check (position between 1 and 3),
  name      text not null check (char_length(name) between 2 and 60),
  price_usd numeric(6, 2) check (price_usd >= 0 and price_usd <= 1000),
  primary key (place_id, position)
);

alter table public.place_dishes enable row level security;

-- Se ven solo los de fichas publicadas
create policy "lectura de publicados" on public.place_dishes for select
  using (exists (select 1 from public.places p where p.id = place_id and p.status = 'publicado'));

revoke all on public.place_dishes from anon, authenticated;
grant select on public.place_dishes to anon, authenticated;

-- Filtro de palabras (0006): sin teléfonos, enlaces ni groserías en el nombre
create function public.revisar_plato()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' or new.name is distinct from old.name then perform public.revisar_campo('plato', new.name, true); end if;
  return new;
end;
$$;
revoke execute on function public.revisar_plato() from public, anon, authenticated;
create trigger revisar_plato before insert or update on public.place_dishes
  for each row execute function public.revisar_plato();

-- Reemplazar todos los platos de una ficha en UNA transacción (como guardar_paradas, 0024): si algo falla, quedan los
-- que había. De 0 a 3 (0 = quitar todos). Los precios van en el mismo orden que los nombres (null = sin precio).
create function public.guardar_platos(lugar uuid, nombres text[], precios numeric[])
returns void
language plpgsql
set search_path = ''
as $$
begin
  if cardinality(nombres) > 3 then
    raise exception 'platos_cantidad' using hint = 'Hasta 3 platos o servicios';
  end if;
  if cardinality(nombres) is distinct from cardinality(precios) then
    raise exception 'platos_desparejos' using hint = 'Cada nombre lleva su precio (o null)';
  end if;
  perform pg_advisory_xact_lock(hashtext('platos:' || lugar::text));
  delete from public.place_dishes where place_id = lugar;
  if cardinality(nombres) > 0 then
    insert into public.place_dishes (place_id, position, name, price_usd)
      select lugar, l.n::smallint, l.nombre, l.precio from unnest(nombres, precios) with ordinality as l(nombre, precio, n);
  end if;
end;
$$;
revoke execute on function public.guardar_platos(uuid, text[], numeric[]) from public, anon, authenticated;
grant execute on function public.guardar_platos(uuid, text[], numeric[]) to service_role;
