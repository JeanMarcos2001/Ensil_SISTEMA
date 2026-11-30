# Plan del Lote 12 — La agenda se lee por fechas, no entera

Documento de trabajo del **2026-11-21**. **Estado:** planificado, sin construir. Lo pidió el usuario el 2026-11-21 («no lo suspendamos tanto»): se hace **después de la ronda de pruebas con cuentas reales** (Carla y Levi) y antes de abrir el sistema a todas las sedes. Se sube a `main` solo cuando el usuario diga «sube», con su migración pegada antes.

## Por qué

Al iniciar sesión, `AccessGate` lee **toda** la agenda (`createSupabaseAgendaRepository.loadAll`): las 9 tablas completas, de a mil filas, y las guarda en memoria. Hoy no se nota porque la base real solo tiene datos de prueba (1 asesoría, 3 eventos y 1 seguimiento, con 5 alumnos). Pero la agenda es la parte que más crece:

- **Una asesoría** por reserva; **el historial** (`psy_eventos`) guarda un evento por cada cambio (reservada, reprogramada, cancelada, asistió…), así que tiene más filas que las asesorías; **el seguimiento** guarda una sesión por asesoría a la que el alumno asistió.
- Cada pantalla y cada regla recibe la lista completa y la filtra en el navegador: funciona con cientos de filas, no se sabe todavía hasta cuántas.

**Las cifras no se suponen: se miden y se calculan con datos reales.** Hoy la base no tiene volumen real, así que este plan **no afirma a partir de cuántas filas el inicio de sesión se vuelve lento**; lo resuelve de dos formas:
1. **Medición (en la entrega 12A):** se llena una copia de la base con asesorías, eventos y seguimientos de prueba en varios tamaños (por ejemplo 5 000, 20 000, 60 000 y 200 000 asesorías) y se mide cuánto tarda **de verdad** el inicio de sesión y cuánta memoria usa la pestaña con la lectura completa. Eso dice a partir de qué volumen deja de ser aceptable, sin adivinar.
2. **Cálculo con los datos del usuario:** con tres números reales se calcula cuándo se llega a ese volumen. **Hace falta que el usuario los diga** (sirve un rango estimado por él; no se ponen cifras del asistente): (a) **alumnos con matrícula activa**, por sede o el total de las 16 sedes; (b) **asesorías reservadas por alumno al mes**, en promedio; (c) **cambios por asesoría**: cuántas veces se reprograma o cancela una asesoría antes de realizarse, en promedio (cada cambio agrega una fila al historial `psy_eventos`). La cuenta es: asesorías por año = alumnos × asesorías al mes × 12; eventos = asesorías × (1 + cambios + 1 de asistencia); seguimientos = asesorías a las que el alumno asistió.

**Cuándo hacerlo** no depende de adivinar: se decide con la medición del punto 1 cruzada con los números del punto 2. Mientras tanto, el lote queda planificado y no se suspende (ver «Entregas»).

## Datos dados por el usuario (2026-11-23) y qué dicen

Son **estimaciones del usuario, no mediciones**. **Corrección del mismo día:** una primera cuenta del asistente tomó «100 a 150 asesorías al mes» como el total de asesorías y dio unas 4 900 a 7 300 filas por año; **estaba mal**. Esa cifra es de **primeras asesorías** (una por cada matrícula nueva). Las asesorías de cada semana son otra cosa y son las que hacen crecer la agenda.

- **Alumnos con matrícula activa:** unos 1 500 (las 16 sedes); de ellos, **entre 1 200 y 1 300 asisten** a asesorías.
- **Asesorías por alumno:** cada alumno que asiste tiene **al menos 1 por semana y hasta 2**; las semanas sin reservar son escasas (viaje, enfermedad).
- **Matrículas nuevas:** entre 100 y 150 al mes (cada una trae su primera asesoría: 1 200 a 1 800 al año, un 2 % de lo de abajo; no cambia la cuenta).
- **Cambios:** 1 de cada 20 asesorías se reprograma (sin número exacto).
- **Forma de pago:** de cada 10 matrículas, 1 o 2 son en plan y 8 o 9 al contado.

