/**
 * Limpieza de los avisos viejos de la campana (migración 0033): reglas puras y traducción de lo que entrega la base.
 *
 * Los avisos solo se agregaban y nunca se borraban. Ahora, cuando alguien emite un aviso, la base borra —como máximo una vez al día— los que pasaron su
 * plazo (y sus marcas de «leído»). Se configura en Configuración → Sistema → Limpieza de avisos: cuántos días se conservan (de 30 a 730; de partida, 90) y si
 * se limpian solos. Un aviso sigue sin poderse modificar ni borrar a mano. La base repite estas reglas con las mismas palabras.
 */
import { NOTICE_DAYS } from './noticesDb';
import { dbErrorMessage, type DbErrorLike } from './orgDirectory';

export const RETENTION_MIN_DAYS = 30;
export const RETENTION_MAX_DAYS = 730;
export const RETENTION_DEFAULT_DAYS = 90;
/** Los plazos que se ofrecen en la pantalla (la base acepta cualquier número entero entre el mínimo y el máximo). */
export const RETENTION_OPTIONS: readonly number[] = [30, 60, 90, 180, 365, 730];

/** El mismo texto que la base. */
export const RETENTION_RANGE_MESSAGE = `Los avisos se conservan entre ${RETENTION_MIN_DAYS} y ${RETENTION_MAX_DAYS} días.`;

/** Una fila de `estado_limpieza_avisos()`. */
export interface RetentionRow {
  limpieza_activa: boolean;
  conservar_dias: number;
  ultima_limpieza_en: string | null;
  ultima_limpieza_cantidad: number | null;
  total_avisos: number;
  avisos_vencidos: number;
  actualizado_en: string | null;
  actualizado_por: string | null;
}

/** Cómo está la limpieza: la configuración, la última vez que corrió y cuántos avisos hay y cuántos ya pasaron su plazo. */
export interface NoticeRetention {
  active: boolean;
  keepDays: number;
  lastRunAt?: string;
  lastRunCount?: number;
  total: number;
  expired: number;
  updatedAt?: string;
  updatedBy?: string;
}

export const retentionFromRow = (r: RetentionRow): NoticeRetention => ({
  active: r.limpieza_activa,
  keepDays: r.conservar_dias,
  lastRunAt: r.ultima_limpieza_en ?? undefined,
  lastRunCount: r.ultima_limpieza_cantidad ?? undefined,
  total: r.total_avisos,
  expired: r.avisos_vencidos,
  updatedAt: r.actualizado_en ?? undefined,
  updatedBy: r.actualizado_por ?? undefined,
});

/** El plazo debe ser un número entero de días entre el mínimo y el máximo. */
export const retentionError = (days: number): string | null =>
  Number.isInteger(days) && days >= RETENTION_MIN_DAYS && days <= RETENTION_MAX_DAYS ? null : RETENTION_RANGE_MESSAGE;

/** «3 meses», «1 año», «45 días». */
export function retentionLabel(days: number): string {
  if (days % 365 === 0) return `${days / 365} ${days === 365 ? 'año' : 'años'}`;
  if (days % 30 === 0) return `${days / 30} ${days === 30 ? 'mes' : 'meses'}`;
  return `${days} días`;
}

/** La campana solo muestra los avisos de los últimos `NOTICE_DAYS` días: un plazo más corto la acorta. */
export const retentionShortensBell = (days: number): boolean => days < NOTICE_DAYS;

/** Lo que dice la pantalla después de limpiar. */
export const purgeMessage = (n: number): string =>
  n === 0 ? 'No había avisos vencidos: no se borró nada.' : `Se ${n === 1 ? 'borró 1 aviso vencido' : `borraron ${n} avisos vencidos`}.`;

/** Lo que pregunta la ventana de confirmación antes de «Limpiar ahora». */
export const purgeQuestion = (expired: number, days: number): string =>
  `Se borrarán de forma definitiva los ${expired} avisos con más de ${retentionLabel(days)} (hasta 5 000 por vez). No se pueden recuperar.`;

export function noticeRetentionErrorMessage(e: DbErrorLike | null | undefined): string {
  if (!e) return 'No se pudo completar la operación. Intente de nuevo.';
  return dbErrorMessage(e);
}
