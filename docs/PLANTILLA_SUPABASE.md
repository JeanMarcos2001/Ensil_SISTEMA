# Plantilla de datos para conectar el sistema a Supabase (paso 10)

> **Documento histórico** de la conexión con Supabase (noviembre de 2026). Los puntos marcados ⏳ y 🟡 ya se resolvieron; sirve como registro de cada migración. El estado actual está en `INFORME_ESTADO_DEL_PROYECTO.md`.

Rellena lo que esté marcado con ⏳ y pásamelo en el chat (o pega este archivo completo).
**Nunca** pegues la clave `service_role`, la contraseña de la base ni contraseñas de personas.
Estado al 2026-11-04.

## Decisión tomada: proyecto de Supabase aparte para el sistema ✅

El sistema **no** comparte el proyecto de la web y el panel (`jtrugvxgztnxbhwjtiou`). Motivos:
- Aísla el dinero, los pagos y los datos de menores de un proyecto con políticas abiertas y sin rama de pruebas (ver `HALLAZGOS_PROYECTO_WEB_SUPABASE.md`).
- Esquema limpio: RLS desde el primer día, `sede_id` en cada tabla, roles y cuentas propios.
- Cero riesgo para la web y el panel en producción.

La conexión con la web (por ejemplo que una entrevista agendada llegue al sistema) se resolverá más adelante por un canal controlado, no compartiendo tablas.

## Resumen: qué falta

| Bloque | Estado | Qué falta |
|---|---|---|
| A. Proyecto nuevo | ✅ | Creado y conectado (Auth responde). Pendiente solo regenerar la clave secreta que se pegó en el chat. |
| C. Sedes | 🟡 | Las 17 sedes están listadas. Falta la empresa de cada una y confirmar el almacén central. |
| D. Cómo entra la gente | 🟡 | Método y correo del Superusuario ✅. Falta elegir el servicio de correo (se puede dejar para antes de crear cuentas reales). |
| E. Cómo ejecutar los cambios | 🟡 | CLI instalado, con sesión y enlazado ✅. Falta decidir scripts pegados vs `db push`. |
| G. Almacén central | ✅ | Separación aceptada y **hecha en el código** (2026-11-05). Falta solo a qué empresa pertenece. |

---

## A. Proyecto nuevo de Supabase ✅

**Cómo crearlo** (supabase.com → New project):
| Campo | Qué poner |
|---|---|
| Nombre | `ensil-sistema` (o el que prefieras) |
| Región | **South America (São Paulo)**, la más cercana a Perú |
| Contraseña de la base | Una larga y única; **guárdala en tu gestor de contraseñas y no me la pases** |
| Plan | Para desarrollo basta el gratis. **Antes de cargar datos reales, pasar a Pro**: el gratis pausa el proyecto tras un tiempo sin uso y no incluye respaldos (verifica precios vigentes) |

**Datos que me pasas** (Project Settings → API):
| Dato | Valor |
|---|---|
| URL del proyecto | ✅ `https://bgatbloodorruzjmbvxu.supabase.co` |
| Clave pública | ✅ `sb_publishable_…` (recibida; también la `anon` antigua) |
| Referencia del proyecto | ✅ `bgatbloodorruzjmbvxu` |
| Plan | Gratis por ahora; pasar a Pro **antes del primer dato real** (matrícula o pago) |
| ⚠️ Clave secreta (`sb_secret_…`) | Se pegó en el chat el 2026-11-04. **No se guardó en ningún archivo** y nada del sistema la usa; hay que **eliminarla** en Project Settings → API Keys → «Secret keys» (la que se necesite luego se crea nueva) |
| Región | `us-east-1` (no São Paulo); se deja así: la diferencia desde Perú es pequeña |
| ⚠️ Clave de Resend (`re_…`) | Se pegó en el chat el 2026-11-04. **No se guardó en ningún archivo**; hay que **eliminarla** en Resend → API Keys y crear otra cuando se configure el correo; esa nueva la escribe el usuario directamente en Supabase (Authentication → SMTP), sin pasarla por el chat |

La clave pública puede compartirse; la `service_role` **nunca**. Irá en `.env.local` (ignorado por git).
⚠️ `.env.local` hoy apunta todavía al proyecto de la web: se reemplaza por el nuevo en cuanto lo tenga (el código del sistema aún no lo usa).

## C. Sedes del sistema 🟡

> **Esta tabla NO es la tabla real de la base**: es solo una hoja para juntar datos. La tabla real la diseño yo en la migración.
> Las columnas «Correo» y «Responsable» se pueden **dejar vacías**: el correo es opcional y se agrega después, y el responsable es una persona del módulo Personal, que aún no existe en la base.
> La columna «¿Almacén central?» queda **en revisión** (ver bloque G): probablemente el almacén deje de ser una sede.

Las 17 sedes de la web (confirmado: **son todas**; los ids 17 y 18 no existen). Sus datos públicos (dirección exacta, referencia, ubicación, teléfonos) los copio yo de la web al script de carga; tú solo completas lo que el sistema necesita y la web no tiene.

