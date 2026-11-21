-- Deshace la migración 0033: los avisos vuelven a no borrarse nunca y se quita la configuración de su limpieza.
-- ATENCIÓN: lo que la limpieza ya borró no vuelve. Los avisos que existan se conservan.
begin;

-- Emitir un aviso, sin la limpieza automática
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
  return v_id;
end;
$$;

drop function public.estado_limpieza_avisos();
drop function public.guardar_configuracion_avisos(boolean, integer);
drop function public.limpiar_avisos_ahora();
drop function app.limpieza_automatica_de_avisos();
drop function app.limpiar_avisos_viejos(integer, integer);

-- Un aviso vuelve a no modificarse ni borrarse jamás
create or replace function app.aviso_inmutable() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'Un aviso no se modifica ni se borra.' using errcode = 'EN001';
end;
$$;

create or replace function app.aviso_lectura_inmutable() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'La marca de leído de un aviso no se modifica ni se borra.' using errcode = 'EN001';
end;
$$;

-- La configuración y sus funciones del registro
drop table public.configuracion_avisos;
delete from public.rol_funciones where funcion_id in ('cfg-avisos:view', 'cfg-avisos:edit');

commit;
