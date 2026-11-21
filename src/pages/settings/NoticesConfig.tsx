import React, { useCallback, useEffect, useState } from 'react';
import { Button } from '../../components/ui/Button';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { useData } from '../../context/DataContext';
import { NOTICE_DAYS } from '../../utils/noticesDb';
import {
  RETENTION_OPTIONS, purgeMessage, purgeQuestion, retentionError, retentionLabel, retentionShortensBell, type NoticeRetention,
} from '../../utils/noticeRetention';
import { Field, inputCls } from '../enrollment/fields';

const when = (iso: string) => new Date(iso).toLocaleString('es-PE', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

/**
 * Configuración → Sistema → Limpieza de avisos: cuánto tiempo se conservan los avisos de la campana. Los más viejos se borran solos (como máximo una vez al día,
 * cuando alguien emite un aviso) y también se pueden borrar ahora. Un aviso nunca se borra a mano; solo esta limpieza lo hace, y solo si ya pasó el plazo.
 */
export function NoticesConfig() {
  const { can, loadNoticeRetention, saveNoticeRetention, purgeNoticesNow } = useData();
  const canEdit = can('cfg-avisos:edit');
  const [state, setState] = useState<NoticeRetention | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [active, setActive] = useState(true);
  const [days, setDays] = useState(90);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const reload = useCallback(async () => {
    const res = await loadNoticeRetention();
    if (!res.ok || !res.value) { setLoadError(res.error ?? 'No se pudo leer cómo está la limpieza de avisos.'); return; }
    setLoadError(null);
    setState(res.value);
    setActive(res.value.active);
    setDays(res.value.keepDays);
  }, [loadNoticeRetention]);
  useEffect(() => { void reload(); }, [reload]);

  const problem = retentionError(days);
  const changed = !!state && (state.active !== active || state.keepDays !== days);
  // Los plazos que se ofrecen, más el actual si es otro número (la base acepta cualquier entero entre 30 y 730)
  const options = [...new Set([...RETENTION_OPTIONS, days])].sort((a, b) => a - b);

  const save = async () => {
    if (busy || problem) return;
    setBusy(true);
    const res = await saveNoticeRetention({ active, keepDays: days });
    setBusy(false);
    if (res.ok) await reload();
    setMessage(res.ok ? { ok: true, text: 'Configuración guardada.' } : { ok: false, text: res.error ?? 'No se pudo guardar.' });
  };

  const purge = async () => {
    setBusy(true);
    const res = await purgeNoticesNow();
    setBusy(false);
    if (res.ok) await reload();
    setMessage(res.ok ? { ok: true, text: purgeMessage(res.value ?? 0) } : { ok: false, text: res.error ?? 'No se pudo limpiar.' });
  };

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h2 className="text-xl font-semibold text-text-primary">Limpieza de avisos</h2>
        <p className="text-sm text-text-secondary">
          Los avisos de la campana se van acumulando. Aquí se define cuánto tiempo se conservan: los más viejos se borran solos, con sus marcas de «leído». La campana solo
          muestra los de los últimos {NOTICE_DAYS} días.
        </p>
      </div>

      {loadError && <p role="alert" className="text-sm text-danger-text">{loadError}</p>}
      {!state && !loadError && <p className="text-sm text-text-muted">Leyendo…</p>}

      {state && (
        <>
          <section className="grid grid-cols-1 sm:grid-cols-3 gap-3" aria-label="Estado de los avisos">
            <div className="border border-border-soft rounded-xl p-4">
              <p className="text-xs text-text-muted uppercase tracking-wide">Avisos guardados</p>
              <p className="text-2xl font-semibold text-text-primary">{state.total}</p>
            </div>
            <div className="border border-border-soft rounded-xl p-4">
              <p className="text-xs text-text-muted uppercase tracking-wide">Ya pasaron el plazo</p>
              <p className="text-2xl font-semibold text-text-primary">{state.expired}</p>
              <p className="text-xs text-text-muted">con más de {retentionLabel(state.keepDays)}</p>
            </div>
            <div className="border border-border-soft rounded-xl p-4">
              <p className="text-xs text-text-muted uppercase tracking-wide">Última limpieza</p>
              {state.lastRunAt
                ? <><p className="text-sm font-medium text-text-primary">{when(state.lastRunAt)}</p><p className="text-xs text-text-muted">{purgeMessage(state.lastRunCount ?? 0)}</p></>
                : <p className="text-sm text-text-muted">Todavía no se limpió.</p>}
            </div>
          </section>

          <section className="space-y-4">
            <label className="flex items-start gap-3 text-sm text-text-primary">
              <input type="checkbox" className="mt-1" checked={active} disabled={!canEdit || busy} onChange={e => { setActive(e.target.checked); setMessage(null); }} />
              <span>
                <span className="font-medium">Borrar los avisos viejos automáticamente</span>
                <span className="block text-xs text-text-muted">Se revisa como máximo una vez al día, cuando alguien emite un aviso; no hace falta que nadie abra esta pantalla.</span>
              </span>
            </label>
            <Field label="Conservar los avisos durante" required hint="De 30 días a 2 años. Lo más viejo se borra de forma definitiva." error={problem ?? undefined}>
              <select className={inputCls} value={days} disabled={!canEdit || busy} onChange={e => { setDays(Number(e.target.value)); setMessage(null); }}>
                {options.map(d => <option key={d} value={d}>{retentionLabel(d)}{d === 90 ? ' (recomendado)' : ''}</option>)}
              </select>
            </Field>
            {retentionShortensBell(days) && (
              <p className="text-xs text-warning-text">Con este plazo la campana mostrará menos de {NOTICE_DAYS} días de avisos.</p>
            )}
          </section>

          {message && <p role="status" className={`text-sm ${message.ok ? 'text-success-text' : 'text-danger-text'}`}>{message.text}</p>}
          {canEdit ? (
            <div className="flex flex-wrap items-center gap-3">
              <Button variant="primary" onClick={save} disabled={!changed || !!problem || busy}>{busy ? 'Guardando…' : 'Guardar'}</Button>
              <Button variant="secondary" onClick={() => (state.expired > 0 ? setConfirmOpen(true) : setMessage({ ok: true, text: purgeMessage(0) }))} disabled={busy || changed}>Limpiar ahora</Button>
              {changed && <span className="text-xs text-text-muted">Guarde el cambio antes de limpiar.</span>}
            </div>
          ) : (
            <p className="text-xs text-text-muted">Solo quien tiene «Configurar la limpieza de avisos» puede cambiar esto.</p>
          )}
          {state.updatedBy && state.updatedAt && <p className="text-xs text-text-muted">Última configuración: {state.updatedBy}, {when(state.updatedAt)}.</p>}
        </>
      )}

      <ConfirmDialog
        isOpen={confirmOpen} onClose={() => setConfirmOpen(false)} onConfirm={() => { void purge(); }}
        title="Borrar los avisos vencidos" description={state ? purgeQuestion(state.expired, state.keepDays) : ''}
        confirmLabel="SÍ, BORRAR" cancelLabel="NO, CANCELAR" variant="danger"
      />
    </div>
  );
}