| id web | Nombre | Departamento · Distrito | Empresa ⏳ | ¿Almacén central? | Correo (opcional) | Responsable (opcional) |
|---|---|---|---|---|---|---|
| 1 | Piura | Piura · Piura | [ ] | no | | |
| 2 | Chiclayo | Lambayeque · Chiclayo | [ ] | no | | |
| 3 | Cajamarca | Cajamarca · Cajamarca | [ ] | no | | |
| 4 | Trujillo | La Libertad · Trujillo | [ ] | no | | |
| 5 | Los Olivos | Lima · Los Olivos | [ ] | **sí (propuesto, confirmar)** | | |
| 6 | San Isidro | Lima · San Isidro | [ ] | no | | |
| 7 | Huancayo | Junín · El Tambo | [ ] | no | | |
| 8 | Puno | Puno · Puno | [ ] | no | | |
| 9 | Juliaca | Puno · Juliaca | [ ] | no | | |
| 10 | Arequipa | Arequipa · Cayma | [ ] | no | | |
| 11 | Cusco Magisterio | Cusco · Cusco | [ ] | no | | |
| 12 | Cusco Marcavalle | Cusco · Wanchaq | [ ] | no | | |
| 13 | Tacna | Tacna · Tacna | [ ] | no | | |
| 14 | Huaraz | Áncash · Huaraz | [ ] | no | | |
| 15 | Ica | Ica · Ica | [ ] | no | | |
| 16 | Ayacucho | Ayacucho · Ayacucho | [ ] | no | | |
| 19 | Ilo | Moquegua · Ilo | [ ] | no | | |

**Hay varias empresas** (confirmado 2026-11-04), cada una con un grupo de sedes. La empresa es una entidad aparte (Organización → Empresas); la sede solo apunta a la suya. Completa la empresa de cada sede en la tabla de arriba y estos datos de cada empresa (el RUC es obligatorio: las fichas y contratos lo imprimen):

| Empresa (razón social) | RUC | Nombre comercial | Estado |
|---|---|---|---|
| ⏳ [ ] | [ ] | [ ] | Activo |
| ⏳ [ ] | [ ] | [ ] | Activo |

## D. Cómo entra la gente ⏳

| Decisión | Mi recomendación | Tu respuesta |
|---|---|---|
| Método de ingreso | Correo + contraseña (Supabase Auth); el PIN queda solo para el cambio rápido de usuario en el mismo equipo (tarjetas de atajo) | ✅ Aceptado |
| Correo del primer Superusuario (quien crea todo) | — | ✅ `marketing@ensilperu.com` (confirmado el 2026-11-04) |
| ¿Cada persona puede cambiar su contraseña? | sí | ✅ Sí (recuperación con código al correo) |

Las cuentas reales de cada sede se cargan después; para el primer paso basta el Superusuario.

### D.2 Correos, códigos y contraseñas (cómo funcionará)

1. **Validar que el correo existe:** solo se comprueba **enviando un mensaje**. Al crear una cuenta, el Superusuario la **invita** por correo; la persona abre el enlace y elige su propia contraseña. Hasta que no lo haga, la cuenta no entra. Esa invitación necesita la clave secreta, por eso se hace en una **función de Supabase (Edge Function)** que comprueba que quien la llama es Superusuario; la clave secreta nunca está en el navegador ni en el repositorio.
2. **Enviar correos reales:** el envío que trae Supabase es solo de pruebas (muy limitado). Para producción hay que configurar un **servicio de correo propio (SMTP)**, con el dominio autenticado (SPF, DKIM, DMARC) para que no caiga en spam. **Recomendación: Resend (plan gratis)** enviando desde un subdominio (p. ej. `envios.ensilperu.com`) para no tocar el SPF de Google Workspace; alternativa gratuita: Brevo. Evitar el SMTP de Google Workspace ligado a una persona (si esa persona cambia su clave o se va, dejan de llegar los códigos). Verificar los límites gratuitos vigentes antes de contratar. ✅ Comparado el 2026-11-04: Resend gratis = 3.000 correos/mes, 100/día, 3 dominios; Brevo gratis = 300/día pero es una herramienta de campañas. **Elegido: Resend.** El DNS de `ensilperu.com` lo sirve `wperu.com` (ns21/ns22.wperu.com), donde se compró el dominio; el correo (MX) es de Google Workspace; `envios.ensilperu.com` está libre. Nota: el SPF actual del dominio (`v=spf1 +a +mx +ip4:… include:relay.mailchannels.net ~all`) no incluye a Google (`_spf.google.com`); revisarlo aparte, sin tocarlo para esto.
   - **Cuentas con correo no institucional** (p. ej. Psicopedagogía): el sistema **no** restringe el dominio del correo; la invitación llega a cualquier correo. La cuenta se desactiva desde el sistema (no depende del buzón).
