/**
 * Operaciones de la limpieza de los avisos viejos sobre la base de datos: ver cómo está, cambiar la configuración y limpiar ahora.
 *
 * Reciben el repositorio como parámetro (el de Supabase en el sistema, uno en memoria en `scripts/check-notice-retention.ts`). Ninguna toca el estado de
 * React. La base repite las reglas y pide la función del registro (`cfg-avisos:view` y `cfg-avisos:edit`).
 */
import { retentionError, retentionFromRow, type NoticeRetention, type RetentionRow } from '../utils/noticeRetention';
import type { OpResult, RepoResult } from './orgDirectory';

export interface NoticeRetentionRepository {
  /** El estado de la limpieza (la configuración y los conteos). */
  load(): Promise<RepoResult<RetentionRow>>;
  save(active: boolean, days: number): Promise<RepoResult<null>>;
  /** Borra ahora lo vencido (hasta 5 000 por vez) y devuelve cuántos borró. */
  purgeNow(): Promise<RepoResult<number>>;
}

const fail = (error: string): OpResult<never> => ({ ok: false, error });

export async function loadNoticeRetention(repo: NoticeRetentionRepository): Promise<OpResult<NoticeRetention>> {
  const res = await repo.load();
  return res.ok && res.data ? { ok: true, value: retentionFromRow(res.data) } : fail(res.error ?? 'No se pudo leer cómo está la limpieza de avisos.');
}

export async function saveNoticeRetention(repo: NoticeRetentionRepository, input: { active: boolean; keepDays: number }): Promise<OpResult> {
  const invalid = retentionError(input.keepDays);
  if (invalid) return fail(invalid);
  const res = await repo.save(input.active, input.keepDays);
  return res.ok ? { ok: true } : fail(res.error ?? 'No se pudo guardar la configuración.');
}

export async function purgeNoticesNow(repo: NoticeRetentionRepository): Promise<OpResult<number>> {
  const res = await repo.purgeNow();
  return res.ok ? { ok: true, value: res.data ?? 0 } : fail(res.error ?? 'No se pudo limpiar los avisos.');
}
