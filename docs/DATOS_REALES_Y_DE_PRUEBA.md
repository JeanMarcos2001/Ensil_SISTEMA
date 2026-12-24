# Datos reales y datos de prueba (para marcar)

Creado el 2026-11-23; cifras actualizadas el 2026-12-14. **Cómo usarlo:** en la última columna cambie `[ ]` por `[x]` en «Real» o en «Prueba». La columna «Lo que entendí» sale de lo que usted dijo el 2026-11-23 y de lo que decía `CLAUDE.md`; donde dice **Por confirmar** hay una duda.

«Filas hoy» es lo que tiene la base de verdad (consulta de solo lectura del 2026-12-14).

**Para qué sirve:** antes de cargar los datos reales, con esta lista se arma un script que borre **solo** lo marcado «Prueba» (con su visto bueno y comprobándolo después con consultas). Lo marcado «Real» no se toca.

## 1. Organización

| # | Dato | Filas hoy | Lo que entendí | Su marca |
|---|---|---|---|---|
| 1 | Empresas | 6 | Real (lo dijo usted) | [ ] Real  [ ] Prueba |
| 2 | Sedes (filiales). Falta Ilo. Cada una lleva su código de sede (dictado el 2026-11-23; se carga con `codigos_de_sede.sql`) | 16 | Real (lo dijo usted) | [ ] Real  [ ] Prueba |
| 3 | Almacén central | 1 | **Por confirmar** (dijo que lo de Logística es real) | [ ] Real  [ ] Prueba |
| 4 | Roles y las funciones de cada rol | 7 roles, 224 funciones | **Por confirmar**: son los roles de partida; se van a ajustar | [ ] Real  [ ] Prueba |
| 5 | Cuentas de acceso, con sus sedes y almacén | 5 cuentas, 3 sedes, 1 almacén | **Por confirmar** | [ ] Real  [ ] Prueba |

## 2. Personal

| # | Dato | Filas hoy | Lo que entendí | Su marca |
|---|---|---|---|---|
| 6 | Personal (fichas) | 4 | Prueba (lo dijo usted) | [ ] Real  [ ] Prueba |
| 7 | Asignaciones | 4 | Prueba (lo dijo usted) | [ ] Real  [ ] Prueba |
| 8 | Contratos y sus sueldos | 1 contrato, 1 sueldo | Prueba (lo dijo usted) | [ ] Real  [ ] Prueba |
| 9 | Planilla | 1 planilla, 1 evento | Prueba (lo dijo usted) | [ ] Real  [ ] Prueba |

## 3. Oferta comercial

| # | Dato | Filas hoy | Lo que entendí | Su marca |
|---|---|---|---|---|
| 10 | Programas | 4 | Real (lo dijo usted) | [ ] Real  [ ] Prueba |
| 11 | Niveles | 4 | Real (lo dijo usted) | [ ] Real  [ ] Prueba |
| 12 | Tipos de pago | 5 | **Por confirmar** | [ ] Real  [ ] Prueba |
| 13 | Tarifarios (los precios) | 8 | **Por confirmar**: `CLAUDE.md` decía «precios de prueba» (decisión del 2026-11-07) | [ ] Real  [ ] Prueba |
| 14 | Promociones | 2 | **Por confirmar** | [ ] Real  [ ] Prueba |
| 15 | Orígenes de leads | 5 | **Por confirmar** | [ ] Real  [ ] Prueba |

## 4. Logística

| # | Dato | Filas hoy | Lo que entendí | Su marca |
|---|---|---|---|---|
| 16 | Artículos | 10 | Real (lo dijo usted); `CLAUDE.md` decía de prueba, **confirme artículo por artículo** | [ ] Real  [ ] Prueba |
| 17 | Precios de los artículos | 8 | **Por confirmar** | [ ] Real  [ ] Prueba |
| 18 | Recetas de materiales | 3 | **Por confirmar** | [ ] Real  [ ] Prueba |
| 19 | Stock (las cantidades) | 20 | **Por confirmar** | [ ] Real  [ ] Prueba |
| 20 | Kardex | 29 | **Mezcla**: los saldos iniciales y las ventas, entregas y envíos que salieron de las pruebas | [ ] Real  [ ] Prueba |
| 21 | Couriers | 2 | **Por confirmar** | [ ] Real  [ ] Prueba |
| 22 | Métodos de envío | 4 | **Por confirmar** | [ ] Real  [ ] Prueba |
| 23 | Envíos | 3 | Prueba (se crearon en las pruebas) | [ ] Real  [ ] Prueba |

## 5. Titulares, alumnos, matrículas y dinero

| # | Dato | Filas hoy | Lo que entendí | Su marca |
|---|---|---|---|---|
| 24 | Titulares | 6 | Prueba (lo dijo usted) | [ ] Real  [ ] Prueba |
| 25 | Alumnos y su vínculo con el titular | 6 alumnos, 6 vínculos | Prueba (lo dijo usted) | [ ] Real  [ ] Prueba |
| 26 | Matrículas (tienen el número viejo `MAT-AAAA-NNN` y se quedan así hasta que se borren; las nuevas ya salen con el número de 7 dígitos) | 6 (5 con número viejo y `0740001`, por confirmar) | Prueba (lo dijo usted) | [ ] Real  [ ] Prueba |
| 27 | Planes y cuotas | 6 planes, 18 cuotas | Prueba (lo dijo usted) | [ ] Real  [ ] Prueba |
| 28 | Pagos | 11 | Prueba (lo dijo usted) | [ ] Real  [ ] Prueba |
| 29 | Movimientos de caja | 12 | Prueba (lo dijo usted) | [ ] Real  [ ] Prueba |
| 30 | Cierres de caja | 2 | Prueba (lo dijo usted) | [ ] Real  [ ] Prueba |
| 31 | Caja chica (fondo y movimientos) | 1 fondo, 3 movimientos | Prueba (lo dijo usted) | [ ] Real  [ ] Prueba |
| 32 | Solicitudes sobre matrículas | 1 | Prueba (lo dijo usted) | [ ] Real  [ ] Prueba |

## 6. Psicopedagogía

| # | Dato | Filas hoy | Lo que entendí | Su marca |
|---|---|---|---|---|
| 33 | Asesorías | 2 | Prueba (su reserva de prueba) | [ ] Real  [ ] Prueba |
| 34 | Historial de asesorías y seguimiento | 4 eventos, 1 seguimiento | Prueba | [ ] Real  [ ] Prueba |

## 7. Avisos

| # | Dato | Filas hoy | Lo que entendí | Su marca |
|---|---|---|---|---|
| 35 | Avisos de la campana | 3 | Prueba (nacieron de las pruebas) | [ ] Real  [ ] Prueba |
| 36 | Reglas de los avisos (27 eventos) y plazo de limpieza | 27 eventos, 1 configuración | **No son datos de negocio: son configuración del sistema y se quedan** | (nada que marcar) |

## 8. Tablas vacías (nada que marcar)

Cronogramas, actividades y sus inscripciones, cupos de asesorías, política de cobranza, política de recordatorios de Psicopedagogía, recordatorios (cobranza y Psicopedagogía), plantilla del contrato (usa el texto modelo), notas de crédito, grupos promocionales, correcciones de matrícula, ajustes y líneas de planilla, ajustes de stock, transferencias, requerimientos y sus mensajes, incidencias de recepción, marcas de lectura de avisos.