3. **Olvidé mi contraseña:** la persona pide un código al correo (Supabase puede enviar un código de 6 dígitos o un enlace) y define una contraseña nueva. No interviene nadie más.
4. **El Superusuario NO ve ni administra contraseñas** (nadie puede: se guardan cifradas). Lo que sí hace: invitar, cambiar el correo, activar/desactivar, forzar el cierre de sesión y **enviar un restablecimiento** al correo de la persona; en caso extremo, una contraseña temporal que obliga a cambiarla. Así cada acción queda a nombre de quien la hizo (trazabilidad).
5. **PIN de atajo:** la primera vez cada persona entra con correo y contraseña en ese equipo; luego aparece como **tarjeta** y se vuelve a entrar con su PIN. Es una comodidad contra cambios accidentales, no seguridad fuerte: la sesión se cierra por inactividad.

## E. Cómo vamos a ejecutar los cambios en la base ⏳

| Pregunta | Respuesta |
|---|---|
| ¿Cómo se ejecutan los scripts SQL? | ✅ Con `npx supabase db push` desde las migraciones del repositorio (decidido 2026-11-04; pedirá la contraseña de la base la primera vez) |
| ¿Tienes el CLI de Supabase instalado? (permite versionar las migraciones en el repositorio) | ✅ Instalado en el proyecto: `npx supabase --version` → 3.0.0. ✅ `login` hecho por ti; ✅ `link` al proyecto `bgatbloodorruzjmbvxu` hecho (2026-11-04, sin contraseña de la base: se pedirá solo al subir migraciones con `db push`) |

**Nota sobre el CLI:** se usa con `npx supabase` (instalado como dependencia de desarrollo; la instalación global con npm no está soportada). Una sola vez, en tu terminal: `npx supabase login` (abre el navegador) y `npx supabase link --project-ref bgatbloodorruzjmbvxu` (te pide la contraseña de la base: la escribes tú, yo no la veo).

## G. Almacén central y ventas ⏳ (decisión de diseño)

Hoy el almacén central **es la filial Los Olivos** marcada con `isWarehouse`, y el stock se guarda por *artículo + filial*. Eso significa que Los Olivos vende desde el mismo stock con el que abastece a las demás filiales: **mezcla el stock de ventas con el del almacén**.

**Propuesta (mi recomendación):** el almacén central pasa a ser una **entidad aparte**, sin sede ni empresa de alumnos, con su propio stock.
- Cada sede, **incluida Los Olivos**, tiene su **propio stock de venta** y recibe del almacén igual que las demás.
- El almacén **no vende**: solo recibe compras, envía a las sedes y recibe devoluciones.
- Los Olivos tiene su Administrador de sede (sin funciones del almacén) y el almacén tiene sus propias cuentas de Almacén.
- Impacto en el código: se reemplaza `Branch.isWarehouse` por un almacén propio y el stock, envíos, transferencias y recepciones pasan a usar «ubicación de stock» (el almacén o una sede). Conviene hacerlo **antes** de crear las tablas de stock.

| Pregunta | Respuesta |
|---|---|
| ¿Aceptas separar el almacén central de la sede Los Olivos? | ✅ Sí (2026-11-04) |
| ¿Se quedará el almacén físicamente en Los Olivos? (no afecta al modelo, solo a la dirección del almacén) | ⏳ [ ] |
| ¿A qué empresa pertenece el almacén? (si las sedes son de empresas distintas, enviar libros a una sede de otra empresa es una operación entre empresas: conviene confirmarlo con el contador) | ⏳ [ ] |

**Diseño propuesto (resumen):** una «ubicación de stock» puede ser el almacén o una sede. El stock se calcula a partir de **movimientos** que nunca se editan (entrada de compra, despacho, recepción, venta, devolución, ajuste con motivo). Un despacho descuenta del almacén al salir y suma a la sede al recibir; lo que queda en medio está «en tránsito», y una diferencia al recibir se registra con motivo. Entre sedes no hay traslado directo (regla vigente). Inventario inicial = un movimiento de ajuste por ubicación.

---

## Cómo lo voy a hacer

