-- Deshace la migración 0035: vuelve a la función pública del dinero de la migración 0023 (sin la comprobación de los movimientos con pago) y quita la función de apoyo.
-- Con esto, la base vuelve a dejar pasar un ingreso, egreso o venta a mano que traiga un pago puesto (el hueco del bloqueo de un día cerrado).
begin;

create or replace function public.aplicar_cambios_matricula(p_accion text, p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_agenda jsonb;
  v_act    jsonb;
  v_res    jsonb;
  v_cod    jsonb;
  v_ag     jsonb;
  v_at     jsonb;
  v_tocada boolean := false;
begin
  if p_accion = 'mora' and jsonb_typeof(p) = 'object' then perform app.verificar_mora(p); end if;
  if jsonb_typeof(p) = 'object' and p ? 'agenda' then
    if p_accion not in ('matricular', 'caida', 'traslado') then raise exception 'Esta operación no cambia la agenda.' using errcode = 'EN001'; end if;
    v_agenda := p->'agenda';
    p := p - 'agenda';
    if jsonb_typeof(v_agenda) = 'object' and v_agenda ? 'actividades' then
      if p_accion not in ('caida', 'traslado') then raise exception 'Esta operación no cambia las actividades.' using errcode = 'EN001'; end if;
      v_act := v_agenda->'actividades';
      v_agenda := v_agenda - 'actividades';
    end if;
  end if;
  v_res := app.aplicar_cambios_matricula_con_codigos(p_accion, p);
  v_cod := coalesce(v_res->'codigos', '{}'::jsonb);
  if v_agenda is not null and v_agenda <> '{}'::jsonb then
    -- Los borradores de la matrícula (MAT-2026-~1~…) ya tienen su código real: la agenda los nombra con él
    v_agenda := app.reemplazar_borradores(v_agenda, v_res->'codigos');
    v_ag := app.aplicar_agenda(p_accion, v_agenda, true);
    v_cod := v_cod || coalesce(v_ag->'codigos', '{}'::jsonb);
    v_tocada := true;
  end if;
  if v_act is not null then
    v_at := app.aplicar_actividades(p_accion, v_act, true);
    v_cod := v_cod || coalesce(v_at->'codigos', '{}'::jsonb);
    v_tocada := true;
  end if;
  if v_tocada then v_res := v_res || jsonb_build_object('codigos', v_cod); end if;
  return v_res;
end;
$$;
comment on function public.aplicar_cambios_matricula(text, jsonb) is 'Aplica los cambios de una acción del dinero, todo o nada, y asigna los códigos de los registros nuevos. En «mora» vigila antes que lo cobrado no pase de lo que dice la política. En matricular, caida y traslado acepta `agenda` (primera asesoría y cancelaciones) y, en caida y traslado, `agenda.actividades` (inscripciones que salen): todo se guarda en la misma operación. Devuelve { ok, codigos }.';

revoke execute on function public.aplicar_cambios_matricula(text, jsonb) from public, anon;
grant execute on function public.aplicar_cambios_matricula(text, jsonb) to authenticated;

drop function if exists app.verificar_movimientos_con_pago(text, jsonb);

commit;
