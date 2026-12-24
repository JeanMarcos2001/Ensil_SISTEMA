import React, { useEffect, useState } from 'react';
import { PackageX, Search, UserMinus, UserX } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';
import type { Student } from '../../context/DataContext';
import { GATE_LABEL, type FirstSessionGate, type GateLevel } from '../../utils/verificationGate';
import { longDayLabel, to12h, type FlatActivity } from '../../utils/schedule';

/** Los tres avisos de Programación: cada uno es un icono junto al selector lista/calendario y se abre en su ventana. */
export type ScheduleAlertKind = 'verification' | 'activities' | 'frequency';

const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

const normalize = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

const GATE_TONE: Record<GateLevel, 'danger' | 'warning' | 'neutral'> = {
  ok: 'neutral',
  planificada: 'neutral',
  urgente: 'warning',
  critica: 'danger',
  vencida: 'danger',
};

/* ------------------------------------------------------------------------------------------------ */
/* Iconos                                                                                            */
/* ------------------------------------------------------------------------------------------------ */

interface ButtonsProps {
  /** Primeras asesorías que esperan la verificación de materiales. */
  verification: number;
  /** Alguna de esas primeras asesorías ya debe reprogramarse (el icono pasa a rojo). */
  verificationUrgent: boolean;
  /** Actividades especiales cercanas sin responsable. */
  activities: number;
  /** Alumnos sin asesoría en la semana. */
  frequency: number;
  onOpen: (kind: ScheduleAlertKind) => void;
}

