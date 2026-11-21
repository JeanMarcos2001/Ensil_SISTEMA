-- =====================================================================================================================
-- 0033 · Limpieza de los avisos viejos de la campana, configurable
-- ---------------------------------------------------------------------------------------------------------------------
-- Los avisos de la campana (migración 0026) solo se agregaban y nunca se borraban: la tabla crece con cada envío despachado, cada recepción y cada
-- solicitud. La campana solo muestra los de los últimos 60 días, así que lo viejo solo ocupa espacio. Con esta migración:
--
--   · Cada cierto tiempo los avisos que pasaron su plazo se borran solos (con las marcas de «leído» que tenían). Se configura en Configuración → Sistema →
--     Limpieza de avisos: cuántos días se conservan (de 30 a 730; de partida, 90) y si se limpian solos. Un cambio queda con quién y cuándo.
--   · La limpieza corre **cuando alguien emite un aviso, como máximo una vez al día**: los avisos solo crecen cuando se emite uno, así que no se necesita un
--     reloj aparte (ni una extensión de la base). Nunca impide emitir el aviso: si la limpieza falla, el aviso se guarda igual.
--   · «Limpiar ahora» borra de inmediato lo vencido (hasta 5 000 por vez). Pide la función de configurar.
--   · Un aviso sigue sin poderse modificar ni borrar a mano: solo la función de limpieza borra, y solo avisos más viejos que el plazo (mínimo 30 días) y sus
--     marcas de leído. Vaciar la tabla sigue prohibido.
--   · Funciones nuevas del registro: «Ver la limpieza de avisos» (`cfg-avisos:view`) y «Configurar la limpieza de avisos» (`cfg-avisos:edit`). Las tiene el
--     Superusuario y la plantilla de Administración general; ningún rol ya cargado las recibe solo.
-- Los errores de negocio usan el código EN001: el sistema muestra su texto tal cual (está en español).
-- Para deshacer: supabase/deshacer/20261122200000_limpieza_de_avisos.down.sql
-- =====================================================================================================================

begin;

-- ---------------------------------------------------------------------------------------------------------------------
-- 1) La configuración (una sola fila)
-- ---------------------------------------------------------------------------------------------------------------------

create table public.configuracion_avisos (
  id                       boolean primary key default true check (id),
  limpieza_activa          boolean not null default true,
  conservar_dias           integer not null default 90 check (conservar_dias between 30 and 730),
  ultima_limpieza_en       timestamptz,
  ultima_limpieza_cantidad integer check (ultima_limpieza_cantidad is null or ultima_limpieza_cantidad >= 0),
  actualizado_en           timestamptz,
  actualizado_por          text
);
comment on table public.configuracion_avisos is 'Una sola fila: si los avisos viejos de la campana se borran solos y cuántos días se conservan. Se cambia con guardar_configuracion_avisos.';
insert into public.configuracion_avisos (id) values (true);

-- ---------------------------------------------------------------------------------------------------------------------
-- 2) Un aviso sigue sin modificarse ni borrarse, salvo por la limpieza (que solo borra)
-- ---------------------------------------------------------------------------------------------------------------------

create or replace function app.aviso_inmutable() returns trigger
language plpgsql set search_path = '' as $$
begin
  -- Solo `app.limpiar_avisos_viejos` abre esta puerta, y solo para borrar (nunca para modificar ni vaciar la tabla)
  if tg_op = 'DELETE' and coalesce(current_setting('app.limpiando_avisos', true), '') = 'si' then return old; end if;
  raise exception 'Un aviso no se modifica ni se borra.' using errcode = 'EN001';
end;
$$;

create or replace function app.aviso_lectura_inmutable() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' and coalesce(current_setting('app.limpiando_avisos', true), '') = 'si' then return old; end if;
  raise exception 'La marca de leído de un aviso no se modifica ni se borra.' using errcode = 'EN001';
end;
$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 3) La limpieza
-- ---------------------------------------------------------------------------------------------------------------------

-- Borra los avisos más viejos que `p_dias` (y sus marcas de leído), los más antiguos primero y hasta `p_maximo` por vez. Devuelve cuántos borró.
create function app.limpiar_avisos_viejos(p_dias integer, p_maximo integer default 5000) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_corte timestamptz;
  v_ids   text[];
  v_n     integer := 0;
begin
  if p_dias is null or p_dias < 30 then raise exception 'Los avisos se conservan al menos 30 días.' using errcode = 'EN001'; end if;
  v_corte := now() - make_interval(days => p_dias);
  select coalesce(array_agg(x.id), '{}') into v_ids
  from (select a.id from public.avisos a where a.creado_en < v_corte order by a.creado_en, a.id limit greatest(1, coalesce(p_maximo, 5000))) x;
  if cardinality(v_ids) > 0 then
    -- La puerta de los disparadores se abre solo dentro de esta operación (`true` = hasta que termine la transacción) y se vuelve a cerrar al terminar
    perform set_config('app.limpiando_avisos', 'si', true);
    delete from public.avisos_lecturas where aviso_id = any (v_ids);
    delete from public.avisos where id = any (v_ids);
    get diagnostics v_n = row_count;
    perform set_config('app.limpiando_avisos', 'no', true);
  end if;
  update public.configuracion_avisos set ultima_limpieza_en = now(), ultima_limpieza_cantidad = v_n where id;
  return v_n;