**La cuenta, por año** (52 semanas, sin descontar semanas sin clase). Escenario bajo: 1 200 alumnos × 1 asesoría por semana. Escenario alto: 1 300 alumnos × 2 por semana.

| Tabla | Cómo se calcula | Bajo | Alto |
|---|---|---|---|
| `asesorias` | alumnos × asesorías por semana × 52 | 62 400 | 135 200 |
| (por mes) | | 5 200 | 11 267 |
| `psy_eventos` | asesorías × (1 reserva + 1 asistencia o falta + 0,05 de cambios) = × 2,05 | 127 920 | 277 160 |
| `seguimientos` | a lo sumo una por asesoría a la que el alumno asistió | hasta 62 400 | hasta 135 200 |
| **Las tres juntas** | | **unas 252 700** | **unas 547 600** |
| Lecturas de mil filas (límite de la API) para leerlas enteras | | unas 253 | unas 548 |

**Tiempo en llegar a cada tamaño de la medición de 12A** (asesorías acumuladas):

| Tamaño | Escenario bajo | Escenario alto |
|---|---|---|
| 5 000 | 1 mes | 2 semanas |
| 20 000 | 3,8 meses | 1,8 meses |
| 60 000 | 11,5 meses | 5,3 meses |
| 200 000 | 3,2 años | 1,5 años |

**Conclusión: el Lote 12 SÍ hace falta.** En el primer año con las 16 sedes, leer la agenda entera al iniciar sesión serían unas 250 a 550 lecturas de mil filas; la primera recomendación («no construir todavía») queda **retirada**. Los tamaños de la medición (5 000, 20 000, 60 000 y 200 000 asesorías) son ahora los reales de los primeros tres años.

**La ventana base, en filas** (solo `asesorias`; cada una arrastra además sus eventos y su seguimiento):

| Hacia atrás | Escenario bajo | Escenario alto |
|---|---|---|
| 14 días | 2 400 | 5 200 |
| 30 días | 5 143 | 11 143 |
| 60 días | 10 286 | 22 286 |

Hacia adelante solo viene lo ya reservado: **depende de con cuántos días de anticipación se reserva una asesoría, y el sistema no pone un límite** (se revisó `utils/schedule.ts`: solo valida las 24 horas para cambiar y la frecuencia semanal mínima). *Dato que falta del usuario:* con cuántos días de anticipación reservan, normalmente y como máximo. Con −60 días la ventana ya no es chica (10 000 a 22 000 asesorías), así que el número se decide con la medición de 12A y con lo que cada pantalla necesita ver sin elegir un alumno ni una fecha.

**Las tablas del dinero no son el problema:** crecen con las matrículas (1 200 a 1 800 por año, un plan cada una), no con las asesorías semanales. Un plan al contado tiene 1 o 2 cuotas (matrícula y pago único) y uno en plan tiene las que defina su tipo de pago; aun si todos los planes tuvieran 12 cuotas, serían menos de 8 000 cuotas por año. El kardex crece con las entregas de materiales (una por matrícula) y las ventas de Caja. Se miden igual en 12A, pero no mandan.

**Las reglas de Personal que hoy solo se comprueban en el cliente** (no dar vacaciones, cesar ni cerrar la asignación de quien tiene asesorías futuras): el usuario dijo «Ok» a pasarlas a la base **por separado**; no dependen del volumen.

---

## Qué necesita cada cosa (el mapa que decide el diseño)

La agenda la leen 50 archivos del sistema. Lo que cada uno necesita en realidad:

