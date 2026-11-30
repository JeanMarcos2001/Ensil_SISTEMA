-- =====================================================================================================================
-- Deshacer la 0037 · Gimnasias y calentamiento del material educativo
-- ---------------------------------------------------------------------------------------------------------------------
-- Devuelve el contador `gimnasia_por_sesion` (con cuántas de las tres casillas estaban marcadas, para no perder del todo lo cargado) y quita las tres
-- casillas. Vuelve a escribir `crear_articulos` como estaba en la 0016.
-- =====================================================================================================================

begin;

alter table public.articulos disable trigger articulos_huella;
alter table public.articulos disable trigger articulos_validar;

alter table public.articulos add column gimnasia_por_sesion integer check (gimnasia_por_sesion is null or gimnasia_por_sesion >= 0);

update public.articulos set gimnasia_por_sesion =
  (case when coalesce(gimnasia_ocular, false) then 1 else 0 end)
  + (case when coalesce(gimnasia_cerebral, false) then 1 else 0 end)
  + (case when coalesce(ejercicio_calentamiento, false) then 1 else 0 end)
where tipo = 'Material educativo';

alter table public.articulos drop column gimnasia_ocular, drop column gimnasia_cerebral, drop column ejercicio_calentamiento;

alter table public.articulos enable trigger articulos_huella;
alter table public.articulos enable trigger articulos_validar;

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
    sesiones, gimnasia_por_sesion, entrenamientos_por_sesion, modo_entrenamiento, entrenamientos_variables, tipo_libro, encuadernado, composicion)
  select x.id, x.nombre, coalesce(x.estado, 'Activo'), x.tipo, coalesce(x.descripcion, ''), coalesce(x.unidad, 'Unidad'), coalesce(x.costo, 0),
    coalesce(x.se_entrega_en_matricula, false), coalesce(x.es_paquete, false),
    x.sesiones, x.gimnasia_por_sesion, x.entrenamientos_por_sesion, x.modo_entrenamiento, x.entrenamientos_variables, x.tipo_libro, x.encuadernado, x.composicion
  from jsonb_to_recordset(p_articulos) as x(id text, nombre text, estado text, tipo text, descripcion text, unidad text, costo numeric,
    se_entrega_en_matricula boolean, es_paquete boolean, sesiones integer, gimnasia_por_sesion integer,
    entrenamientos_por_sesion integer, modo_entrenamiento text, entrenamientos_variables jsonb, tipo_libro text, encuadernado text, composicion jsonb)
  where x.tipo is distinct from 'Kit';

  insert into public.articulos (id, nombre, estado, tipo, descripcion, unidad, costo, se_entrega_en_matricula, es_paquete,
    sesiones, gimnasia_por_sesion, entrenamientos_por_sesion, modo_entrenamiento, entrenamientos_variables, tipo_libro, encuadernado, composicion)
  select x.id, x.nombre, coalesce(x.estado, 'Activo'), x.tipo, coalesce(x.descripcion, ''), coalesce(x.unidad, 'Unidad'), coalesce(x.costo, 0),
    coalesce(x.se_entrega_en_matricula, false), coalesce(x.es_paquete, false),
    x.sesiones, x.gimnasia_por_sesion, x.entrenamientos_por_sesion, x.modo_entrenamiento, x.entrenamientos_variables, x.tipo_libro, x.encuadernado, x.composicion
  from jsonb_to_recordset(p_articulos) as x(id text, nombre text, estado text, tipo text, descripcion text, unidad text, costo numeric,
    se_entrega_en_matricula boolean, es_paquete boolean, sesiones integer, gimnasia_por_sesion integer,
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