1. **Primer alcance:** sedes, roles, cuentas y permisos con inicio de sesión real (Supabase Auth). Después matrículas, pagos y stock, siempre con `sede_id` en cada tabla y la sede decidida por la base (RLS), no pantalla por pantalla.
2. **Todas las tablas nacen con RLS activo y sin acceso para `anon`.** Entra solo quien tiene sesión **y** la función necesaria (las mismas funciones del registro, `utils/capabilityRegistry.ts`).
3. **Las sedes no se borran**, solo se inactivan; las claves entre tablas usan `ON DELETE RESTRICT`.
4. **Los scripts son migraciones** (`supabase/migrations/AAAAMMDDHHMMSS_nombre.sql`; el CLI exige esa marca de tiempo) en el repositorio, pequeñas y con su script de deshacer en `supabase/deshacer/`; el sistema sigue funcionando con datos de ejemplo hasta que cada pantalla se pase a la base.
   - **0001 `acceso_base`** (redactada, auditada contra el código y probada en un Postgres en memoria, 72 comprobaciones; **subida el 2026-11-05** con la versión `20261105181142` (Empresas y Filiales del sistema ya leen y guardan en ella; la **0002** `sedes_codigo_automatico` le suma el código `FIL-NNN` automático y quita `id_web`; la **0003** `almacenes_funciones` da permisos por función a los almacenes y exige un solo almacén central activo; los **roles y sus funciones** ya los lee y guarda el sistema, y sus 5 roles de partida se cargan con `supabase/seed/roles_de_partida.sql`; las **cuentas** las escribe la Edge Function `usuarios`, desplegada el 2026-11-05), 8 tablas con RLS y 0 permisos para `anon`): empresas, sedes, almacenes, roles, funciones por rol, cuentas y sus sedes/almacenes, con RLS y sin acceso `anon`. La primera cuenta se crea con `supabase/seed/primer_superusuario.sql` (no es migración).
   - **Auditoría de la 0001 contra el código (2026-11-04)** — ajustes hechos: (1) el código de sede lo escribe la persona y la pantalla no exige formato: la base acepta 2–20 letras/números/guion y compara sin mayúsculas; (2) el alcance «Todas» de una cuenta existe hoy (`scopeOfUser`): se agregó `cuentas.todas_las_sedes`; (3) las funciones `org-empresas:delete` y `org-filiales:delete` existen en el registro: se agregó el borrado con ellas, protegido por `RESTRICT`; (4) al separar el almacén, su personal ya no se asigna a una sede: se agregó `cuenta_almacenes`. Los ids de las 186 funciones del registro caben en el formato de la base y las 13 que usan las políticas existen.
   - **Reglas que NO quedan en la base** y deberá aplicar la Edge Function de usuarios (hoy están en `roleBuilder.ts`, `session.ts` y `staffAccess.ts`): rol activo y solo el Superusuario da el rol del sistema (`accountRoleError`), límite de cuentas por sede (`seatLimitError`), nadie cambia su propio rol/estado ni se elimina (`selfAccountError`), una sola cuenta por trabajador y sedes dentro de sus asignaciones (`validateLinkedUser`), PIN (`session.ts`). La base solo garantiza el último Superusuario, el rol del sistema, la unicidad y la integridad.
   - **Hecho en el código el 2026-11-05:** el almacén separado (`Warehouse`, `ALM-NNN`, `stockLocations`, sin `Branch.isWarehouse`; `logisticsRoutes.ts`, `roleBuilder.ts`, `roleMatrix.ts`, `Branches.tsx` y la pantalla nueva Organización → Almacenes). **Ver ≠ mover:** `alcance_total` (todas las sedes) VE el almacén (`app.ve_almacen_lectura`), pero solo quien lo tiene asignado (`cuenta_almacenes`) o el Superusuario lo MUEVE (`app.ve_almacen`); la misma regla vive en `scopeOfUser` y en las contrapartes del código.
   - **Pendientes que no son de la 0001:** los ids de cuenta pasarán de `USR-001` a uuid (aceptado; 12 usos de `currentUser.id`, el resto de las pantallas guarda el nombre, 60 usos); las sedes de las cuentas de personal se derivarán de las asignaciones cuando Personal pase a la base (hoy `syncPatch` ya las mantiene alineadas; en la base `cuenta_sedes` dejará de ser un dato propio para ser una vista de las asignaciones activas con acceso al sistema); las asignaciones de Personal todavía no pueden apuntar a un almacén.
   - Siguientes: 0002 carga de las 17 sedes · 0003 bitácora de cambios · Edge Function de usuarios (invitar, desactivar, cambiar correo) · luego matrículas, pagos y stock.
5. **Las reglas de negocio siguen en `src/utils/*.ts`** (puras, con sus `check-*`); la base las respalda con restricciones y RLS, sin duplicar la lógica en SQL salvo lo imprescindible (seguridad e integridad).

## Personal y asignaciones en la base de datos (2026-11-06)

- **Migración 0004** (`supabase/migrations/20261106100000_personal_y_asignaciones.sql`; para deshacer, `supabase/deshacer/20261106100000_personal_y_asignaciones.down.sql`): tablas `personal` (ids `STF-NNN`, código de 6 dígitos, documento único) y `asignaciones` (ids `ASG-NNN`, una sede **o** el almacén, una principal activa por persona, sin repetir lugar + área activos), políticas RLS por función (`per-personal:*`, `per-asignaciones:*`), disparadores que mantienen la cuenta (nombre, documento, teléfono, sedes y almacén) y la desactivan al dar de baja, y la función `inactivar_personal`. Los errores de negocio de los disparadores usan el código `EN001` y su texto (en español) se muestra tal cual.
- **Cómo aplicarla:** pegar el archivo completo en el SQL Editor de Supabase y ejecutarlo; después registrar la versión con `insert into supabase_migrations.schema_migrations (version, name) values ('20261106100000', 'personal_y_asignaciones');`. Verificar con `select count(*) from public.personal;` (debe dar 0) y `select tablename from pg_tables where schemaname = 'public' and tablename in ('personal','asignaciones');`.
- **Después** hay que volver a desplegar la Edge Function `usuarios` (ahora también lee `personal` y `asignaciones`); desplegarla **antes** de la migración rompería la creación de cuentas.
- Lo que cambia para las cuentas: `cuentas.personal_id` ahora es obligatorio salvo para el rol del sistema, y nombre/documento/teléfono/sedes/almacén dejan de escribirse a mano.

## Asignaciones sin cargo y almacén solo de Logística (2026-11-06)