/** Solo aparecen los avisos que tienen al menos un caso; sin ninguno no se dibuja nada (no ocupa espacio). */
export function ScheduleAlertButtons({ verification, verificationUrgent, activities, frequency, onOpen }: ButtonsProps) {
  const items = [
    {
      kind: 'verification' as const,
      count: verification,
      Icon: PackageX,
      danger: verificationUrgent,
      label: `${plural(verification, 'primera asesoría espera', 'primeras asesorías esperan')} la verificación de materiales`,
    },
    {
      kind: 'activities' as const,
      count: activities,
      Icon: UserX,
      danger: false,
      label: plural(activities, 'actividad especial sin responsable', 'actividades especiales sin responsable'),
    },
    {
      kind: 'frequency' as const,
      count: frequency,
      Icon: UserMinus,
      danger: false,
      label: `${plural(frequency, 'alumno', 'alumnos')} sin asesoría esta semana`,
    },
  ].filter(i => i.count > 0);

  if (items.length === 0) return null;

  return (
    <div className="flex bg-surface-muted p-1 rounded-lg" role="group" aria-label="Avisos de la programación">
      {items.map(({ kind, count, Icon, danger, label }) => (
        <button
          key={kind}
          type="button"
          onClick={() => onOpen(kind)}
          title={label}
          aria-label={label}
          className="relative p-2 rounded-md transition-colors hover:bg-surface hover:shadow-sm"
        >
          <Icon size={20} className={danger ? 'text-danger-text' : 'text-warning-text'} />
          <span
            className={`absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full border-2 border-surface text-[10px] font-bold leading-none text-white flex items-center justify-center ${danger ? 'bg-danger-text' : 'bg-warning-text'}`}
          >
            {count > 99 ? '99+' : count}
          </span>
        </button>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------------------------------------ */
/* Ventanas                                                                                          */
/* ------------------------------------------------------------------------------------------------ */

interface ModalsProps {
  /** Qué aviso está abierto (null = ninguno). */
  kind: ScheduleAlertKind | null;
  onClose: () => void;
  branchName: (id?: string) => string;
  /** Sin filtro de sede se muestra la sede de cada caso; con filtro es la misma para todos. */
  showBranch: boolean;

  /** Primeras asesorías sin verificar, la más urgente primero. */
  unverified: FirstSessionGate[];
  overdueCount: number;
  onGoVerification: () => void;

  /** Actividades especiales sin responsable, la más cercana primero. */
  withoutLead: FlatActivity[];
  canAssign: boolean;
  onAssign: (activityId: string) => void;

  /** Alumnos sin asesoría en la semana. */
  withoutSession: { student: Student; branchId?: string }[];
  weekFrom: string;
  weekTo: string;
  programLabel: (student: Student) => string;
  canReserve: boolean;
  onReserve: (studentId: string) => void;
}

function EmptyNote() {
  return <p className="py-6 text-center text-sm text-text-muted">Ya no hay casos pendientes en este aviso.</p>;
}

export function ScheduleAlertModals(p: ModalsProps) {
  const [filter, setFilter] = useState('');

  // Cada vez que se abre un aviso, el buscador empieza vacío
  useEffect(() => { setFilter(''); }, [p.kind]);

  const students = p.withoutSession.filter(({ student }) => !filter.trim() || normalize(student.name).includes(normalize(filter.trim())));
  const sessions = p.unverified.filter(g => g.session);

  return (
    <>
      {/* Verificación: los materiales se entregan antes de la primera asesoría */}
      <Modal
        isOpen={p.kind === 'verification'}
        onClose={p.onClose}
        size="2xl"
        title={plural(sessions.length, 'primera asesoría espera la verificación', 'primeras asesorías esperan la verificación')}
        footer={
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={p.onClose}>Cerrar</Button>
            <Button onClick={p.onGoVerification}>Ir a Verificación</Button>
          </div>
        }
      >
        <p className="text-sm text-text-secondary mb-4">
          Sin la verificación el alumno no tiene sus materiales: la asesoría no se puede registrar y, si llega su hora, se reprograma sin contar como falta.
          {p.overdueCount > 0 && ` ${plural(p.overdueCount, 'está por reprogramar', 'están por reprogramar')}.`}
        </p>
        {sessions.length === 0 ? <EmptyNote /> : (
          <ul className="divide-y divide-border-soft border border-border-soft rounded-xl">
            {sessions.map(g => {
              const s = g.session!;
              return (
                <li key={s.id} className="flex items-start justify-between gap-3 px-4 py-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-text-primary truncate">{s.student}</p>
                    <p className="text-xs text-text-secondary mt-0.5">
                      {longDayLabel(s.date)} a las {to12h(s.time)}{p.showBranch ? ` · ${p.branchName(s.branchId)}` : ''}
                    </p>
                    <p className="text-xs text-text-muted mt-0.5">
                      {g.blocker === 'pago' ? 'Falta registrar el primer pago y entregar los materiales.' : 'Falta entregar los materiales.'}
                    </p>
                  </div>
                  <Badge variant={GATE_TONE[g.level]} className="shrink-0">{GATE_LABEL[g.level] || 'Pendiente'}</Badge>
                </li>
              );
            })}
          </ul>
        )}
      </Modal>

      {/* Actividades especiales sin responsable (sin él no se registra la asistencia) */}
      <Modal
        isOpen={p.kind === 'activities'}
        onClose={p.onClose}
        size="2xl"
        title={plural(p.withoutLead.length, 'actividad especial sin responsable', 'actividades especiales sin responsable')}
        footer={<div className="flex justify-end"><Button variant="secondary" onClick={p.onClose}>Cerrar</Button></div>}
      >
        <p className="text-sm text-text-secondary mb-4">Son las de los próximos días. Sin responsable no se puede registrar la asistencia.</p>
        {p.withoutLead.length === 0 ? <EmptyNote /> : (
          <ul className="divide-y divide-border-soft border border-border-soft rounded-xl">
            {p.withoutLead.map(a => (
              <li key={a.id} className="flex items-center justify-between gap-3 px-4 py-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-text-primary truncate">{a.name}</p>
                  <p className="text-xs text-text-secondary mt-0.5">
                    {longDayLabel(a.date)} · {to12h(a.start)} – {to12h(a.end)}{p.showBranch ? ` · ${a.sede}` : ''}
                  </p>
                  <p className="text-xs text-text-muted mt-0.5">{plural(a.enrolled.length, 'inscrito', 'inscritos')}</p>
                </div>
                {p.canAssign && (
                  <Button variant="secondary" size="sm" onClick={() => p.onAssign(a.id)} className="shrink-0">Asignar responsable</Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </Modal>

      {/* Frecuencia: al menos una asesoría por semana */}
      <Modal
        isOpen={p.kind === 'frequency'}
        onClose={p.onClose}
        size="2xl"
        title={`${plural(p.withoutSession.length, 'alumno', 'alumnos')} sin asesoría esta semana`}
        footer={<div className="flex justify-end"><Button variant="secondary" onClick={p.onClose}>Cerrar</Button></div>}
      >
        <p className="text-sm text-text-secondary mb-4">
          Cada alumno debe asistir al menos una vez por semana. Semana del {longDayLabel(p.weekFrom)} al {longDayLabel(p.weekTo)}.
        </p>
        {p.withoutSession.length > 8 && (
          <div className="relative mb-3">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted" size={16} />
            <input
              type="text"
              value={filter}
              onChange={e => setFilter(e.target.value)}
              placeholder="Buscar alumno..."
              aria-label="Buscar alumno"
              className="w-full h-10 bg-surface border border-border-soft rounded-xl pl-9 pr-4 text-sm focus:outline-none focus:border-primary-accent focus:ring-1 focus:ring-primary-accent/10 transition-all"
            />
          </div>
        )}
        {p.withoutSession.length === 0 ? <EmptyNote /> : students.length === 0 ? (
          <p className="py-6 text-center text-sm text-text-muted">Ningún alumno coincide con la búsqueda.</p>
        ) : (
          <ul className="divide-y divide-border-soft border border-border-soft rounded-xl">
            {students.map(({ student, branchId }) => (
              <li key={student.id} className="flex items-center justify-between gap-3 px-4 py-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-text-primary truncate">{student.name}</p>
                  <p className="text-xs text-text-muted mt-0.5">{p.programLabel(student)}{p.showBranch ? ` · ${p.branchName(branchId)}` : ''}</p>
                </div>
                {p.canReserve && (
                  <Button variant="secondary" size="sm" onClick={() => p.onReserve(student.id)} className="shrink-0">Reservar</Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </Modal>
    </>
  );
}
