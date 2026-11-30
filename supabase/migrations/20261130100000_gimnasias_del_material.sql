-- =====================================================================================================================
-- 0037 · Gimnasias y calentamiento del material educativo (2026-11-30)
-- ---------------------------------------------------------------------------------------------------------------------
-- Lo que pidió el usuario sobre el artículo de tipo «Material educativo»: el contador «Gimnasias por sesión» se reemplaza por TRES casillas
-- independientes —Gimnasia ocular, Gimnasia cerebral y Ejercicio de calentamiento—, y valen para cualquier modo de entrenamientos (General o Variable).
--   · Se agregan `gimnasia_ocular`, `gimnasia_cerebral` y `ejercicio_calentamiento` (sí/no); solo el material educativo las guarda (el resto de los
--     tipos las deja en nulo). Los materiales que ya existen quedan con las tres en «no»: el contador viejo no dice CUÁL gimnasia era, así que no se
--     adivina; se marcan editando el artículo.
--   · Se elimina `gimnasia_por_sesion` (el contador). Nada más en la base lo usaba: solo `crear_articulos`, que se vuelve a escribir con las columnas nuevas.
-- La carga de partida `supabase/seed/articulos_y_recetas.sql` (generada) ya viene con las columnas nuevas: se aplica DESPUÉS de esta migración.
-- Aplicar la migración y subir el código van seguidos: el sistema nuevo guarda las columnas nuevas y el viejo, el contador que ya no existe.
-- Para deshacer: supabase/deshacer/20261130100000_gimnasias_del_material.down.sql
-- =====================================================================================================================

begin;

-- Los datos se cambian con los disparadores apagados un momento: normalizar las casillas no cuenta como un «cambio del artículo» de nadie
alter table public.articulos disable trigger articulos_huella;
alter table public.articulos disable trigger articulos_validar;

alter table public.articulos
  add column gimnasia_ocular boolean,
  add column gimnasia_cerebral boolean,
  add column ejercicio_calentamiento boolean;

update public.articulos set gimnasia_ocular = false, gimnasia_cerebral = false, ejercicio_calentamiento = false where tipo = 'Material educativo';

alter table public.articulos drop column gimnasia_por_sesion;

alter table public.articulos enable trigger articulos_huella;
alter table public.articulos enable trigger articulos_validar;

comment on column public.articulos.gimnasia_ocular is 'Material educativo: incluye gimnasia ocular (sí/no). En los demás tipos queda en nulo.';
comment on column public.articulos.gimnasia_cerebral is 'Material educativo: incluye gimnasia cerebral (sí/no). En los demás tipos queda en nulo.';
comment on column public.articulos.ejercicio_calentamiento is 'Material educativo: incluye ejercicio de calentamiento (sí/no). En los demás tipos queda en nulo.';

-- ---------------------------------------------------------------------------------------------------------------------
-- Crear artículos: la misma función de la 0016, con las tres casillas en lugar del contador
-- ---------------------------------------------------------------------------------------------------------------------

create or replace function public.crear_articulos(p_articulos jsonb, p_precios jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_precio jsonb;
begin
  if not app.permite('log-catalogo:create') then raise exception 'Su rol no tiene la función «Crear artículos (uno a uno o por carga masiva)».' using errcode = 'EN001'; end if;
  if jsonb_typeof(p_articulos) is distinct from 'array' or jsonb_array_length(p_articulos) = 0 then raise exception 'No hay artículos para guardar.' using errcode = 'EN001'; end if;
  p_precios := coalesce(p_precios, '[]'::jsonb);

  -- Primero lo que no es kit y después los kits: así un kit puede nombrar artículos de la misma carga
  insert into public.articulos (id, nombre, estado, tipo, descripcion, unidad, costo, se_entrega_en_matricula, es_paquete,
    sesiones, gimnasia_ocular, gimnasia_cerebral, ejercicio_calentamiento, entrenamientos_por_sesion, modo_entrenamiento, entrenamientos_variables, tipo_libro, encuadernado, composicion)
  select x.id, x.nombre, coalesce(x.estado, 'Activo'), x.tipo, coalesce(x.descripcion, ''), coalesce(x.unidad, 'Unidad'), coalesce(x.costo, 0),
    coalesce(x.se_entrega_en_matricula, false), coalesce(x.es_paquete, false),
    x.sesiones, x.gimnasia_ocular, x.gimnasia_cerebral, x.ejercicio_calentamiento, x.entrenamientos_por_sesion, x.modo_entrenamiento, x.entrenamientos_variables, x.tipo_libro, x.encuadernado, x.composicion
  from jsonb_to_recordset(p_articulos) as x(id text, nombre text, estado text, tipo text, descripcion text, unidad text, costo numeric,
    se_entrega_en_matricula boolean, es_paquete boolean, sesiones integer, gimnasia_ocular boolean, gimnasia_cerebral boolean, ejercicio_calentamiento boolean,
    entrenamientos_por_sesion integer, modo_entrenamiento text, entrenamientos_variables jsonb, tipo_libro text, encuadernado text, composicion jsonb)
  where x.tipo is distinct from 'Kit';

  insert into public.articulos (id, nombre, estado, tipo, descripcion, unidad, costo, se_entrega_en_matricula, es_paquete,
    sesiones, gimnasia_ocular, gimnasia_cerebral, ejercicio_calentamiento, entrenamientos_por_sesion, modo_entrenamiento, entrenamientos_variables, tipo_libro, encuadernado, composicion)
  select x.id, x.nombre, coalesce(x.estado, 'Activo'), x.tipo, coalesce(x.descripcion, ''), coalesce(x.unidad, 'Unidad'), coalesce(x.costo, 0),
    coalesce(x.se_entrega_en_matricula, false), coalesce(x.es_paquete, false),
    x.sesiones, x.gimnasia_ocular, x.gimnasia_cerebral, x.ejercicio_calentamiento, x.entrenamientos_por_sesion, x.modo_entrenamiento, x.entrenamientos_variables, x.tipo_libro, x.encuadernado, x.composicion
  from jsonb_to_recordset(p_articulos) as x(id text, nombre text, estado text, tipo text, descripcion text, unidad text, costo numeric,
    se_entrega_en_matricula boolean, es_paquete boolean, sesiones integer, gimnasia_ocular boolean, gimnasia_cerebral boolean, ejercicio_calentamiento boolean,
    entrenamientos_por_sesion integer, modo_entrenamiento text, entrenamientos_variables jsonb, tipo_libro text, encuadernado text, composicion jsonb)
  where x.tipo = 'Kit';

  -- Todo artículo nace con su precio de referencia general: es el precio con el que se vende si hace falta
  if exists (
    select 1 from jsonb_to_recordset(p_articulos) as x(id text)
    where not exists (
      select 1 from jsonb_to_recordset(p_precios) as p(articulo_id text, monto numeric) where p.articulo_id = x.id and p.monto > 0
    )
  ) then
    raise exception 'Indique el precio de referencia (USD) de cada artículo: es el precio con el que se vende si hace falta.' using errcode = 'EN001';
  end if;
  for v_precio in select * from jsonb_array_elements(p_precios) loop
    perform app.registrar_precio(v_precio->>'articulo_id', null, nullif(v_precio->>'monto', '')::numeric, nullif(v_precio->>'desde', '')::date);
  end loop;
end;
$$;

commit;