- **Migración 0005** (`supabase/migrations/20261106120000_asignaciones_sin_cargo.sql`; para deshacer, `supabase/deshacer/20261106120000_asignaciones_sin_cargo.down.sql`): quita la columna `cargo` de `asignaciones` (el cargo sale del contrato) y agrega la restricción `asignaciones_almacen_solo_logistica` (una asignación al almacén solo puede ser del área «Logística»). Si ya hubiera asignaciones al almacén con otra área, la migración se detiene con un aviso y no cambia nada.
- **Cómo aplicarla:** pegar el archivo completo en el SQL Editor y ejecutarlo; después registrar `insert into supabase_migrations.schema_migrations (version, name) values ('20261106120000', 'asignaciones_sin_cargo');`. **Hacerlo antes de guardar asignaciones con la versión nueva de la pantalla**: la pantalla ya no envía el cargo y, hasta que se quite la columna, la base lo seguiría exigiendo.
- Después, volver a desplegar la Edge Function `usuarios` (solo cambia un mensaje de error).

## Acceso Sí/No en la asignación, Superusuario técnico y alcance por sede (2026-11-06)

- **Migración 0006** (`supabase/migrations/20261106140000_acceso_en_asignacion_y_alcance.sql`; para deshacer, `supabase/deshacer/20261106140000_acceso_en_asignacion_y_alcance.down.sql`): reemplaza `asignaciones.rol_sistema` por `con_acceso` (Sí/No; «Sin acceso» → No); impide darle el rol del sistema a una cuenta con persona (disparador `cuentas_validar_personal`); y agrega el alcance por sede a Personal y Asignaciones (funciones `app.ve_persona`, `app.ve_asignacion` y `app.opera_lugar`, y nuevas políticas; la baja `inactivar_personal` también exige el alcance).
- **Cómo aplicarla:** pegar el archivo completo en el SQL Editor y ejecutarlo; después registrar `insert into supabase_migrations.schema_migrations (version, name) values ('20261106140000', 'acceso_en_asignacion_y_alcance');`.
- **Orden:** inmediatamente después, volver a desplegar la Edge Function `usuarios` (lee `con_acceso`). Entre la migración y el despliegue la creación y edición de cuentas falla (la función aún pide `rol_sistema`). La pantalla nueva también necesita la 0006: no guardar asignaciones con la versión nueva antes de aplicarla.

## Contratos y planilla en la base de datos (2026-11-07)

- **Migración 0007** (`supabase/migrations/20261107120000_contratos_y_planilla.sql`; para deshacer, `supabase/deshacer/20261107120000_contratos_y_planilla.down.sql`, que **borra** los contratos y planillas guardados): 7 tablas (`contratos`, `contratos_pago`, `contrato_revisiones`, `planillas`, `planilla_ajustes`, `planilla_lineas`, `planilla_eventos`) con seguridad por filas y **sin escritura directa**; 10 funciones (`crear_contrato`, `editar_contrato`, `cesar_contrato`, `renovar_contrato`, `generar_planilla`, `eliminar_borrador_planilla`, `agregar_ajuste_planilla`, `quitar_ajuste_planilla`, `cerrar_planilla`, `reabrir_planilla`); y una versión nueva de `inactivar_personal` que exige que la persona no tenga contrato vigente. Probada contra Postgres en memoria (121 casos) antes de aplicarla.
- **Cómo aplicarla:** pegar el archivo completo en el SQL Editor del proyecto `ensil-sistema` y ejecutarlo; después registrar la versión con `insert into supabase_migrations.schema_migrations (version, name) values ('20261107120000', 'contratos_y_planilla');`. Verificar con `select count(*) from public.contratos;` (debe dar 0) y `select proname from pg_proc where proname in ('crear_contrato','cerrar_planilla');` (deben salir las dos).
- **Orden:** aplicarla **antes** de desplegar el código nuevo en Vercel (sin las tablas, Contratos y Planilla muestran un error de carga). **No hace falta** volver a desplegar la Edge Function `usuarios`.
- **Los sueldos van en una tabla aparte** (`contratos_pago`): solo los lee quien tiene «Ver remuneraciones». El cargo, la empresa y las fechas los ve quien ve a Personal, Contratos o Planilla. La planilla solo la lee quien tiene la función, «Ver remuneraciones» y alcanza todas las sedes (hoy: Administración general, Contabilidad y el Superusuario).
- **Cada contrato tiene su empresa** (`contratos.empresa_id`, obligatoria; no depende de la sede donde trabaja) y **cada planilla es de una empresa y un mes** (`PLA-AAAA-MM-EMP-NNN`): con las 6 empresas, cada RUC cierra la suya.
- **Migración 0008** (`supabase/migrations/20261107150000_contrato_cambiar_empresa.sql`; para deshacer, `supabase/deshacer/20261107150000_contrato_cambiar_empresa.down.sql`): la empresa de un contrato **se puede cambiar** al editarlo (con motivo), salvo que una planilla cerrada incluya el contrato o haya ajustes en el borrador de su empresa actual; y un contrato conserva su empresa aunque se inactive después. Solo reemplaza dos funciones (`editar_contrato` y `app.contrato_validar`). Probada contra Postgres en memoria (21 casos). **Aplicada y registrada el 2026-11-07.**