| Quién lo usa | Qué necesita | Cómo se carga |
|---|---|---|
| Calendario y lista de **Programación**, Cupos, Recordatorios, disponibilidad del personal (vacaciones y ceses), Dashboard | Asesorías y actividades **cercanas a hoy** | **Ventana base**: de 60 días atrás a 120 días adelante |
| **Vigencia** de cada matrícula (`enrollmentValidity`), **puerta de verificación**, reporte de matrículas, recordatorios de vigencia | La **primera asesoría** de cada matrícula (da la fecha desde la que corre la vigencia y si se entregaron los materiales), aunque sea de hace un año | **Siempre cargadas**: son una por matrícula (crecen con las matrículas, no con el tiempo) |
| «Pendientes de marcar» (una asesoría vieja que sigue «Reservada») | Las que no están en un estado final, sea cual sea su fecha | **Siempre cargadas** |
| **Historial del alumno**, ficha de la matrícula, pantalla de Alumnos | Todo lo de **un alumno** (asesorías, historial, seguimiento) | **Bajo pedido**, al abrirlo |
| Registrar una sesión (comparar con la sesión anterior) | El seguimiento anterior **de ese alumno** | **Bajo pedido**, al abrir la sesión |
| **Reportes** de Psicopedagogía y de Matrículas, **Auditoría** | Un **rango de fechas** | **Bajo pedido**, con el filtro del reporte |
| **Calendario** al cambiar a un mes fuera de la ventana | Ese mes | **Bajo pedido**, al navegar |
| El historial de eventos (`psy_eventos`) | Solo el de una asesoría o actividad que se abre, o un rango en la auditoría | **Bajo pedido**; es la tabla más grande y **ya no se lee al iniciar** |

Lo que **no cambia**: las reglas de la base (cupos, cruces, 24 horas, responsable disponible, bloqueo por actividad…) se aplican siempre sobre TODOS los datos, porque corren dentro de la base. Solo cambia qué copia tiene el navegador para mostrar y avisar antes de guardar.

## Diseño

1. **La base no cambia de reglas; se le agregan índices** (migración 0038, sin cambio de comportamiento; la 0034 es la recepción anticipada de transferencias, la 0035 el hueco de caja, la 0036 el número de matrícula y la 0037 las gimnasias del material educativo): `asesorias (fecha)`, `asesorias (alumno_id, fecha)`, `asesorias (matricula_id) where es_primera`, `asesorias (estado)` para las abiertas, `psy_eventos (ref_id)`, `seguimientos (alumno_id, fecha)` y `actividades (fecha)`. Se confirma con `get_advisors` y `EXPLAIN`.
2. **El repositorio de la agenda** gana lecturas parciales: `loadBase({ from, to })` (ventana + primeras asesorías + abiertas + cupos + políticas + cronogramas y actividades de los meses de la ventana con sus inscritos), `loadRange({ from, to })`, `loadStudent(studentId)` (con su historial y seguimiento) y `loadEvents(ids)`. `loadAll` desaparece.
3. **`utils/agendaCoverage.ts` (regla pura)**: qué rangos de fechas y qué alumnos ya están cargados, cómo se suman (unión de rangos), qué falta para cubrir un pedido (`missingRanges`). Con su `check-agenda-coverage.ts`.
4. **`useAgenda`** guarda la cobertura junto con las filas, junta los pedidos iguales que llegan a la vez y los mezcla con `mergeAgendaRows` (ya existe). Después de cada operación sigue releyendo solo las filas tocadas (`refreshFor`): eso no cambia.
5. **El contexto** ofrece dos consultas (declaradas en `NON_CAPABILITY_ACTIONS`): `ensureAgendaRange(from, to)` y `ensureStudentAgenda(studentId)`, más `agendaCoverage` para que una pantalla sepa si lo que muestra está completo. Una pantalla que pide algo no cubierto muestra «Cargando…» y se completa sola.
6. **Las reglas que recorren «toda la lista»** (`enrollmentValidity`, `verificationGate`, `psyReminders`, `staffAvailability`, `sessionMetrics.previousMetrics`, `enrollmentFicha`, `psyReport`, `reportEnrollments`, `audit`) no se reescriben: reciben la lista que haya y se les garantiza lo que necesitan (primeras asesorías, abiertas, ventana, alumno o rango). Una **prueba de equivalencia** compara, con datos de ejemplo grandes, el resultado de cada regla con la lista completa contra el resultado con la ventana + primeras + abiertas: tiene que ser idéntico donde la regla lo promete.

