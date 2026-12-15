# Calendario de admisión de FP · Análisis, propuesta e implementación

**Fecha:** 15 de diciembre de 2026 · **Estado:** implementado en el worktree (fase 1 y fase 2 del plan) con 3 comunidades piloto verificadas; el resto de comunidades quedan en estado vacío honesto hasta recopilar y verificar sus fuentes.

---

## 1. Resumen ejecutivo y recomendación

CorteFP no tenía ningún dato ni interfaz de calendario de admisión: solo enlaza a los portales oficiales de admisión de cada territorio en `src/data/ccaa-metadata.ts` (líneas 27–35 y 66–510). En cambio, ya existía todo lo necesario para añadir esta sección sin romper la arquitectura: páginas estáticas/SSG (`README.md:340–358`), capa de datos con Zod en servidor (`src/data/repository.ts:41–123`), URL como estado (`CatalogoCiclos.tsx:61–116`), formato de fechas sin zona horaria (`src/lib/format.ts:38–62`), sistema visual sobrio (`DESIGN.md`) y presupuesto de JavaScript vigilado (`README.md:352`).

**Recomendación implementada:**

- Ruta `/calendario` (todas las comunidades, filtros y cronología) y `/calendario/[comunidad]` (19 páginas SSG, con estado vacío honesto donde aún no hay datos).
- Un JSON por comunidad en `data/calendario/<slug>.json` validado con Zod (`src/types/calendario.ts`), con fases tipadas, fuente oficial (URL + fecha de verificación) y estado del curso (`verificado` / `pendiente_publicacion_oficial`).
- Política editorial estricta: solo fechas publicadas por la administración; lo pendiente se muestra sin fechas estimadas; las fechas de un curso anterior se marcan como **solo informativas** y no se pueden exportar.
- Cuenta atrás y «próximo plazo» calculados **solo en cliente** con la fecha y hora de `Europe/Madrid` (hidratación segura: el HTML estático no contiene cuentas atrás ni estados que caduquen).
- Exportación `.ics` (RFC 5545) generada en el navegador y enlace a Google Calendar, sin backend ni peticiones de red.
- Tres comunidades piloto con datos reales verificados el **15-12-2026** (Castilla y León, Castilla-La Mancha y Madrid) para el curso 2026-2027, más la entrada `2027-2028` en estado pendiente. Las otras 16 comunidades no tienen archivo y muestran un estado vacío con enlace a su portal oficial.

**Esfuerzo estimado:** fases 0–2 (lo implementado) ≈ 10–15 jornadas persona; extender la recopilación verificada a las 16 comunidades restantes ≈ 8–16 jornadas editoriales adicionales (varias publican calendarios solo en PDF) más 2–4 de desarrollo/automatización.

---

## 2. Estado actual relevante

### 2.1 Qué existía y se ha reutilizado

| Archivo / patrón | Qué aporta | Uso en el calendario |
| --- | --- | --- |
| `src/data/ccaa-metadata.ts:9–42, 66–510` | 19 territorios con `portalOficial`, `portalAdmision`, color, nombre | Cada comunidad del calendario hereda nombre, color y portal oficial; el estado vacío enlaza a `portalAdmision.url` |
| `src/types/fp-base.ts:7–77` | `COMUNIDAD_IDS`, `GRADOS`, `MODALIDADES`, `CURSO_REGEX`, `FECHA_ISO_REGEX` sin Zod | Base de los esquemas y de los filtros cliente |
| `src/types/fp.ts:59–70, 194–216` | Patrón de fechas ISO, fuentes con URL y validación Zod | `FuenteCalendarioSchema`, `fechaCalendarioISO` |
| `src/data/repository.ts:41–123` | Lectura `fs` + Zod + caché por proceso + registro de errores | `src/data/calendario.ts` replica el patrón para `data/calendario/*.json` |
| `src/lib/format.ts:38–62` | Fechas con anclaje a mediodía UTC para evitar desfases | El calendario formatea fechas desde la cadena ISO con meses propios (sin `Intl`), aún más determinista |
| `src/app/fuentes/page.tsx:50–236` | Cabecera editorial, cifras entre filetes, bloque de transparencia y CTA | Estructura de `/calendario` |
| `src/app/comunidades/[slug]/page.tsx:17–19, 60–62` | `generateStaticParams` para los 19 slugs y estado vacío honesto | `/calendario/[slug]` y `EmptyCommunity` como referencia de tono |
| `src/components/fp/UrlParamsObserver.tsx:12–21` y `CatalogoCiclos.tsx:84–116` | URL como estado en páginas estáticas: lectura al montar, evento `cortefp:urlparams`, `history.replaceState` | Filtros de `CalendarioExplorer` |
| `src/components/layout/Footer.tsx:34–70`, `CommunityHeader.tsx:79–95`, `HomeExplorer.tsx:171–183` | Enlaces de navegación existentes | Punto de entrada al calendario en pie, ficha de comunidad y home |
| `tests/fp.test.ts:463–524` | Pruebas de fuentes oficiales por host | Pruebas equivalentes en `tests/calendario.test.ts` |
| `next.config.ts:7–16` | `outputFileTracingIncludes` para JSON leídos en servidor | Añadido `./data/calendario/**/*.json` |

### 2.2 Qué no existía

- Ningún dato de calendario en `data/` (solo `data/ccaa/*.json`, `data/catalogo-ciclos.json`, `data/fuentes/plantilla.csv`) ni página, componente, tipo o test de calendario (comprobado con búsqueda `calendario|calendar|.ics|countdown`).
- Ninguna dependencia de fechas o iCalendar en `package.json` (sin `date-fns`, `dayjs`, `luxon`, `ical-generator`).
- No hay backend, base de datos, cuentas ni envío de correos: el proyecto es estático salvo `/api/busqueda` (`README.md:341`).

### 2.3 Restricciones estructurales detectadas