## Régimen laboral de las empresas (2026-11-07)

- **Migración 0009** (`supabase/migrations/20261107170000_empresas_regimen_laboral.sql`; para deshacer, `supabase/deshacer/20261107170000_empresas_regimen_laboral.down.sql`): agrega `empresas.regimen_laboral` (`MYPE` o `General`, por defecto `MYPE`). Las 6 empresas actuales son MYPE (confirmado por el usuario). Probada contra Postgres en memoria (7 casos). **Aplicada y registrada el 2026-11-07.**
- Solo orienta la planilla **referencial**: en MYPE la planilla muestra únicamente lo ordinario (sueldo, asignación familiar, aportes de pensión, renta y ajustes) y la gratificación, la CTS y el aporte de salud del empleador los calcula contabilidad. El sistema no paga ni liquida al personal.

## Catálogo comercial en la base de datos (2026-11-07)

- **Migración 0010** (`supabase/migrations/20261107190000_catalogo_comercial.sql`; para deshacer, `supabase/deshacer/20261107190000_catalogo_comercial.down.sql`, que **borra las tablas con sus datos**): crea `programas`, `niveles`, `tipos_pago`, `tarifarios`, `promociones` y `origenes_lead` (ids numéricos como texto). Leer: cualquier cuenta vigente. Escribir: la función del registro de cada pantalla (`com-programas:create|edit|delete`, …, `cfg-leads:…`). Disparadores que validan otra vez las reglas, impiden eliminar lo que ya se usa y guardan quién creó y quién cambió cada fila. **Aplicada y registrada el 2026-11-07**; probada contra Postgres en memoria (86 casos).
- **Datos de partida:** `supabase/seed/catalogo_comercial.sql` (**generado**: `npx tsx scripts/doc-catalogo-seed.ts`; repetible; sin «Especialización»). Cargado el 2026-11-07: 4 programas, 4 niveles, 5 tipos de pago, 8 tarifarios, 2 promociones y 5 orígenes de leads. Los precios son de prueba.

## Artículos, precios de venta y recetas en la base de datos (2026-11-07)

- **Migración 0011** (`supabase/migrations/20261107210000_articulos_y_recetas.sql`; para deshacer, `supabase/deshacer/20261107210000_articulos_y_recetas.down.sql`, que **borra las tablas con sus datos** y devuelve los guardias de la 0010): crea `articulos` (el id es el SKU), `articulo_precios` (historial; nadie lo escribe directo) y `recetas`. Funciones nuevas: `crear_articulos(jsonb, jsonb)` (artículos y sus precios generales, todo o nada) y `agregar_precio_articulo(...)` (cierra la vigencia abierta y registra el precio nuevo); piden `log-catalogo:create` / `log-catalogo:edit_price`. Leer: cualquier cuenta vigente. Editar artículos y recetas: la función de cada pantalla. Los artículos y las recetas no se eliminan. **Aplicada y registrada el 2026-11-07**; probada contra Postgres en memoria.
- **Datos de partida:** `supabase/seed/articulos_y_recetas.sql` (**generado**: `npx tsx scripts/doc-articulos-seed.ts`; repetible; carga los paquetes después de sus componentes). Cargado el 2026-11-07: 5 artículos, 3 precios y 3 recetas. Requiere el catálogo comercial (0010) cargado.
- **Avisos del analizador de Supabase:** las dos funciones nuevas aparecen como «ejecutables por usuarios con sesión»: es intencional (cada una pide su función por dentro), como las de contratos y planilla.

## Stock, kardex, envíos, transferencias y recepciones en la base de datos (2026-11-09)

