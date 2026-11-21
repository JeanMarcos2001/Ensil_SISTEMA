/**
 * Repositorio de la limpieza de avisos sobre Supabase (funciones `estado_limpieza_avisos`, `guardar_configuracion_avisos` y `limpiar_avisos_ahora` de la
 * migración 0033). Solo traduce: filas y errores de la base a mensajes claros. La seguridad no está aquí: la deciden las funciones de la base según la cuenta.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import { noticeRetentionErrorMessage, type RetentionRow } from '../utils/noticeRetention';
import type { NoticeRetentionRepository } from './noticeRetention';

export function createSupabaseNoticeRetentionRepository(client: SupabaseClient): NoticeRetentionRepository {
  return {
    async load() {
      const { data, error } = await client.rpc('estado_limpieza_avisos');
      if (error) return { ok: false, error: noticeRetentionErrorMessage(error) };
      const row = (Array.isArray(data) ? data[0] : data) as RetentionRow | undefined;
      return row ? { ok: true, data: row } : { ok: false, error: 'La base no devolvió la configuración de la limpieza de avisos.' };
    },
    async save(active, days) {
      const { error } = await client.rpc('guardar_configuracion_avisos', { p_activa: active, p_dias: days });
      return error ? { ok: false, error: noticeRetentionErrorMessage(error) } : { ok: true, data: null };
    },
    async purgeNow() {
      const { data, error } = await client.rpc('limpiar_avisos_ahora');
      if (error) return { ok: false, error: noticeRetentionErrorMessage(error) };
      return { ok: true, data: typeof data === 'number' ? data : 0 };
    },
  };
}