1. **SSG + contenido dependiente de la fecha:** una página estática generada en junio mostraría «quedan 3 días» caducado en julio. Cualquier etiqueta de estado (abierto, próximo, finalizado, curso anterior), cuenta atrás o filtro «solo próximos» debe calcularse en cliente tras hidratar; el HTML del servidor solo lleva fechas absolutas, fuentes y textos estáticos.
2. **Hidratación:** el HTML del servidor no conoce la zona horaria del visitante. Se usa `useSyncExternalStore` con `getServerSnapshot = () => null` y un snapshot por minuto en `Europe/Madrid`.
3. **Zod fuera del cliente:** los esquemas Zod pesan (~120 KB, `README.md:352`). Se sigue el patrón `fp-base.ts`/`fp.ts`: constantes y etiquetas en `calendario-base.ts`, esquemas solo en servidor/scripts, componentes cliente con `import type`.
4. **Presupuesto JS:** sin Motion ni Glisse nuevos en la ruta; solo Select de Radix ya usado en el catálogo y botones nativos.
5. **Diseño:** superficies sólidas `.data-sheet`, filetes hairline, `tabular-nums`, un solo acento y colores semánticos solo para estados (`DESIGN.md:33–74`).

### 2.4 Evidencia externa verificada (consulta: 15-12-2026)

Se consultaron portales oficiales para fundamentar el modelo; **no se ha inventado ningún calendario completo** y solo se han cargado fases en los tres pilotos que se pudieron leer y contrastar directamente en HTML oficial:

| Portal oficial consultado | Qué muestra el 15-12-2026 | Lección para el modelo |
| --- | --- | --- |
| [Comunidad de Madrid · Admisión en FP](https://www.comunidad.madrid/educacion/admision-formacion-profesional) (última actualización 11-09-2026) | Curso 2026-2027 con plazos separados por nivel y modalidad (Grado Superior 25 jun–2 jul; Grado Medio 22–29 jun; Grado Básico 19–26 jun; virtual 1–7 sep; Especialización 2–7 sep; UFIL 1–12 jun) y resoluciones de suspensión (28-07-2026) y ampliación de plazos de matrícula (31-07-2026) | Una comunidad puede tener varios calendarios por nivel/modalidad y modificarlos a mitad de proceso: hacen falta `niveles`, `modalidad`, `proceso`, `fechaUltimaModificacionOficial` y notas |
| [Castilla y León · Calendario de admisión y matrícula](https://www.educa.jcyl.es/fp/es/admision-alumnado-87329/calendario-admision-matricula) (BOCYL 28-05-2026) | Curso 2026/2027 presencial: solicitud (17 jun–7 jul), baremación provisional (10 jul), reclamaciones (10–14 jul), adjudicaciones (20 jul, una antes de las 12:00 y otra desde las 12:00), matrícula (20–23 jul), resultas, reservas, periodo extraordinario (septiembre), listado final «antes del 23 de septiembre» y solicitudes fuera de plazo desde el 28 de septiembre durante el primer trimestre | Fases solapadas, horas límite, fechas aproximadas y abiertas sin cierre; `proceso` y `precision` son imprescindibles |
| [Castilla-La Mancha · Admisión FP presencial](https://educacion.castillalamancha.es/admision-de-alumnado/fp-presencial) (Resolución 22-04-2026, DOCM 29-04-2026) | Curso 2026/2027 GM y GS presencial: ordinario (solicitud 4 may–2 jun, sorteo 10 jun, provisional 22 jun, reclamaciones 23–25 jun, definitiva 30 jun, matrícula 1–3 jul), lista de espera (1.ª y 2.ª adjudicación y matrícula en julio), extraordinario (solicitud 2–7 sep, sorteo 10 sep, adjudicación 16 sep, matrícula 17–21 sep) y vacantes sin lista de espera (22 sep) | Listas de espera y extraordinario encajan como `proceso`; la página también cubre solo GM/GS: hay que declarar el alcance en `notas` |
| [Galicia · Admisión FP 2026-2027](https://www.edu.xunta.gal/fp/admision-fp-26-27) y [Calendarios](https://www.edu.xunta.gal/fp/admision-fp-26-27-calendario) | Calendarios distintos por tipo de oferta (ordinaria/modular, FP básica ordinaria y adultos, FP dual intensiva, formación acelerada, especializaciones) en PDF y convocatoria de enero a junio | El modelo debe admitir colectivo/oferta y varias convocatorias; los PDF exigen transcripción humana |
| [Cataluña · Preinscripción FP](https://preinscripcio.gencat.cat/ca/inici) y [GS](https://preinscripcio.gencat.cat/ca/estudis/fp-grau-superior/inici/) | Curso 2026-2027 organizado por nivel; calendario por nivel, lista con puntuación provisional, lista tras reclamaciones, sorteo de empates, oferta final, lista de admitidos y plazas vacantes | Fases de publicación y reclamación con nombres propios de cada comunidad; el `titulo` debe ser literal y el `tipo` normalizado |
| [Andalucía · Escolarización FP](https://www.juntadeandalucia.es/educacion/portales/web/escolarizacion/formacion-profesional) | Curso 2026/2027 con ofertas diferenciadas (GB, colectivos específicos, GM/GS, cursos de acceso, especialización, modular) y calendario por oferta | Mismo patrón: nivel + colectivo + proceso; no hay un calendario único por comunidad |
| [Comunidad Valenciana · Procedimiento](https://ceice.gva.es/es/web/formacion-profesional/admision-alumnado-en-ciclos-formativos) | Curso 26-27 en resolución del DOGV (27-04-2026), corrección e instrucciones (18-05-2026); el resumen de calendario es un PDF (Anexo VI) | Las fechas pueden vivir en PDF: no se automatiza la extracción; se transcriben y verifican a mano |
| [Ministerio · Ceuta, admisión FP presencial](https://www.educacionfpydeportes.gob.es/contenidos/ba/ceuta-melilla/ceuta/formacionprofesional/admision-fp/admision-presencial.html) | En la fecha de consulta la página sigue titulada «Curso 2025/26» y muestra el calendario 2025-2026 | Incluso la web oficial puede estar desactualizada: hay que guardar y mostrar el curso real de cada fuente; nunca reetiquetar como curso nuevo |

---

## 3. Propuesta funcional

### 3.1 Rutas y navegación

- `/calendario`: cabecera editorial, cifras de cobertura (comunidades con calendario verificado, fases verificadas, pendientes de publicación oficial, última verificación), explorador con filtros y cronología, bloque «Cómo verificamos las fechas» y aviso legal.
- `/calendario/[comunidad]`: 19 páginas SSG (`generateStaticParams` sobre `COMUNIDAD_IDS`), canónicas por comunidad, con migas, enlace al portal oficial, al calendario general y a la ficha de notas de corte. Si no hay archivo, muestra un estado vacío honesto con enlace al portal oficial.
- Entradas: pie de página (`Footer`), ficha de comunidad (`CommunityHeader`, junto a «Portal oficial») y home (`HomeExplorer`, junto a «Ver fuentes oficiales»), siempre con `prefetch={false}` o `PrefetchLink` para no descargar chunks de más. No se añade a la barra flotante para no romper su `match` de activos ni el ancho en 320 px (`FloatingNavbar.tsx:14–21, 47–75`).

### 3.2 Vista cronológica y filtros

- Filtros: **Comunidad** (solo en `/calendario`), **Curso**, **Enseñanza** (Básico, Medio, Superior, Especialización) y **Trámite** (Solicitudes, Listas provisionales, Reclamaciones, Listas definitivas, Adjudicaciones, Matrícula, Sorteo, Vacantes, Otros). Botón de alternancia «Solo plazos abiertos o próximos» y «Limpiar filtros».
- Por defecto se abre el **último curso con fechas verificadas** para que la página estática tenga cronología real; los cursos pendientes aparecen en el selector con la etiqueta «· pendiente». En diciembre de 2026 el curso por defecto es 2026-2027 (marcado como solo informativo tras montar) y 2027-2028 aparece como pendiente.
- Cronología agrupada por mes, ordenada por fecha de inicio (y hora), con `<ol>`, `<time dateTime>`, rango de fechas, insignia de estado, metadatos (comunidad, enseñanzas, modalidad, colectivo, proceso), descripción literal, nota de precisión, enlace a la fuente oficial y fecha de verificación.
- Semántica de filtro de enseñanza: una fase con `niveles: []` aplica a todas las enseñanzas; si se filtra por una enseñanza concreta, las fases generales siguen visibles.

### 3.3 Estados editoriales y cómo se muestran

| Estado | Cuándo | Interfaz |
| --- | --- | --- |
| Verificado | `estadoVerificacion: "verificado"` y fase futura/abierta | Fila normal con insignia «Próximo», «Abierto», «Último día» o «Hoy» (calculada en cliente), fuente y fecha de verificación, botones de exportación |
| Pendiente de publicación oficial | Curso con `estadoVerificacion: "pendiente_publicacion_oficial"` y `fases: []` | Tarjeta «· Pendiente de publicación oficial» con enlace al portal oficial; nunca se muestran fechas estimadas; el esquema rechaza fases en un curso pendiente |
| Curso anterior / solo informativo | Curso seleccionado anterior al curso objetivo (`curso < cursoObjetivo`) | Franja ámbar «Curso X · fechas solo informativas», insignia «Solo informativo» en cada fase, sin exportación, sin cuenta atrás. El curso objetivo se calcula en cliente: de enero a septiembre es el curso que empieza ese año; desde octubre, el siguiente |
| Fase finalizada | Fecha de Madrid posterior al cierre (o a la hora límite) | Insignia «Finalizado» atenuada y sin exportación |
| Fecha aproximada / abierta / con hora | `precision: "aproximada" | "abierta" | "con_hora"` | Insignia propia, nota literal de la fuente y hora en «hora peninsular»; en ICS se indica que es aproximada o sin cierre |
| Sin calendario verificado | No existe `data/calendario/<slug>.json` | En `/calendario` lista plegable «Comunidades sin calendario verificado todavía»; en la ficha de comunidad, panel con enlace al portal oficial |

### 3.4 Cuenta atrás y «próximo plazo»

- Solo se calcula tras montar, con la fecha y hora de `Europe/Madrid`. Muestra el plazo abierto que cierra antes o, si no hay, el siguiente en empezar: título, comunidad, rango largo, «Quedan N días» / «Último día» / «Faltan N días» / «Empieza hoy» / «Sin cierre publicado».
- El día de cierre se incluye salvo hora límite; con hora límite, el criterio es conservador (a la hora indicada el plazo se considera cerrado). Se indica «Hora peninsular (Europe/Madrid) · día de cierre incluido».
- Actualización cada 30 s solo mientras la pestaña está visible y al recuperar foco; sin animaciones ni `aria-live` sobre el contador que cambia (evita ruido en lectores de pantalla); el bloque sí es `aria-live="polite"` para anunciar cambios de filtro, no ticks.

### 3.5 Añadir al calendario personal

- Botón por fase «Añadir (.ics)» y enlace «Google Calendar», visibles solo cuando la fase es exportable (verificada, del curso objetivo o posterior y no finalizada) y tras montar.
- Botón «Añadir a mi calendario (N)» en la cabecera de la cronología: descarga un único `.ics` con las fases visibles que sean exportables.
- Todo se genera en el navegador con `Blob` + `URL.createObjectURL`; no hay backend, ni envío de datos, ni cuentas. Aviso visible en `aria-live="polite"` tras descargar o si falla. Los recordatorios los gestiona la app de calendario (VALARM); CorteFP no envía avisos. Se advierte de que los eventos ya importados no se actualizan si la administración cambia una fecha.

### 3.6 Móvil y escritorio

- Escritorio: barra de filtros en rejilla de 4 columnas, cronología a una columna con acciones a la derecha (`md:grid-cols-[minmax(0,1fr)_auto]`), mismo lenguaje `.data-sheet` que el catálogo y fuentes.
- Móvil: filtros apilados, botones de exportación y enlaces de al menos 40–44 px de alto, sin tablas horizontales, texto a 12–16 px, todo operable con una mano. El resumen de cuenta atrás se apila en vertical.
- El selector de filtros usa Radix Select (componente temático existente), nunca `<select>` nativo, conforme a `DESIGN.md:113`.

### 3.7 Accesibilidad

- Estructura semántica: `<nav aria-label="Migas de pan">`, `h1`–`h4` jerárquicos, `<ol>` para la cronología, `<time dateTime="AAAA-MM-DD">` y texto oculto con el rango largo («Del 25 de junio de 2026 al 2 de julio de 2026, ambos inclusive») para lectores de pantalla.
- Estado nunca solo por color: siempre texto («Abierto», «Finalizado», «Solo informativo», «Pendiente de publicación oficial»).
- Contraste con los tokens existentes (`--success`, `--warning`, `--accent-strong`, `--muted-foreground`); foco visible global (`globals.css:219–222`); controles Radix con `aria-label`; `aria-pressed` en el botón de alternancia; contador de resultados y avisos de descarga con `aria-live="polite"`.
- Enlaces externos con icono `ExternalLink`/`ArrowUpRight` y, en los botones de exportación, `aria-label` que indica que se abre una pestaña nueva.
- Sin Motion; `prefers-reduced-motion` no se ve afectado porque no hay animaciones en la sección.

### 3.8 Textos principales

- H1 `/calendario`: «Calendario de admisión».
- H1 comunidad: «Calendario de admisión en {comunidad}».
- Subtítulo: «Plazos de solicitud, listas provisionales, adjudicaciones y matrícula de Formación Profesional, comunidad por comunidad. Solo publicamos fechas comprobadas en la web oficial de cada administración, con su fuente y la fecha de verificación.»
- Pendiente: «La administración todavía no ha publicado el calendario de admisión de {curso}. No mostramos fechas estimadas ni copiamos las del curso anterior como si fueran actuales.»
- Curso anterior: «Curso {curso} · fechas solo informativas. Estás viendo el calendario de un curso anterior: estos plazos ya han pasado y no son los del curso {objetivo}. No se pueden añadir a tu calendario.»
- Sin archivo: «Todavía no hemos verificado el calendario de {comunidad}».
- Descarga: «Calendario descargado. Ábrelo para añadir el plazo a tu app de calendario.»
- Error: «No se pudo generar el archivo .ics en este navegador. Prueba con el enlace de Google Calendar.»
- Aviso legal: «CorteFP es un proyecto independiente sin afiliación con ninguna administración pública… la información vinculante es la que publica tu comunidad autónoma. Horas expresadas en hora peninsular (Europe/Madrid).»

### 3.9 Casos límite cubiertos

- Fase de un solo día, rango dentro del mismo año, rango que cruza de año, fase abierta sin cierre, fecha aproximada, hora de apertura o de cierre, fases solapadas (se muestran todas; la cuenta atrás prioriza el cierre más cercano), fase que empieza hoy más tarde, cambio de hora, medianoche en Madrid con el dispositivo en otra zona, cambio de curso el 1 de octubre, curso pendiente sin fechas, curso anterior, comunidad sin archivo, filtros sin resultados, archivo inválido o con `comunidadId` incoherente.

---

## 4. Propuesta técnica

### 4.1 Modelo de datos

Un archivo por comunidad en `data/calendario/<slug>.json` (mismo patrón que `data/ccaa/<slug>.json`, diffs aislados por comunidad). Esquema Zod en `src/types/calendario.ts`:

```jsonc
{
  "schemaVersion": 1,
  "comunidadId": "madrid",
  "cursos": [
    {
      "curso": "2026-2027",
      "estadoVerificacion": "verificado",          // o "pendiente_publicacion_oficial"
      "fechaPublicacionOficial": "2026-04-29",      // opcional, si consta
      "fechaUltimaModificacionOficial": "2026-07-31", // opcional
      "fuente": {
        "nombre": "Comunidad de Madrid · Admisión en Formación Profesional",
        "url": "https://www.comunidad.madrid/educacion/admision-formacion-profesional",
        "documentoUrl": "https://…pdf",             // opcional: resolución/instrucciones
        "fechaVerificacion": "2026-12-15"
      },
      "notas": "Alcance, modificaciones oficiales…", // opcional, máx. 900
      "fases": [
        {
          "id": "2026-2027-gs-solicitud",          // único en el archivo, [a-z0-9-]
          "tipo": "solicitud",                      // 9 tipos normalizados
          "titulo": "Presentación de solicitudes · Grado Superior",
          "descripcion": "Plazo único de admisión…", // opcional
          "notaPrecision": "Antes del 23 de septiembre…", // obligatoria si precision=aproximada
          "colectivo": "General",                   // por defecto "General"
          "niveles": ["superior"],                  // [] = todas las enseñanzas
          "modalidad": null,                        // presencial|semipresencial|distancia|dual|null
          "proceso": "ordinario",                   // ordinario|extraordinario|lista_espera|resultas|reservas|fuera_de_plazo|segunda_edicion|otro
          "fechaInicio": "2026-06-25",
          "fechaFin": "2026-07-02",                 // null solo si precision="abierta"
          "horaInicio": null,                       // HH:MM Europe/Madrid; solo con precision="con_hora"
          "horaFin": null,
          "precision": "dia_completo",              // dia_completo|con_hora|aproximada|abierta
          "fuente": { … }                           // opcional: si falta, hereda la del curso
        }
      ]
    }
  ]
}
```

Reglas que valida Zod (y que se prueban en `tests/calendario.test.ts`):

- Curso `AAAA-AAAA` con años consecutivos; cursos no repetidos en el archivo; ids de fase únicos en todo el archivo.
- `verificado` exige al menos una fase; `pendiente_publicacion_oficial` prohíbe fases (no se copian las del curso anterior).
- `fechaFin >= fechaInicio`; `fechaFin: null` solo con `precision: "abierta"`; `precision: "aproximada"` exige `notaPrecision`.
- Horas solo con `precision: "con_hora"`; formato `HH:MM`; si la fase empieza y acaba el mismo día con ambas horas, `horaFin > horaInicio`.
- `niveles` sin duplicados; `id` con minúsculas, números y guiones; URLs de fuente solo `https://`; fechas de verificación y publicación no posteriores a la verificación.
- El cargador comprueba además que `comunidadId` coincide con el nombre del archivo y expone `ArchivoCalendario<T>` (`ok` / `inexistente` / `invalido`).

Vistas serializables (`CalendarioComunidad`) se generan en servidor (`src/data/calendario.ts`) con caché por proceso, cursos ordenados del más reciente al más antiguo. Si un archivo falta o es inválido, la comunidad queda con `tieneCalendario: false` y `cursos: []`.

### 4.2 Lógica temporal y zona horaria

- `src/lib/calendario.ts` es puro, sin Zod y sin dependencias: `partesMadrid`, `fechaHoraMadrid`, `fechaMadrid`, `cursoDeAdmisionDesdeFecha`, `cursoDeAdmision`, `esCursoAnterior`, `sumarDiasISO`, `diasEntreFechas`, `situarFase`, `proximoHito`, `faseEsExportable`, formateadores y generadores de `.ics`/Google Calendar.
- **Fecha de Madrid:** `Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Madrid", hourCycle: "h23", … })`. La zona horaria del dispositivo no influye. Todas las horas oficiales se interpretan en hora peninsular.
- **Aritmética de días naturales:** `Date.UTC(año, mes-1, día)` evita los días de 23/25 h por cambio de hora. Para mostrar fechas se formatea directamente la cadena ISO con meses propios (`MESES_CORTOS`/`MESES_LARGOS`), sin `Intl` ni `Date`, de modo que servidor y cliente producen exactamente el mismo texto.
- **Curso objetivo:** de enero a septiembre, curso que empieza ese año; desde octubre, el siguiente (`ULTIMO_MES_CURSO_EN_CURSO = 9` en `calendario-base.ts`).
- **Hidratación:** `CalendarioExplorer` obtiene la hora con `useSyncExternalStore(suscribirReloj, snapshotAhoraMadrid, () => null)`. En servidor y en la primera pasada de hidratación el valor es `null`: no se pintan cuentas atrás, insignias de estado, aviso de curso anterior ni botones de exportación. Después de suscribirse se recalcula con la hora real; el intervalo de 30 s y los eventos `visibilitychange`/`focus` mantienen la cuenta al día. Así se evita cualquier desajuste de hidratación y que el HTML estático caduque.

### 4.3 Archivos creados y modificados

**Nuevos:**

- `src/types/calendario-base.ts` — constantes y etiquetas sin Zod (tipos de fase, procesos, estados de verificación, precisiones, zona horaria, mes de cambio de curso).
- `src/types/calendario.ts` — esquemas Zod, tipos e interfaces de vista.
- `src/data/calendario.ts` — lectura/validación con caché, vistas por comunidad, resumen.
- `src/lib/calendario.ts` — fechas, cuenta atrás, `.ics`, Google Calendar.
- `src/components/calendario/CalendarioExplorer.tsx` — explorador cliente (filtros, cronología, cuenta atrás, exportación, estados vacíos).
- `src/app/calendario/page.tsx` y `src/app/calendario/[slug]/page.tsx` — páginas SSG.
- `data/calendario/madrid.json`, `castilla-y-leon.json`, `castilla-la-mancha.json` — datos piloto verificados.
- `scripts/validate-calendar.ts` — `npm run calendar:validate` (valida, avisa de hosts distintos al portal y comprueba fechas de verificación no futuras).
- `tests/calendario.test.ts` — 32 pruebas nuevas.

**Modificados (integración mínima):**

- `src/components/layout/Footer.tsx` — enlace «Calendario de admisión».
- `src/components/fp/CommunityHeader.tsx` — enlace «Calendario de admisión» a `/calendario/<id>`.
- `src/components/home/HomeExplorer.tsx` — enlace en el texto del panel del mapa.
- `next.config.ts` — `outputFileTracingIncludes` con `./data/calendario/**/*.json`.
- `package.json` — script `calendar:validate`.
- `README.md` — referencia breve a la nueva sección y datos.

### 4.4 Estado URL y localStorage

- La URL es el estado, sin `localStorage` (no hay nada sensible ni preferencias que merezcan persistirse):
  - `/calendario?comunidad=madrid&curso=2026-2027&nivel=superior&tipo=matricula&proximos=1`
  - `/calendario/madrid?nivel=superior&tipo=matricula`
- Se lee `window.location.search` al montar (igual que `CatalogoCiclos`), se escucha el evento `cortefp:urlparams` de `UrlParamsObserver` y se sincroniza con `history.replaceState` sin recargar. Valores inválidos caen a los predeterminados; «Limpiar filtros» elimina los parámetros.
- Los filtros se omiten en la URL cuando tienen el valor por defecto; los parámetros no se envían a ningún servidor.

### 4.5 Exportación `.ics` y Google Calendar

- **`.ics` (`generarICS`, RFC 5545):** `VCALENDAR` con `VERSION:2.0`, `PRODID`, `CALSCALE:GREGORIAN`, `METHOD:PUBLISH`, `X-WR-CALNAME` y `X-WR-TIMEZONE:Europe/Madrid`. Un `VEVENT` por fase con `UID` estable (`<comunidadId>-<faseId>@cortefp`), `DTSTAMP` UTC, `DTSTART;VALUE=DATE` y `DTEND;VALUE=DATE` **exclusivo** (día siguiente al `fechaFin` incluido; si la fase es abierta, un solo día), `SUMMARY`, `DESCRIPTION` (descripción, comunidad, curso, enseñanzas, colectivo, modalidad, proceso, tipo, horario peninsular, nota de fecha aproximada o «sin fecha de cierre publicada», URL de la fuente, fecha de verificación y aviso de que prevalece la convocatoria oficial), `URL`, `TRANSP:TRANSPARENT` y `VALARM` a 1 día del inicio (y otro `RELATED=END` a 1 día del fin si dura varios días).
- **Codificación:** texto escapado (`\\`, `\;`, `\,`, `\n`), UTF-8, líneas plegadas a 75 octetos sin partir caracteres multibyte y CRLF en todas las líneas. Todo ello está cubierto por pruebas.
- **Google Calendar:** `https://calendar.google.com/calendar/render?action=TEMPLATE&text=…&dates=AAAAMMDD/AAAAMMDD&details=…` con fin exclusivo y sin `ctz` (evento de día completo). Es un enlace secundario; el `.ics` es la vía principal porque funciona sin conexión con Google y en iOS, Android, Outlook y macOS. Se abre en pestaña nueva solo tras pulsar.
- **Privacidad:** ambos se generan en el cliente; no hay backend, ni analítica, ni envío de datos. Al pulsar Google Calendar el navegador envía a Google el título, fechas y detalles del evento (incluida la URL oficial), como cualquier enlace externo.

### 4.6 Rendimiento y presupuesto JS

- `/calendario` y las 19 `/calendario/[slug]` son estáticas/SSG (el build pasa de 26 a 46 páginas estáticas; el único endpoint dinámico sigue siendo `/api/busqueda`). No se añade ninguna API.
- Sin dependencias nuevas de runtime. El cliente del calendario solo usa React, Radix Select (ya presente en el catálogo) y `lucide-react`; sin Motion ni Glisse nuevos.
- En `/comunidades/[slug]` el bloque de calendario se reduce a un enlace de servidor: **0 KB de JS nuevo** en las fichas de comunidad; en la home, un `<Link>` más.
- Los datos que llegan al cliente en `/calendario` son las 19 vistas (con las 3 con cursos; las otras 16 van vacías). En el build, el HTML de `/calendario` con la cronología de las 3 comunidades piloto (39 fases) ronda los 189 KB sin comprimir y el payload RSC ~49 KB; la vista de un curso pendiente sin cronología baja a ~105 KB. Conviene medir con las 19 comunidades cargadas y mantener el payload RSC por debajo de ~120 KB sin comprimir.
- Presupuesto propuesto a verificar en CI/DevTools: JS propio nuevo de la ruta ≤ 15 KB gzip (excluyendo chunks compartidos de React/Next/Radix); sin aumento de JS inicial en `/comunidades/[slug]` ni en `/`. No se ha podido medir el desglose gzip en este entorno porque el build de Next 16 no imprime el tamaño por ruta.

### 4.7 Dependencias

- **Runtime:** ninguna nueva. `Intl` nativo, aritmética UTC y generación de `.ics` propia (~150 líneas) son suficientes y evitan peso y problemas de hidratación.
- **Desarrollo/pruebas:** ninguna nueva. Las pruebas estructurales del `.ics` validan CRLF, plegado, escape, `DTEND` exclusivo, UIDs y contenido. Si en el futuro se quiere validar con un parser iCalendar completo, se justificaría únicamente una dependencia de test (p. ej. `ical.js`), nunca de runtime.

### 4.8 SEO y metadatos

- `metadata` y `alternates.canonical` por ruta (`/calendario`, `/calendario/<slug>`); `generateMetadata` dinámico por comunidad; `openGraph` en español.
- El HTML estático incluye cronología, fechas, fuentes y textos de verificación (el curso por defecto es el último verificado, no el pendiente), lo que ayuda a indexar y a los usuarios sin JavaScript.

---

## 5. Datos y fuentes necesarios

### 5.1 Qué hay cargado y qué falta

| Comunidad | Archivo | Curso 2026-2027 | Curso 2027-2028 | Notas |
| --- | --- | --- | --- | --- |
| Castilla y León | `data/calendario/castilla-y-leon.json` | Verificado, 19 fases (presencial, ciclos y especialización) | Pendiente | Incluye resultas, reservas, extraordinario, hora límite, fecha aproximada y solicitud abierta fuera de plazo |
| Castilla-La Mancha | `data/calendario/castilla-la-mancha.json` | Verificado, 15 fases (GM y GS presencial) | Pendiente | Incluye lista de espera y extraordinario; GB y especialización tienen otro procedimiento |
| Madrid | `data/calendario/madrid.json` | Verificado, 5 fases de solicitud (GB, GM, GS, virtual, especialización) | Pendiente | Solo plazos de admisión publicados en la página; el calendario de actuaciones completo está en PDF y las fechas de matrícula se modificaron en julio |
| Otras 16 | Sin archivo | — | — | Estado vacío honesto con enlace al portal oficial |

Todas las fases cargadas se consultaron el **15-12-2026** en las URLs oficiales de la tabla de la sección 2.4; no se ha completado ningún calendario con fechas deducidas ni con el curso anterior reetiquetado.

### 5.2 Cómo recopilar y verificar cada comunidad restante

1. Abrir `portalAdmision.url` de `src/data/ccaa-metadata.ts` y localizar la página o resolución del curso objetivo (normalmente 2027-2028 a partir de primavera de 2027).
2. Identificar los calendarios por **enseñanza, modalidad, oferta y colectivo** (p. ej., Galicia tiene seis calendarios; Cataluña y Andalucía separan por nivel; Ceuta y Melilla los gestiona el Ministerio).
3. Transcribir cada fase a `data/calendario/<slug>.json` con: id estable, tipo normalizado, título literal, descripción, colectivo, niveles, modalidad, proceso, fechas, horas si existen, precisión y fuente con `fechaVerificacion` (y `documentoUrl` del PDF/resolución si la hay).
4. Si solo existe el curso anterior, crear el curso nuevo como `pendiente_publicacion_oficial` con `fases: []` y conservar el anterior como `verificado` (se mostrará como informativo según la fecha).
5. Ejecutar `npm run calendar:validate`, revisar avisos de hosts (boletines oficiales como `bocyl.jcyl.es`, `docm.jccm.es`, `dogv.gva.es` son válidos aunque difieran del portal), y pasar `npm run typecheck`, `npm run lint` y `npm test`.
6. Revisión por una segunda persona del diff (fuente, curso, fechas, horas y texto) antes de publicar; dejar constancia de la URL y la fecha de verificación en el propio JSON.
7. Repetir la verificación al inicio de cada campaña (abril–septiembre) y siempre que la administración publique una modificación; actualizar `fechaUltimaModificacionOficial`, `fechaVerificacion` y `notas`.

**Nota de actualización:** la web del Ministerio para Ceuta (consultada el 15-12-2026) seguía mostrando el curso 2025/26. Casos así deben registrarse como pendientes o con el curso real de la fuente, nunca como si fueran del curso nuevo; si se carga su calendario, debe comprobarse de nuevo antes.

### 5.3 Automatización posible (no implementada)

- `scripts/validate-calendar.ts` ya valida el esquema y las fechas de verificación. Como siguiente paso se podría añadir un comprobador de enlaces/indicadores (HTTP 200 y presencia del curso o de palabras clave como «calendario»/«admisión») que solo avise, sin extraer ni escribir fechas automáticamente. La transcripción de PDF y la interpretación de resoluciones requieren revisión humana.

---

## 6. Riesgos y mitigaciones

| Riesgo | Mitigación implementada o prevista |
| --- | --- |
| **Precisión orientativa / fechas cambian** | Solo fuentes oficiales con URL y fecha de verificación; la administración puede modificar plazos (Madrid 2026). Se muestra enlace oficial en cada fila y aviso de que prevalece la convocatoria; las modificaciones se anotan en `notas`/`fechaUltimaModificacionOficial`; el .ics incluye la fuente y aviso de no actualización automática |
| **Datos caducados en páginas SSG** | Todo lo dependiente de la fecha (estado, cuenta atrás, curso anterior, exportación) se calcula en cliente con `Europe/Madrid`; el HTML estático solo contiene fechas absolutas y curso. El curso por defecto es el último con datos verificados, y los anteriores se marcan como informativos |
| **Fuente oficial desactualizada o ambigua** | Se registra el curso que realmente publica la fuente (caso Ceuta 2025/26); un curso pendiente no admite fases; `calendar:validate` avisa de fechas de verificación futuras y hosts no coincidentes; revisión humana en cada PR |
| **Confusión de zonas horarias o cambio de hora** | Deadlines siempre en `Europe/Madrid`, indicado en la UI; aritmética de días con UTC; formato de fechas desde ISO; pruebas con invierno, verano, medianoche y cambio de curso |
| **Privacidad** | Sin cuentas, cookies, analítica ni backend; filtros en URL y exportación local; el enlace a Google Calendar solo se activa al pulsar y advierte de que abre Google |
| **Diferencias autonómicas** | Modelo con niveles, modalidad, colectivo, proceso, convocatoria y fuente por fase; no se fuerza una línea nacional; Ceuta/Melilla y comunidades con lengua cooficial se normalizan a español en títulos y se enlaza la fuente original |
| **Accesibilidad** | Texto además de color, `<time>`, rangos largos para lectores, foco visible, objetivos táctiles ≥ 40–44 px, contador `aria-live` sin ticks, sin Motion |
| **Carga editorial** | Piloto de 3 comunidades con estructuras distintas; estados vacíos honestos para el resto; el validador y los tests atrapan errores de esquema; se puede ampliar comunidad a comunidad sin tocar la UI |
| **Enlaces o PDF oficiales caídos** | Cada fase enlaza también al portal de admisión de la comunidad; revisión manual y futuro comprobador de enlaces |

---

## 7. Plan de implantación por fases y esfuerzo

Estimaciones orientativas en jornadas persona (no medidas en el repo).

| Fase | Contenido | Esfuerzo | Estado |
| --- | --- | --- | --- |
| **0. Marco editorial y esquema** | Esquema Zod, constantes, regla de curso objetivo, política de verificación y estados | 1–2 d | Hecho |
| **1. MVP con 3 pilotos** | JSON de Castilla y León, Castilla-La Mancha y Madrid (2026-2027 verificado + 2027-2028 pendiente), cargador, `/calendario`, `/calendario/[slug]`, cronología, filtros URL, estados pendiente/informativo, integración en pie/ficha/home | 5–7 d (incluye ~1,5–2,5 d de recopilación y doble comprobación) | Hecho |
| **2. Cuenta atrás, exportación y frescura** | Reloj de Madrid hidratación-segura, próximo plazo, `.ics` por fase y filtrado, enlace Google Calendar, avisos accesibles, `calendar:validate`, 32 tests | 4–6 d | Hecho |
| **3. Ampliación de cobertura** | 16 comunidades restantes (0,5–1 d cada una según PDF/complejidad; ~8–16 d editoriales) + búsqueda global y indexación si se decide (2–3 d) + comprobador de enlaces en CI y rebuild programado en campaña (2–3 d) | 10–19 d | Pendiente |
| **4. Opcionales** | `.ics` estático por comunidad/curso, avisos por suscripción (requiere hosting/backend), selección de «mis plazos» sin cuentas | 4–8 d | No prioritario |

**Criterio de salida de la fase 2 (alcanzado):** build estático con `/calendario` y 19 fichas, 68 tests en verde (36 existentes + 32 nuevos), `typecheck` y `lint` limpios, sin fechas inventadas y con estados vacíos honestos en 16 comunidades.

---

## 8. Criterios de aceptación y pruebas

**Esquema y datos**

- [x] Rechaza cursos no consecutivos, cursos duplicados, ids de fase duplicados, niveles duplicados, `fechaFin < fechaInicio`, `abierta` con cierre, no abierta sin cierre, `con_hora` sin horas, horas sin `con_hora`, `aproximada` sin nota, URLs no `https`, ids inválidos.
- [x] Rechaza un curso verificado sin fases y un curso pendiente con fases.
- [x] Los 3 JSON reales validan; las 16 comunidades sin archivo devuelven `inexistente` y vista vacía; los cursos salen ordenados de más reciente a más antiguo.
- [x] Todas las fuentes de los datos reales usan `https` y dominio oficial de la comunidad o boletín permitido; todas las fases de cursos verificados heredan o declaran fuente con fecha de verificación.
- [x] `npm run calendar:validate` termina con código 0 y muestra el resumen de cobertura.

**Fechas y cuenta atrás**

- [x] `cursoDeAdmision` cambia el 1 de octubre en hora de Madrid, incluida la noche del 30 de septiembre a las 00:30 peninsulares.
- [x] `sumarDiasISO`/`diasEntreFechas` no se ven afectados por cambios de hora (marzo/octubre, fin de año, año bisiesto).
- [x] `situarFase` distingue próximo, abierto, último día y finalizado; aplica hora de apertura y de cierre; trata fases abiertas sin cierre.
- [x] `proximoHito` elige el cierre más cercano entre abiertos y, si no, la siguiente apertura; devuelve `null` si todo ha pasado.
- [x] `faseEsExportable` bloquea cursos anteriores, pendientes y fases finalizadas.
- [x] El componente usa `useSyncExternalStore` con snapshot de servidor `null`: verificado en el HTML generado que no aparecen «Quedan…» ni etiquetas de estado dependientes de la fecha.

**Exportación**

- [x] `.ics` con CRLF, cabecera y cierre, `DTSTAMP` UTC, `UID` único y estable, `DTEND` exclusivo (día siguiente al último incluido), eventos de varios días con dos avisos y de un día con uno.
- [x] Escape de `\\ ; ,` y saltos de línea, acentos y `ñ` conservados, plegado a ≤ 75 octetos y despliegue correcto.
- [x] Fases aproximadas y abiertas se describen sin inventar un cierre.
- [x] Enlace de Google Calendar con `action=TEMPLATE`, fechas de fin exclusivo, texto y detalles codificados.

**Accesibilidad, UX y rendimiento**

- [x] HTML estático de `/calendario` con cronología, fuentes y fecha de verificación; sin cuentas atrás embebidas.
- [x] Controles con etiqueta accesible, `aria-pressed` en el filtro de próximos, `aria-live="polite"` en contador y aviso de descarga, estados con texto y no solo color, `<time>` y rango largo para lectores.
- [ ] Auditoría axe-core manual (escritorio y móvil) de `/calendario`, `/calendario/madrid` y `/calendario/asturias` en navegador: pendiente de ejecutar en un entorno con navegador; no se pudo hacer en este worktree.
- [ ] Medición del bundle gzip de `/calendario` con las 19 comunidades cargadas (presupuesto propuesto: ≤ 15 KB gzip de JS propio nuevo, sin aumentar el JS inicial de las fichas de comunidad): pendiente de medición fina.

**Verificación automática ejecutada**

- `npm run typecheck` → sin errores.
- `npm run lint` → sin errores ni avisos.
- `npm test` → 2 archivos, 68 pruebas en verde (36 existentes + 32 de calendario).
- `npm run build` → compilación correcta; 46 páginas estáticas/SSG (26 previas + `/calendario` + 19 `/calendario/[slug]`), único endpoint dinámico `/api/busqueda`.
- `npm run calendar:validate` → 3 archivos, 3 comunidades, 39 fases verificadas, 16 comunidades sin archivo.

---

## 9. Decisiones abiertas y alternativas descartadas

### Decisiones abiertas

1. **Qué comunidades ampliar primero:** se sugieren Galicia y Andalucía (calendarios por oferta y por nivel) y Cataluña (portal estructurado por niveles), o bien Comunidad Valenciana si se acepta transcribir PDF. Las 16 restantes están sin datos y pueden priorizarse por tráfico.
2. **Indexación en el buscador global:** añadir entradas «Calendario de admisión · comunidad» a `getSearchIndex()` es sencillo, pero requiere decidir si el tipo de resultado es nuevo o se reutiliza «comunidad»; no se ha tocado para no alterar el buscador ni el caché de `prebuild` en este cambio.
3. **Visibilidad de pendientes en la vista por defecto:** ahora el curso por defecto es el último verificado y el pendiente figura en el selector («2027-2028 · pendiente»). Si se prefiere que en diciembre la página abra directamente el curso pendiente, basta cambiar `cursoPorDefecto`, a costa de dejar el HTML estático sin cronología.
4. **Comprobación automática de cambios en fuentes:** un script que detecte si el HTML oficial cambia o menciona el nuevo curso (sin escribir datos) y avise en CI; requiere decidir frecuencia y umbral de aviso.
5. **Recordatorios del `.ics`:** actualmente se incluye `VALARM` a 1 día del inicio y del fin. Puede decidirse no incluir alarmas por defecto o hacerlas configurables si resultan ruidosas.

### Alternativas descartadas

- **Backend, base de datos o suscripción iCal:** no hay backend en CorteFP; una suscripción `webcal` exigiría servicio dinámico, invalidación de caché y política de privacidad. Se descarta para esta fase; se podría ofrecer un `.ics` estático generado en build más adelante.
- **Avisos por correo o push:** requieren cuentas, backend y consentimiento; chocan con el enfoque estático y de privacidad. Los recordatorios quedan en la app de calendario del usuario.
- **Librerías de fechas o iCalendar en runtime (`date-fns`, `dayjs`, `luxon`, `ical-generator`):** innecesarias para el alcance actual y contrarias al presupuesto JS; la generación propia es pequeña y está probada.
- **Vista de cuadrícula mensual tipo calendario:** peor experiencia en móvil, más JS y estado, y menos útil que una cronología con filtros para consultar plazos. Se descarta.
- **Rellenar con fechas del curso anterior o estimaciones:** prohibido por la política editorial; el esquema y la UI lo impiden en cursos pendientes.
- **Añadir el calendario a la barra de navegación flotante:** rompería el ancho en móvil y la lógica de enlace activo; se enlaza desde pie, home y ficha de comunidad.
- **Persistir filtros o comunidad en `localStorage`:** la URL ya resuelve compartir y recargar; no se almacena nada en el dispositivo.
- **Scraping automático de fechas:** las fuentes mezclan HTML, PDF y resoluciones, y la web oficial a veces está desactualizada (Ceuta 2025/26). La transcripción y verificación humana con validación automática es más fiable.

---

## Fuentes oficiales consultadas (15-12-2026)

- Comunidad de Madrid · Admisión en Formación Profesional: <https://www.comunidad.madrid/educacion/admision-formacion-profesional> (última actualización indicada: 11-09-2026).
- Junta de Castilla y León · Calendario de admisión y matrícula FP 2026/2027: <https://www.educa.jcyl.es/fp/es/admision-alumnado-87329/calendario-admision-matricula> · resolución BOCYL 28-05-2026: <https://bocyl.jcyl.es/boletines/2026/05/28/pdf/BOCYL-D-28052026-101-29.pdf>.
- Junta de Comunidades de Castilla-La Mancha · Admisión FP presencial (GM y GS) 2026/2027: <https://educacion.castillalamancha.es/admision-de-alumnado/fp-presencial> · Resolución 22-04-2026 (DOCM 29-04-2026): <https://docm.jccm.es/docm/descargarArchivo.do?ruta=2026/04/29/pdf/2026_3122.pdf&tipo=rutaDocm>.
- Xunta de Galicia · Admisión FP 2026-2027: <https://www.edu.xunta.gal/fp/admision-fp-26-27> · Calendarios: <https://www.edu.xunta.gal/fp/admision-fp-26-27-calendario>.
- Generalitat de Catalunya · Preinscripción FP 2026-2027: <https://preinscripcio.gencat.cat/ca/inici> · FP de grado superior: <https://preinscripcio.gencat.cat/ca/estudis/fp-grau-superior/inici/>.
- Junta de Andalucía · Escolarización FP 2026/2027: <https://www.juntadeandalucia.es/educacion/portales/web/escolarizacion/formacion-profesional>.
- Generalitat Valenciana · CEICE Procedimiento de admisión 26-27: <https://ceice.gva.es/es/web/formacion-profesional/admision-alumnado-en-ciclos-formativos> · Notas de corte: <https://ceice.gva.es/es/web/formacion-profesional/notes-de-tall>.
- Ministerio de Educación, Formación Profesional y Deportes · Ceuta, admisión FP presencial (página con el curso 2025/26 en la fecha de consulta): <https://www.educacionfpydeportes.gob.es/contenidos/ba/ceuta-melilla/ceuta/formacionprofesional/admision-fp/admision-presencial.html>.
- RFC 5545 (iCalendar): <https://www.rfc-editor.org/info/rfc5545/> (plegado de líneas §3.1, `VEVENT` y `DTEND` no inclusivo §3.6.1). Para el enlace de Google Calendar se contrastó el formato de `dates` con fin exclusivo en documentación comunitaria de terceros y se verificará en navegador antes de ampliar su protagonismo.