- **Migración 0012** (`supabase/migrations/20261109100000_stock_y_kardex.sql`; para deshacer, `supabase/deshacer/20261109100000_stock_y_kardex.down.sql`, que **borra el stock, el kardex y los ajustes guardados**): crea `stock`, `kardex` y `ajustes`; ayudantes `app.mover_stock` (el único movimiento), `app.exigir`, `app.puede_mover`, `app.puede_ver_ubicacion`; y las funciones `registrar_ingreso_stock`, `registrar_ajuste_stock`, `empaquetar_articulo`, `desempaquetar_articulo`, `definir_stock_minimo`, `vender_articulo`, `entregar_materiales` y `reponer_por_reversa`. Nadie escribe las tablas (solo se leen); un disparador impide cambiar la cantidad sin un movimiento y otro impide modificar o borrar el kardex y los ajustes. El almacén no se inactiva con mercadería y una sede con stock no se elimina. **Aplicada y registrada el 2026-11-09.**
- **Migración 0013** (`supabase/migrations/20261109120000_envios_transferencias_y_recepciones.sql`; para deshacer, `supabase/deshacer/20261109120000_envios_transferencias_y_recepciones.down.sql`, que **borra los envíos, transferencias, incidencias, couriers y métodos de envío guardados**; el stock ya movido NO se revierte): crea `couriers`, `metodos_envio`, `envios`, `transferencias` e `incidencias_recepcion`, y las funciones `crear_envio`, `editar_envio`, `cambiar_estado_envio`, `eliminar_envio`, `crear_transferencia`, `editar_transferencia`, `cambiar_estado_transferencia` y `confirmar_recepcion`. Los couriers y métodos se escriben directo con la función `cfg-couriers:create|edit`; el resto, solo con las funciones. **Aplicada y registrada el 2026-11-09** (la pegó el usuario en el editor SQL de Supabase); probada contra Postgres en memoria.
- **Datos de partida:** `supabase/seed/logistica_inicial.sql` (**generado**: `npx tsx scripts/doc-logistica-seed.ts`; repetible: el stock solo se carga si todavía no hay filas y entra como ingreso «Saldo inicial» en el kardex). Requiere las dos migraciones, los artículos y las sedes y el almacén reales. **Cargado el 2026-11-09:** 20 filas de stock con su kardex, 2 couriers y 4 métodos de envío.
- **Pruebas de las migraciones:** se corren contra una copia de la base en memoria (PGlite) con cuentas de ejemplo por rol: lectura por lugar, quién mueve, todo o nada, el kardex que no se toca, los estados de envíos y transferencias, la recepción (con diferencias, sin recibir dos veces) y el deshacer. Los guiones están en la carpeta temporal de la sesión; si se necesitan de nuevo, se reconstruyen a partir de las reglas de `docs/REGLAS_DE_NEGOCIO.md`.
- **Avisos del analizador de Supabase:** las funciones públicas nuevas aparecen como «ejecutables por usuarios con sesión»: es intencional (cada una pide su función por dentro), como las de contratos, planilla y artículos.

## Titulares y alumnos en la base de datos (2026-11-10)

- **Migración 0014** (`supabase/migrations/20261110100000_titulares_y_alumnos.sql`; para deshacer, `supabase/deshacer/20261110100000_titulares_y_alumnos.down.sql`, que **borra los titulares, alumnos y vínculos guardados**): crea `titulares`, `alumnos` y `alumno_titulares` (el vínculo, con orden). Funciones públicas: `crear_personas(jsonb)` (varios titulares y alumnos y las actualizaciones de alumnos existentes, todo o nada), `editar_titular(text, jsonb)` y `editar_alumno(text, jsonb)`; ayudantes `app.tiene_alguna`, `app.exigir_alguna`, `app.puede_leer_alumnos` y `app.puede_leer_titulares` (las listas de funciones que leen un alumno o un titular salen del registro de funciones del código y `check-people-db.ts` las compara). Nadie escribe las tablas (solo leer y eliminar con función). Un disparador impide eliminar un titular con alumnos. **Aplicada y registrada el 2026-11-10**; probada contra Postgres en memoria.
- **Datos de partida:** `supabase/seed/personas_de_ejemplo.sql` (**generado**: `npx tsx scripts/doc-personas-seed.ts`; repetible: solo carga si todavía no hay titulares ni alumnos; conserva los códigos TIT-001… y ALU-001… y deja la numeración continuando desde ahí). **Cargado el 2026-11-10:** 5 titulares, 5 alumnos y 5 vínculos. Son datos de prueba: cuando se empiece con datos reales se borran desde Personas (un alumno con matrículas en memoria no se elimina; las matrículas de ejemplo vuelven al reiniciar).
- **Avisos del analizador de Supabase:** las tres funciones públicas nuevas aparecen como «ejecutables por usuarios con sesión»: es intencional (cada una pide su función por dentro), como las de contratos, artículos y stock.

## Despliegue en Vercel y enlaces de los correos (2026-11-06)

- **Vercel** publica `main` del repositorio `JeanMarcos2001/Ensil_SISTEMA` (proyecto `ensil-sistema`, dirección provisional `https://ensil-sistema.vercel.app`; el dominio propio vendrá después). `vercel.json` reenvía todas las rutas a `index.html` (el sistema es de una sola página: sin esto, recargar `/organizacion/usuarios` daría 404).
- **Variables de entorno en Vercel** (Project Settings → Environment Variables, en Production, Preview y Development; hay que **volver a desplegar** después, porque Vite las incorpora al construir): `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY` (las mismas de `.env.local`; es la clave pública, nunca la `service_role`) y `VITE_APP_URL` (`https://ensil-sistema.vercel.app`, sin barra final). Sin las dos primeras el sistema muestra «Falta configurar el servidor».
- **Enlaces de los correos** (invitación, «olvidé mi contraseña», «reenviar acceso»): llevan a `VITE_APP_URL` (`utils/appUrl.ts`); si no está definida, a la dirección de la pestaña (por eso una cuenta creada desde `localhost` mandaba a `localhost`). Además Supabase solo respeta la dirección si está en **Authentication → URL Configuration**: *Site URL* = la de Vercel y, en *Redirect URLs*, `https://ensil-sistema.vercel.app/**` (más `http://localhost:3000/**` y `http://localhost:4173/**` para trabajar en local).
- Una invitación ya enviada conserva la dirección con la que se creó: se corrige con «Reenviar acceso» desde el sistema ya configurado.