end;
$$;

-- La que corre sola al emitir un aviso: una vez al día, si está activada. Nunca impide emitir.
create function app.limpieza_automatica_de_avisos() returns void
language plpgsql security definer set search_path = '' as $$
declare
  c public.configuracion_avisos;
begin
  -- Si otra operación ya la está haciendo, no se espera
  if not pg_try_advisory_xact_lock(hashtextextended('ensil:limpieza:avisos', 0)) then return; end if;
  select * into c from public.configuracion_avisos x where x.id;
  if not found or not c.limpieza_activa then return; end if;
  if c.ultima_limpieza_en is not null and c.ultima_limpieza_en > now() - interval '1 day' then return; end if;
  perform app.limpiar_avisos_viejos(c.conservar_dias);
exception when others then
  -- La limpieza es una consecuencia: si falla, el aviso se guarda igual
  null;
end;
$$;

create or replace function public.emitir_aviso(
  p_evento text, p_titulo text, p_mensaje text, p_tipo text, p_alcance jsonb default '{}'::jsonb, p_referencia text default null, p_clave text default null
) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_ev       public.aviso_eventos;
  v_alc      jsonb := case when p_alcance is not null and jsonb_typeof(p_alcance) = 'object' then p_alcance else '{}'::jsonb end;
  v_destino  text := nullif(btrim(coalesce(v_alc->>'destino', '')), '');
  v_origen   text := nullif(btrim(coalesce(v_alc->>'origen', '')), '');
  v_asunto   text := nullif(btrim(coalesce(v_alc->>'asunto', '')), '');
  v_solic    uuid;
  v_solic_n  text := nullif(btrim(coalesce(v_alc->>'solicitante_nombre', '')), '');
  v_titulo   text := btrim(coalesce(p_titulo, ''));
  v_mensaje  text := btrim(coalesce(p_mensaje, ''));
  v_ref      text := nullif(btrim(coalesce(p_referencia, '')), '');
  v_clave    text := nullif(btrim(coalesce(p_clave, '')), '');
  v_lugar    text;
  v_alcanza  boolean := false;
  v_hay      boolean := false;
  v_n        integer;
  v_id       text;
begin
  if not app.acceso_vigente() then raise exception 'Su cuenta no puede emitir avisos.' using errcode = 'EN001'; end if;
  select * into v_ev from public.aviso_eventos e where e.id = p_evento;
  if not found or v_ev.disparo <> 'accion' then
    raise exception 'Ese aviso no existe o no se emite desde una acción.' using errcode = 'EN001';
  end if;
  -- Solo quien puede hacer lo que causa el aviso lo emite (las funciones que lo emiten salen del registro del sistema)
  perform app.exigir_alguna(v_ev.emiten, 'Su rol no puede emitir ese aviso.');

  if length(v_titulo) < 3 or length(v_titulo) > 120 then raise exception 'El título del aviso debe tener entre 3 y 120 letras.' using errcode = 'EN001'; end if;
  if length(v_mensaje) < 3 or length(v_mensaje) > 800 then raise exception 'El mensaje del aviso debe tener entre 3 y 800 letras.' using errcode = 'EN001'; end if;
  if p_tipo is null or p_tipo not in ('info', 'success', 'warning', 'danger') then raise exception 'El tipo del aviso no es válido.' using errcode = 'EN001'; end if;

  -- Quién lo pidió (si se indica por cuenta, esa cuenta debe existir)
  begin
    v_solic := nullif(btrim(coalesce(v_alc->>'solicitante', '')), '')::uuid;
  exception when invalid_text_representation then
    raise exception 'La cuenta de quien pidió el aviso no es válida.' using errcode = 'EN001';
  end;
  if v_solic is not null and not exists (select 1 from public.cuentas c where c.id = v_solic) then
    raise exception 'La cuenta de quien pidió el aviso no existe.' using errcode = 'EN001';
  end if;

  -- Los lugares del aviso existen y quien lo emite alcanza al menos uno (no se emiten avisos de sedes ajenas)
  foreach v_lugar in array array[v_destino, v_origen, v_asunto] loop
    continue when v_lugar is null;
    v_hay := true;
    if v_lugar like 'ALM-%' then
      if not exists (select 1 from public.almacenes a where a.id = v_lugar) then raise exception 'El almacén del aviso no existe.' using errcode = 'EN001'; end if;
      v_alcanza := v_alcanza or app.ve_almacen_lectura(v_lugar);
    else
      if not exists (select 1 from public.sedes s where s.id = v_lugar) then raise exception 'La sede del aviso no existe.' using errcode = 'EN001'; end if;
      v_alcanza := v_alcanza or app.ve_sede(v_lugar);
    end if;
  end loop;
  if v_hay and not v_alcanza then
    raise exception 'No puede emitir avisos de una sede que su cuenta no alcanza.' using errcode = 'EN001';
  end if;

  -- Un candado: dos personas a la vez no repiten el aviso ni reciben el mismo código
  perform pg_advisory_xact_lock(hashtextextended('ensil:codigo:AVI|', 0));
  if v_clave is not null and exists (select 1 from public.avisos a where a.evento = p_evento and a.clave = v_clave) then
    raise exception 'Este aviso ya se envió.' using errcode = 'EN001';
  end if;
  select coalesce(max(substring(a.id from '^AVI-([0-9]+)$')::integer), 0) + 1 into v_n from public.avisos a;
  v_id := 'AVI-' || app.numero_con_relleno(v_n, 6);
  insert into public.avisos (id, evento, titulo, mensaje, tipo, destino_id, origen_id, asunto_id, solicitante_id, solicitante_nombre, referencia, clave, creado_por, creado_por_nombre)
  values (v_id, p_evento, v_titulo, v_mensaje, p_tipo, v_destino, v_origen, v_asunto, v_solic, v_solic_n, v_ref, v_clave, auth.uid(), app.quien(null));
  -- Una vez al día (si está activada) los avisos que pasaron su plazo se borran solos: solo hay avisos nuevos cuando alguien emite uno, así que no hace falta un reloj aparte
  perform app.limpieza_automatica_de_avisos();
  return v_id;