## Entregas

| # | Qué | Se prueba con |
|---|---|---|
| **12A** | **Medición del volumen** (ver «Por qué»), índices (migración 0038) + repositorio con lecturas parciales + `agendaCoverage` + `check-agenda-coverage.ts`. Todavía nada cambia en pantalla: `loadAll` sigue ahí. | Copia de la base con asesorías de mentira en varios tamaños: tiempo de inicio de sesión y de cada lectura con y sin índice |
| **12B** | Inicio de sesión con la **carga base** (sin historial ni seguimiento); Programación, Cupos, Recordatorios, Dashboard y disponibilidad del personal funcionan con la ventana. | Prueba de equivalencia + navegador con datos de mentira |
| **12C** | Bajo pedido: Historial del alumno, ficha de matrícula, registrar sesión, Alumnos, calendario fuera de la ventana. | Navegador con datos de mentira; revisar que cada pantalla diga «Cargando…» y se complete |
| **12D** | Bajo pedido por rango: reportes y Auditoría; se retira `loadAll`; se mide el inicio de sesión con el volumen simulado. | Medición antes/después y los 56+ `check-*` |

**En el mismo lote**, porque tocan lo mismo: las **reglas de Personal que hoy solo se comprueban en el cliente** (no dar vacaciones, cesar ni cerrar la asignación de quien tiene agenda) pasan a exigirse también en la base (`inactivar_personal`, `cesar_contrato`, `editar_contrato`, cierre de asignaciones). Con la agenda parcial en el navegador, esa comprobación local ya no es confiable; la base las ve completas.

## Decisiones que se proponen (el usuario las confirma o las cambia)

1. **Ventana base: tamaño por decidir con la medición de 12A.** Se partía de −60 a +120 días; con los datos del usuario (1 200 a 2 600 asesorías por semana) −60 días son 10 000 a 22 000 asesorías, así que no es un número chico (ver la tabla de «Datos dados por el usuario»). Se elige con lo medido y con lo que cada pantalla necesita ver sin elegir un alumno ni una fecha; lo demás se pide al navegar. Es un número en un solo lugar, se ensancha o se achica.
2. **Las primeras asesorías y las abiertas siempre cargadas**, sin importar la fecha (las necesitan la vigencia y la verificación).
3. **El historial (`psy_eventos`) y el seguimiento solo bajo pedido.**

## Riesgos y cómo se cuidan

- **Una regla que pierde datos sin avisar** (por ejemplo, una vigencia mal calculada porque falta la primera asesoría): por eso las primeras y las abiertas son parte de la carga base y hay una prueba de equivalencia por regla.
- **Pantallas que muestran «incompleto» como si fuera todo** (un reporte de un mes que no se terminó de cargar): el contexto expone la cobertura y los reportes esperan a `ensureAgendaRange` antes de calcular.
- **Pedidos repetidos o a la vez:** se juntan por rango y por alumno; una lectura que falla no rompe lo ya cargado (igual que hoy con las demás lecturas).
- **Después de guardar:** no cambia: se vuelven a leer solo las filas tocadas.

## Cómo se mide que salió bien

- El inicio de sesión con el volumen más grande medido en 12A tarda lo mismo que con unas pocas asesorías (la carga base no crece con el tiempo, solo con las matrículas y los meses de la ventana).
- Ninguna pantalla pide la agenda entera.
- Todos los `check-*` en verde, más `check-agenda-coverage.ts` y la prueba de equivalencia.