## Empresas y sedes reales (cargadas el 2026-11-07)

Están en la base **6 empresas y 16 sedes**, cada sede con su empresa. El detalle completo (RUC, dirección, referencia, teléfonos, mapa y foto de cada sede) está en [`DATOS_SEDES.md`](DATOS_SEDES.md); se **genera** con `npx tsx scripts/doc-sedes-reales.ts`, que también escribe `supabase/seed/empresas_y_sedes_reales.sql` (no es una migración: se pega una sola vez en el SQL Editor del proyecto `ensil-sistema`; es repetible y todo o nada). El script valida los datos con las mismas reglas de Organización antes de escribir nada.

El almacén central pertenece a **SILEE**, igual que Los Olivos.

| Empresa | RUC | Código | Sedes |
|---|---|---|---|
| SILEE E.I.R.L. | 20610010289 | `EMP-001` | Los Olivos, Trujillo |
| COLEGIO ENSIL DE LAS AMERICAS E.I.R.L. | 20611694092 | `EMP-002` | — (ninguna por ahora) |
| EDITORIAL ENSIL DE LAS AMERICAS TACNA | 20533093133 | `EMP-003` | Tacna, Cusco Marcavalle |
| ENSIL INT EIRL | 20612421243 | `EMP-004` | Ayacucho, Ica, Huaraz, Huancayo, Puno |
| ENSIL EVOLUTION S.R.L. | 20612459313 | `EMP-005` | Piura, Chiclayo, Cajamarca, San Isidro, Juliaca, Arequipa |
| ENSIL REVOLUTION S.A.C. | 20614185229 | `EMP-006` | Cusco Magisterio |

- **Piura** es de Ensil Evolution (el usuario aclaró que la de Colegio Ensil «no cuenta»). Como la sede ya existía con Colegio Ensil, el script le corrigió la empresa; **la pantalla no permite cambiar la empresa de una sede ya creada**, así que un cambio así se hace por SQL.
- **Estas sedes son la única lista de sedes del sistema** (desde el 2026-11-07): se leen al iniciar sesión y todas las pantallas las usan; los datos de ejemplo apuntan a los mismos códigos (`src/data/realOrg.ts`).
- **Ilo** (en la web) **no se cargó**: el usuario pidió esperar; falta definir su empresa.
- Las 4 empresas nuevas se cargaron con la razón social **como la escribió el usuario** y con una nota en «Observaciones»: confirmarla con la ficha RUC de SUNAT.
- `supabase/seed/filiales_de_prueba.sql` quedó obsoleto (Piura ya no es de Colegio Ensil); se retira en la limpieza de pruebas.

## Matrículas y dinero en la base de datos (2026-11-10)

- **Migración 0015** (`supabase/migrations/20261110140000_matriculas_y_dinero.sql`; para deshacer, `supabase/deshacer/20261110140000_matriculas_y_dinero.down.sql`, que **borra las matrículas, planes, cuotas, pagos, movimientos de caja, notas de crédito y grupos promocionales guardados** y devuelve los alumnos y titulares a verse sin límite por sede): crea `matriculas`, `planes`, `cuotas` (con lo cobrado en cada una), `pagos` (con sus partes), `movimientos_caja`, `notas_credito` y `grupos_promocionales`, los candados de «solo se agrega» (pagos, caja y notas), la función pública `aplicar_cambios_matricula(p_accion text, p jsonb)` (una llamada atómica por acción, con la función del registro, las tablas permitidas, la sede y los invariantes del dinero) y el alcance por sede (también de alumnos y titulares).
- **Cómo se aplicó (2026-11-10: la migración la pegó el usuario en el editor SQL; la carga de partida la ejecuté yo; ya está hecho y verificado: 5, 5, 10 y 11). Para una copia nueva de la base, el orden es este y va ANTES de subir el código:**
  1. Pegar y ejecutar todo `supabase/migrations/20261110140000_matriculas_y_dinero.sql` (empieza con `begin;` y termina con `commit;`: es todo o nada).
  2. Registrar la versión: `insert into supabase_migrations.schema_migrations (version, name) values ('20261110140000', 'matriculas_y_dinero');`
  3. Pegar y ejecutar `supabase/seed/matriculas_de_ejemplo.sql` (las 5 matrículas de ejemplo con sus planes, pagos y caja; repetible: si ya existen no se vuelven a cargar). Requiere los titulares y alumnos de ejemplo (`personas_de_ejemplo.sql`), el catálogo comercial y las sedes reales, que ya están cargados.
  4. Comprobar: `select (select count(*) from public.matriculas) m, (select count(*) from public.planes) pl, (select count(*) from public.pagos) pa, (select count(*) from public.movimientos_caja) c;` debe dar 5, 5, 10 y 11.
- **Avisos del analizador de Supabase:** `aplicar_cambios_matricula` aparece como «ejecutable por usuarios con sesión»: es intencional (por dentro pide la función del registro de cada acción y la sede), como las funciones de contratos, artículos, stock y personas.
- **Si no se aplica antes de subir:** al iniciar sesión el sistema muestra «No se pudieron cargar las matrículas, los pagos y la caja» con un botón para reintentar.