end;
$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 4) Ver, configurar y limpiar ahora (con la función del registro)
-- ---------------------------------------------------------------------------------------------------------------------

create function public.estado_limpieza_avisos() returns table (
  limpieza_activa boolean, conservar_dias integer, ultima_limpieza_en timestamptz, ultima_limpieza_cantidad integer,
  total_avisos integer, avisos_vencidos integer, actualizado_en timestamptz, actualizado_por text
)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  perform app.exigir('cfg-avisos:view', 'Ver la limpieza de avisos');
  return query
    select c.limpieza_activa, c.conservar_dias, c.ultima_limpieza_en, c.ultima_limpieza_cantidad,
      (select count(*)::integer from public.avisos),
      (select count(*)::integer from public.avisos a where a.creado_en < now() - make_interval(days => c.conservar_dias)),
      c.actualizado_en, c.actualizado_por
    from public.configuracion_avisos c where c.id;
end;
$$;

create function public.guardar_configuracion_avisos(p_activa boolean, p_dias integer) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform app.exigir('cfg-avisos:edit', 'Configurar la limpieza de avisos');
  if p_activa is null then raise exception 'Indique si los avisos se limpian solos.' using errcode = 'EN001'; end if;
  if p_dias is null or p_dias < 30 or p_dias > 730 then raise exception 'Los avisos se conservan entre 30 y 730 días.' using errcode = 'EN001'; end if;
  update public.configuracion_avisos set limpieza_activa = p_activa, conservar_dias = p_dias, actualizado_en = now(), actualizado_por = app.quien(null) where id;
end;
$$;

-- Borra ahora lo vencido (hasta 5 000 por vez) aunque la limpieza automática esté apagada. Devuelve cuántos borró.
create function public.limpiar_avisos_ahora() returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_dias integer;
begin
  perform app.exigir('cfg-avisos:edit', 'Configurar la limpieza de avisos');
  select c.conservar_dias into v_dias from public.configuracion_avisos c where c.id;
  return app.limpiar_avisos_viejos(coalesce(v_dias, 90), 5000);
end;
$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 5) Permisos: la configuración solo se lee con su función; todo lo que cambia pasa por las funciones de arriba
-- ---------------------------------------------------------------------------------------------------------------------

revoke all on public.configuracion_avisos from public, anon, authenticated;
grant select on public.configuracion_avisos to authenticated;
alter table public.configuracion_avisos enable row level security;
create policy configuracion_avisos_leer on public.configuracion_avisos for select to authenticated using ((select app.tiene_funcion('cfg-avisos:view')));

revoke execute on function public.estado_limpieza_avisos(), public.guardar_configuracion_avisos(boolean, integer), public.limpiar_avisos_ahora() from public, anon;
grant execute on function public.estado_limpieza_avisos(), public.guardar_configuracion_avisos(boolean, integer), public.limpiar_avisos_ahora() to authenticated;
-- Lo interno no se llama de fuera (las funciones públicas corren con los permisos del dueño)
revoke execute on function app.limpiar_avisos_viejos(integer, integer), app.limpieza_automatica_de_avisos() from public, anon, authenticated;

commit;
