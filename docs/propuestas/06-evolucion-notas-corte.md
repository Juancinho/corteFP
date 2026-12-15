# 06 · Evolución de notas de corte (`historico`)

> Documento de análisis y propuesta, actualizado con la implementación realizada en este worktree.
> Fecha de consulta de fuentes oficiales: **15/12/2026**. Los datos de ejemplo van marcados con `isSampleData: true`; no se ha inventado ningún dato que parezca oficial.

## 1. Resumen ejecutivo y recomendación

El esquema (`src/types/fp.ts`, `AdmisionSchema.historico`) y la interfaz (`Sparkline`, `TrendChart`, `DetailSheet`, `ResultsTable`, `CompareView`) ya estaban preparados para una serie histórica, pero los 23.974 registros reales de `data/ccaa/*.json` no traen `historico` (`conHist = 0` en los 16 archivos; README.md:173). La funcionalidad quedaba oculta y la ficha mostraba un estado vacío honesto.

La dificultad de esta mejora **depende por completo de los datos**: no es un problema de UI, sino de conseguir series oficiales comparables por centro, ciclo, modalidad, turno, vía y adjudicación, con escalas que pueden cambiar entre cursos. Algunas comunidades publican archivos de varios cursos (Illes Balears, Aragón, Navarra, Cantabria, Comunidad Valenciana), otras solo el último curso o una herramienta dinámica (Madrid, Cataluña, Murcia, Castilla-La Mancha, Canarias, Galicia), otras publican listados con datos personales que hay que agregar (Castilla y León, La Rioja, Ceuta, Melilla) y tres no publican notas de corte (Asturias, Extremadura, País Vasco).

**Recomendación implementada:**

1. **Modelo sidecar** (`data/historico/<slug>.json`) validado con Zod, separado de los registros actuales para no mezclar cursos pasados en la tabla ni duplicar series en cada fila.
2. **Serie por oferta + vía + adjudicación** con `granularidad` explícita (`via`, `centro-ciclo-turno`, `centro-ciclo`, `ciclo`), escala y estado por cada punto, y fuente opcional por punto.
3. **Reglas antiinvención**: 0 puntos = estado vacío; 1 punto = valor puntual sin línea ni variación; 2 cursos consecutivos en la misma escala = línea y variación; 3+ consecutivos en la misma escala = tendencia. Huecos y cambios de escala rompen el trazo; no se interpola ni se extrapola.
4. **Payload propio compacto y diferido** (`/historico/<slug>`, `v: 1`) para no engordar el payload columnar v2 ni el HTML inicial; el payload v2 de registros actuales queda intacto y sigue aceptando `admision.historico` heredado.
5. **UI**: evolución en la ficha con gráfico + tabla de cursos + avisos de escala, huecos, granularidad y ejemplo; sparkline en tabla; comparador con carga diferida; todo accesible por teclado/lector de pantalla.
6. **Históricos oficiales reales incorporados (consulta 15/12/2026)**: `data/historico/baleares.json` (`isSampleData: false`, 364 series / 364 puntos de 2024-25, 332 con nota y 32 `sin_solicitudes`) y `data/historico/cantabria.json` (`isSampleData: false`, 221 series / 487 puntos de 2021-22, 2022-23 y 2024-25), con scripts de ingesta idempotentes en `scripts/historico/`. Se mantiene `data/historico/ceuta.json` como **ejemplo** separado (`isSampleData: true`, 2 series / 5 puntos) para probar la UI, sin mezclarse con los reales. Los cursos históricos guardados son solo los **anteriores** al actual; el punto 2025-26 lo aporta el registro actual al resolver la serie (así no se duplica ni se fuerza a coincidir con la fuente compilada). Aragón y Navarra quedan documentados como descartados en esta ronda por no existir un empalme de vías verificado con sus datos oficiales.

Esfuerzo estimado (jornadas de persona): **3–4 d** de base técnica/UI + **1–3 d por comunidad** con histórico tabular/PDF limpio (Baleares y Cantabria ya hechas) y **2–4 d por comunidad** con listados con datos personales, herramientas dinámicas o crosswalk de vías pendiente.

## 2. Estado actual relevante (antes y después)

### 2.1 Esquema y datos

- `src/types/fp.ts`: `HistoricoItemSchema` solo tenía `curso` y `notaCorte`; `AdmisionSchema.historico` era opcional (máx. 12). La validación comparaba la nota histórica con `admision.escalaMaxima` (la del curso actual), lo que fallaba si la escala cambiaba entre cursos. **Corregido**: cada punto admite `escalaMaxima`, `estado` (`con_corte`, `sin_corte_vacantes`, `sin_solicitudes`, `sin_datos_publicados`, `por_prioridad`) y `fuente`; se valida contra la escala del propio punto (o la del registro si falta, por compatibilidad).
- `src/types/fp.ts` (nuevo): `GranularidadHistoricaSchema`, `SerieHistoricaSchema`, `DatasetHistoricoSchema`, con comprobación de cursos duplicados, notas fuera de escala, coherencia estado/nota e identidad de serie única.
- `data/ccaa/*.json`: 23.974 registros, 16 comunidades; 22.359 son de 2025-2026, 28 de 2026-2027 (Castilla-La Mancha, Especialización), 787 de Canarias y 800 de Galicia de 2023-2024. Ningún registro real trae `historico`.
- Los códigos `EDU-` de centro y ciclo son claves internas generadas por hash de nombre + localidad / nombre de ciclo (`scripts/scrape-educaweb.mjs:223-233`). Los registros oficiales extra de Madrid/Castilla-La Mancha sí llevan código oficial de centro. Esto condiciona el empalme entre cursos.

### 2.2 Payload columnar v2

- `src/lib/payload.ts`: `FilaCompacta` tiene 9 campos fijos y un 10.º opcional `historico?: HistoricoItem[]`; `comprimirRegistros` lo añade por fila si existe y `descomprimirRegistros` lo reconstruye.
- Problema si se usara para históricos ricos: la serie se repetiría en cada fila (y en cada adjudicación/curso), sin compartir puntos, escalas ni fuentes. Estimación propia replicando la compresión: los 16 payloads actuales suman ~0,9 MB de JSON (Andalucía ~195 KB, Cataluña ~135 KB, Madrid ~93 KB, CLM ~76 KB, CyL ~78 KB); añadir 4 puntos compactos por fila a Andalucía supondría ~350 KB extra de JSON crudo.
- **Decisión**: no tocar el payload v2 para históricos masivos. El histórico viaja en un payload propio `v: 1` con diccionarios (`src/lib/historico-payload.ts`) servido como JSON estático por comunidad en `/historico/[slug]`. El 10.º campo de `FilaCompacta` sigue existiendo para el histórico heredado y los tests de roundtrip pasan.

### 2.3 Utilidades y componentes (estado anterior y cambios)

- `src/lib/fp-utils.ts`: `getTendencia` comparaba los dos últimos puntos no nulos sin comprobar orden, años consecutivos ni escala. Ahora delega en `src/lib/historico.ts` y devuelve una variación solo si los dos últimos cursos numéricos son consecutivos y comparten escala.
- `Sparkline.tsx`: ignoraba la escala por punto y conectaba todos los puntos por índice (comprimía huecos). Ahora dibuja un trazo por tramo consecutivo de la misma escala, puntos individuales y descripción accesible con escala.
- `TrendChart.tsx`: usaba `escalaMaxima` actual para todo el eje y el aria-label, conectaba huecos y calculaba delta entre los dos últimos no nulos. Ahora: 0 puntos → estado vacío; 1 punto → tarjeta de valor puntual; 2+ → SVG con eje temporal real, tramos separados por hueco o escala, normalización explícita a base 10 solo si hay escalas distintas (con aviso y valores originales en tabla), pies de «Variación» (2 puntos) o «Tendencia» (3+ consecutivos en la misma escala) y lista de cursos sin nota numérica.
- `DetailSheet.tsx`: la sección «Evolución histórica» resuelve la serie del registro (`resolverHistorico`), muestra chip de variación solo si es comparable, aviso de serie de ejemplo, aviso de granularidad reducida, aviso de cambio de escala, aviso de huecos, estado de carga, `TrendChart` y tabla de cursos (curso, corte, escala, estado, fuente). Ya no se muestra «esta vía» si la serie es agregada.
- `ResultsTable.tsx`: la columna «Histórico» sigue ocultándose si ningún registro filtrado tiene serie; cuando aparece, la cabecera marca «ej.» si el dataset es de ejemplo, y cada sparkline usa la serie resuelta y la escala del registro como fallback.
- `CompareView.tsx`: carga el histórico de las comunidades presentes en el comparador (máx. 4) desde `/historico/<slug>`, sin guardarlo en `localStorage`; muestra variación, sparkline, lista de cursos con estado y escala por punto, granularidad y aviso de ejemplo.
- `CommunityExplorer.tsx` y `src/app/comunidades/[slug]/page.tsx`: el servidor indica `tieneHistorico`; el cliente pide el JSON estático tras hidratar solo si existe, y lo pasa a tabla y ficha. Si no hay histórico, coste cero.

### 2.4 Limitaciones actuales

- **Históricos reales cargados**: Baleares (364 series / 364 puntos de 2024-25; 364/364 enlazan con registros actuales) y Cantabria (221 series / 487 puntos de 2021-22, 2022-23 y 2024-25; 221/221 enlazan). Ceuta sigue siendo el único **ejemplo** (`isSampleData: true`, 2 series / 5 puntos ficticios) y la UI lo marca como tal.
- **Cobertura**: en Baleares enlazan 364 de 393 registros actuales; en Cantabria, 221 de 267 (el resto son ofertas sin fila histórica equivalente publicada, con historia solo de años con corte). Las demás comunidades no tienen histórico cargado y muestran el estado vacío honesto.
- **Discrepancias oficial vs. compilado 2025-26**: Baleares 363/364 coinciden; única discrepancia documentada: CC Sant Josep Obrer I · Sistemas Microinformáticos y Redes · tarde · ESO (oficial 25-26 = 7,52; registro actual = 7,22, valor que coincide con la fila oficial de régimen Intensiu). No se sobrescribe el registro actual en esta tarea.
- **Cantabria 2023-24**: el PDF oficial de ese curso solo publica intervalos («entre 5,01 y 5,5»), no notas exactas por oferta; no se ingiere y el hueco 2022-23 → 2024-25 rompe los tramos del gráfico (no se interpola).
- **Cantabria 2021-22/2022-23**: los XLSX no traen turno; solo se empalman cuando la oferta actual centro+ciclo tiene un único turno. El curso 2021-22 incluye la leyenda oficial que define CUPO 1 = ESO (GM) / Bachillerato (GS), que coincide con la vía actual.
- **Baleares**: el CSV oficial separa vía, turno y régimen (General = presencial, Intensiu = dual) y publica 2024-25 y 2025-26; se guarda solo 2024-25 como histórico. Las celdas vacías de 2024-25 se guardan como `sin_solicitudes` porque la página oficial explica que implican ausencia de aspirantes en esa vía.
- La clave de empalme depende de `centroCodigo`/`cicloCodigo` internos; los scripts usan tablas explícitas de alias de centros/ciclos (documentadas en el propio código) y solo empalman por nombre normalizado exacto tras alias.
- No existe filtro por curso en la tabla actual (`FiltrosComunidad` no incluye curso); por eso los cursos pasados no entran como `registros` de la convocatoria actual.
- El estado `sin_solicitudes` es nuevo en el histórico y no existe en `ESTADOS_ADMISION` de los registros actuales.

## 3. Propuesta funcional

### 3.1 Flujos y UX

- **Tabla de comunidad**: si alguna serie de los resultados filtrados tiene algún punto numérico, aparece la columna «Histórico» con sparkline (solo tramos conectables; un punto se ve como punto; estados sin nota se muestran como «—» con etiqueta accesible). En móvil la sparkline va bajo el corte. Si no hay histórico, la columna no existe (cero ruido).
- **Ficha lateral**: sección «Evolución histórica» con subtítulo adaptado a la granularidad. Chip de variación junto al título: verde si baja, ámbar si sube, gris si igual, con icono y texto (`+0,42 pts`, `Sin cambios`), nunca solo color. Debajo, gráfico + tabla de cursos (alternativa accesible y valores originales con su escala). Fuente enlazada por punto si existe; si el dataset es de ejemplo, aparece aviso destacado y la tabla marca «Ejemplo».
- **Comparador**: filas «Tendencia» e «Histórico publicado» solo si alguna opción tiene serie. Cada opción muestra su variación/sparkline y sus cursos; si aún carga, «Cargando histórico…»; si no tiene, «Sin cursos anteriores publicados.».
- **Estados**:
  - Sin serie (comunidad sin histórico o vía sin serie): estado vacío honesto «Sin serie histórica publicada. La fuente oficial de esta convocatoria no incluye cursos anteriores para esta vía. No estimamos ni rellenamos la evolución.»
  - Solo estados no numéricos: «Cursos publicados sin nota numérica» listando curso y estado.
  - 1 punto numérico: «Único curso publicado · AAAA-AAAA» con valor/escala y explicación de que hacen falta dos cursos consecutivos en la misma escala para línea o variación.
  - 2 puntos consecutivos misma escala: línea + «Variación entre los dos últimos cursos consecutivos (misma escala): …».
  - 3+ consecutivos misma escala: «Tendencia en los últimos N cursos consecutivos (misma escala): …». Sin regresión ni predicción.
  - Huecos: «Faltan cursos intermedios entre X y Y. No se interpolan ni se conectan los tramos.»
  - Cambio de escala: «La escala cambia entre cursos: X sobre A → Y sobre B. No se comparan directamente ni se conectan en el gráfico.» El gráfico usa base 10 normalizada solo para dibujar y lo indica; la tabla conserva valores y escalas originales.
  - Cambio de cupo/vía: si la fuente no permite empalmar la misma vía, la serie se guarda con granularidad inferior (`centro-ciclo-turno`, `centro-ciclo` o `ciclo`) y la ficha avisa de que no es una serie de esa vía concreta. Si cambia la denominación de cupos sin equivalencia verificada, se separan series (no se empalman por parecido de etiqueta).
- **Móvil/escritorio**: tabla con columna condicional y anchos ya previstos (`w-[32%]`, `w-[23%]`, etc. cuando `hayHistorico`); sparkline de 60–68 px en tabla y 112 px en comparador; ficha con gráfico responsive `viewBox` y tabla desplazable si hiciera falta. Toast/avisos en tarjetas de una columna, sin cambios de navegación.
- **Accesibilidad**: SVG con `role="img"`, `<title>` y `aria-label` que incluye curso, nota y escala de cada punto; variación con icono + texto; avisos con `role="note"` en el de ejemplo; tabla semántica con `<caption class="sr-only">`, `th scope`; estados no numéricos con texto además del color; el gráfico nunca es la única fuente de información.
- **Textos**: se mantiene el tono de la casa (español, segunda persona, sin mayúsculas forzadas): «No estimamos ni rellenamos la evolución», «No se interpolan ni se conectan los tramos», «Las notas de corte son orientativas y cambian cada curso».

## 4. Propuesta técnica (implementada)

### 4.1 Modelo de datos

`data/historico/<slug>.json`:

```jsonc
{
  "schemaVersion": 1,
  "comunidadId": "ceuta",
  "isSampleData": true,
  "fechaRecopilacion": "2026-12-15",
  "fuenteGeneral": { "nombre": "…", "url": "https://…", "fechaActualizacion": "2026-12-15" },
  "series": [
    {
      "id": "…",
      "centroCodigo": "EDU-…",          // null si la serie es de ámbito ciclo
      "cicloCodigo": "EDU-…",
      "modalidad": "presencial",
      "turno": "manana",
      "viaAcceso": "Bachillerato",     // null si la fuente no desglosa por vía
      "adjudicacion": "Adjudicación publicada", // null si no desglosa
      "granularidad": "via",           // via | centro-ciclo-turno | centro-ciclo | ciclo
      "puntos": [
        {
          "curso": "2025-2026",
          "notaCorte": 18.81,          // null si el estado no es numérico
          "escalaMaxima": 22,
          "estado": "con_corte",
          "fuente": { "nombre": "…", "url": "https://…", "fechaActualizacion": "…" }
        }
      ]
    }
  ]
}
```

Decisiones:

- **No se cuelga del registro actual**: los registros son por curso (la clave única incluye `curso`), así que meter cursos pasados como registros duplicaría ofertas en la tabla, la paginación y el comparador. Tampoco se incrusta la serie en cada fila: se identifica por `centroCodigo + cicloCodigo + modalidad + turno + viaAcceso + adjudicacion` (con `null` como comodín de agregado) y `resolverHistorico` elige la de mayor granularidad.
- **Escala por punto** (`escalaMaxima`), no por serie ni por registro actual. `estado` distingue «sin solicitudes» de «sin datos» y de «vacantes»; `notaCorte: null` nunca se convierte en 0 ni en 5.
- **Fuente por punto** opcional y `fuenteGeneral` del dataset; imprescindible para trazabilidad por curso.
- **`isSampleData`** a nivel de dataset (y heredado del registro en históricos legacy); la UI lo marca en tabla, ficha y comparador.
- El histórico heredado `admision.historico` sigue siendo válido (se valida contra su escala) y `resolverHistorico` lo usa si no hay sidecar.

### 4.2 Módulos y archivos

| Archivo | Papel |
| --- | --- |
| `src/types/fp-base.ts` | `ESTADOS_PUNTO_HISTORICO`, `GRANULARIDADES_HISTORICAS` sin Zod (cliente). |
| `src/types/fp.ts` | Esquemas Zod de punto, serie y dataset histórico; validación por escala del punto. |
| `src/lib/historico.ts` | Clave de serie, análisis (`analizarHistorico`), tramos, variación/tendencia, cambios de escala, huecos, resolución por registro y textos. Sin Zod. |
| `src/lib/historico-payload.ts` | Compresión/descompresión columnar `v: 1` con diccionarios y reutilización de enumerados. |
| `src/lib/historico-client.ts` | Carga diferida con caché por sesión y deduplicación de peticiones; no cachea errores de red. |
| `src/data/repository.ts` | `leerHistoricoComunidad`, `getHistoricoComunidad`, `getComunidadesConHistorico`, `getPayloadHistoricoComunidad` (memorizados). |
| `src/app/historico/[slug]/route.ts` | Route Handler estático (`force-static`, `dynamicParams = false`, `generateStaticParams`), `cache-control` largo; solo genera las comunidades con histórico. |
| `src/app/comunidades/[slug]/page.tsx` | Pasa `tieneHistorico` calculado en servidor. |
| `src/components/fp/CommunityExplorer.tsx` | Carga el JSON tras hidratar si `tieneHistorico`; estado compartido tabla/ficha. |
| `src/components/fp/Sparkline.tsx`, `TrendChart.tsx` | Visualización por tramos, escala por punto, avisos, accesibilidad. |
| `src/components/fp/DetailSheet.tsx` | Sección de evolución + tabla + avisos. |
| `src/components/fp/ResultsTable.tsx` | Columna condicional y sparkline resuelta. |
| `src/components/fp/CompareView.tsx` | Carga por comunidades comparadas; tendencia e histórico con granularidad. |
| `src/lib/fp-utils.ts` | Reexporta `getTendencia` desde `historico.ts`. |
| `next.config.ts` | Incluye `./data/historico/**/*.json` en `outputFileTracingIncludes`. |
| `scripts/validate-historico.ts` + script `data:validate:historico` | Valida Zod y porcentaje de series que enlazan con ofertas actuales. |
| `data/historico/baleares.json` | Datos reales (`isSampleData: false`), 364 series / 364 puntos de 2024-25. |
| `data/historico/cantabria.json` | Datos reales (`isSampleData: false`), 221 series / 487 puntos de 2021-22, 2022-23 y 2024-25. |
| `data/historico/ceuta.json` | Datos de **ejemplo** (`isSampleData: true`), 2 series / 5 puntos anteriores; la UI añade el curso actual. |
| `scripts/historico/ingest_baleares.py` | Ingesta idempotente de Baleares (CSV oficial, caché `.cache/historico/`): descarga, alias centro/estudio, empalme y verificación 25-26. |
| `scripts/historico/ingest_cantabria.py` | Ingesta idempotente de Cantabria (PDF 2024-25 con PyMuPDF + XLSX 2021-22 y 2022-23, caché `.cache/historico/`): parseo por coordenadas, alias y reglas de turno. |
| `tests/historico.test.ts` | 22 pruebas: esquema, análisis, umbrales, huecos, escalas, resolución, curso actual, payload, compatibilidad v2 y datos reales de Baleares/Cantabria. |

### 4.3 Rendimiento y presupuesto JS

- **Payload principal v2 sin cambios** para registros; el JSON de histórico es un archivo estático aparte que solo se pide si la comunidad tiene histórico (`tieneHistorico`) y se sirve con `s-maxage=31536000`, `stale-while-revalidate=604800`.
- **Carga diferida**: en comunidad se solicita tras hidratar (no bloquea HTML); en comparador se pide al montar la vista; en comunidades sin histórico no hay petición ni columna.
- **Sin dependencias nuevas**: gráficos SVG propios; no se añade librería de charts ni Zod al cliente (los módulos de cliente importan solo tipos y enumerados de `fp-base`). El esquema Zod queda en servidor/scripts como el resto del proyecto.
- **Tamaño real medido**: payload compacto de Baleares 15,7 KB de JSON, Cantabria 14,8 KB y ejemplo de Ceuta 0,6 KB (sin comprimir; `JSON.stringify(payload).length`). Muy lejos del payload principal y de repetir objetos `{curso, notaCorte, …}` por fila. Para comunidades grandes futuras (Andalucía ~5.221 series) conviene medir el gzip; al ir en petición aparte no afecta al HTML inicial.
- **`localStorage`**: el comparador sigue guardando solo el registro actual (`cortefp-compare-v1`); el histórico no se persiste y se vuelve a pedir si hace falta, evitando cuotas y datos obsoletos.

### 4.4 URL y estado

- No se añade estado nuevo a la URL: la evolución se deriva del registro abierto (`?registro=…`, ya existente) y de la fila seleccionada en el desglose por vía de la ficha. El comparador mantiene su almacenamiento actual.
- Si en el futuro se añade un modo «comparar años» o un selector de escala normalizada, podría reflejarse en query (`?evolucion=base10`), pero no es necesario para el alcance actual.

## 5. Datos y fuentes necesarios

### 5.1 Fuentes oficiales verificadas (consulta 15/12/2026)

Se verificaron directamente o mediante resultados indexados de los dominios oficiales las siguientes páginas. Las que no se pudieron verificar hoy quedan marcadas como pendientes; no se asume que todas publiquen históricos.

| Comunidad | Datos repo | Evidencia oficial consultada (15/12/2026) | Histórico oficial | Dificultad |
| --- | --- | --- | --- | --- |
| **Illes Balears** | 393 (25-26) | [Cercador de notes de tall](https://www.caib.es/sites/fp/ca/cercador_notes_de_tall): tabla con «Nota 24-25» y «Nota 25-26» por isla, municipio, centro, familia, estudio, grado, nivel, régimen, turno y vía; CSV oficial servido por la propia página (`archivopub.do?ctrl=MCRST12786ZI559684&id=559684`, ventana 1252). | **Cargado**: 2024-25 (364 series / 364 puntos; 332 con corte y 32 sin solicitudes). 2025-26 se usa para verificar (363/364 coinciden) y lo aporta el registro actual. | **Baja** (hecha; vigilar que la herramienta rota cursos). |
| **Aragón** | 887 (25-26, incl. GB oficial) | [Admisión FP 2026-27](https://educa.aragon.es/-/admisionfp): Excel/PDF de «Notas de corte 2025-2026» descargados; la página 2025-26 conserva «Notas de corte 2024-2025» (Excel también descargado); siguen vivos PDFs de 2022-23 y 2023-24. Campos: provincia, localidad, centro, ciclo, modalidad, turno, prioridad, grupo (`Grupo 1`, `Grupo 2`, `Grupo 3/1`, `Grupo 4`…) y nota. | **No cargado en esta ronda**: los `Cupo A`/`Cupo B` de los registros actuales no equivalen de forma verificable a los `Grupo 1/2/…` oficiales (p. ej. CPIFP Los enlaces · DAM tarde: actual A=5 y B=7,53; oficial G1=7,53, G2=5,83, G4=6; IES Avempace · Animación Sociocultural: actual A=5 y B=8,9; oficial G1=8,9, G2=6,09). Se requiere curar/rehacer las vías actuales con la fuente oficial antes de empalmar. | **Media** (datos oficiales listos; crosswalk de vías pendiente). |
| **Navarra** | 650 (25-26) | [Notas de corte GS](https://ebp.educacion.navarra.es/es/web/dpto/formacion-profesional/inscripcion/gs-notas-corte) y GM: «Notas de Corte de los últimos procesos de admisión» con 2020-21 a 2022-23 enlazados; PDFs de 23-24, 24-25 y 25-26 en `educacion.navarra.es`. Gran detalle: centro, modelo (D/G), turno, red, localidad y subgrupos de acceso (GA1B/1BST 1º…). | **No cargado en esta ronda**: los subgrupos oficiales (GA1B/1BST 1º…9º, GA1A, GA2, GA3) no equivalen 1:1 a los `Cupo A/B/C` compilados; sin crosswalk verificado se prefiere no etiquetar mal. | **Media** (PDF bilingüe; crosswalk de subgrupos pendiente). |
| **Cantabria** | 267 (25-26) | [Notas de acceso](https://www.educantabria.es/fp/notas-de-acceso): PDF 2024/25, XLSX 2022/23 y 2021/22 descargados de la página oficial; PDF 2023/24 solo publica intervalos; curso actual en guía interactiva Genially. | **Cargado**: 2021-22 (198 puntos), 2022-23 (204) y 2024-25 (85) = 221 series / 487 puntos. 2023-24 no se ingiere (solo intervalos). | **Baja-media** (hecha; formatos cambian cada curso). |
| **Comunidad Valenciana** | 2.608 (25-26) | [CEICE Notes de tall](https://ceice.gva.es/es/web/formacion-profesional/notes-de-tall): PDFs del curso 26-27 por provincia y grado (Castellón/Valencia/Alicante × GM/GS), con centro, ciclo, turno, tipo de plaza, observaciones; PDF oficial 24-25 localizado en `ceice.gva.es` pero ya no enlazado en la página. | Parcial: PDFs por curso en el servidor documental, sin página de archivo. | **Baja-media** (PDFs estructurados; hay que capturar/descubrir URLs antes de que roten; «tipo de plaza» oficial ≠ «Cupo A/B/C» actual). |
| **Madrid** | 2.000 (25-26; 333 GB oficiales) | [Admisión FP](https://www.comunidad.madrid/educacion/admision-formacion-profesional): página actualizada 11/09/2026 con curso 2026-27 y PDFs de baremo; PDFs de 25-26 (`baremo_25-26_gs/gm/gb`) siguen accesibles por URL. Campos: familia, ciclo, municipio, tipo de centro, código de centro, centro, vías A/B/C/Grado C. | Parcial: PDFs por curso; sin archivo enlazado verificado. | **Media** (PDFs limpios y con código oficial; hay que localizar PDFs antiguos y mapear vías A/B/C). |
| **Cataluña** | 3.797 (25-26) | [Preinscripció FP](https://preinscripcio.gencat.cat/ca/inici) y guía de preinscripción: las notas de tall de FP se publicaron por primera vez para 2024-25 (marzo 2025, según 3Cat); la guía oficial advierte de que un 5 puede significar vacantes. | Inicial: oficial desde 2024-25; datos 2025-26 en repo. | **Media** (solo ~2 cursos; herramienta dinámica; cuidar semántica del 5 por vacantes y escala 17/10 por nivel). |
| **Murcia** | 1.388 (25-26) | PDFs oficiales en `carm.es` de notas de corte GM/GS 2025/2026 con matriz de vías (ESO/FPB/prueba/otros), indicadores de lista de espera y marcas «NO»/«—». | Pendiente verificar archivo de cursos anteriores. | **Media** (extracción de PDF; columnas por vía; estados «NO»/«—»). |
| **Castilla-La Mancha** | 2.552 (2.524 25-26 + 28 Esp 26-27) | [Admisión FP presencial](https://educacion.castillalamancha.es/admision-de-alumnado/fp-presencial): Excel GM/GS 2025/26 y PDF de aclaraciones; bloques A1/A2/B/C, preferente, CLM, «Todos Admitidos», «-». | Pendiente verificar archivo de cursos anteriores; la página vigente mantiene 25/26. | **Media** (Excel por bloques; mapear vías y preferencias; capturar anualmente). |
| **Castilla y León** | 2.311 (25-26) | Páginas provinciales de admisión con PDFs de adjudicación 2024-25 (centro, ciclo, turno, vía, puntos), con nombres de alumnado. | Hay listados por curso, pero son PDFs con datos personales. | **Alta** (agregar mínimo por centro/ciclo/turno/vía desde listados con nombres, sin conservarlos; layout variable; escalas 26/16). |
| **La Rioja** | 226 (25-26) | [Notas de corte GS 2025/26](https://www.larioja.org/educarioja-fp/es/grado-superior/notas-corte-grado-superior-curso-2025-2026) y GM/GB: listados de adjudicación por centro, ciclo, turno y vía; el README del repo indica que el PDF de GB incluye datos personales. | Páginas por curso; listados con datos personales que agregar. | **Alta** (volumen bajo pero privacidad y escalas 70/80/90; agregar mínimos y descartar identificadores). |
| **Ceuta y Melilla** | 51 y 36 (25-26) | Catálogo de trámites del Ministerio ([Ceuta](https://www.educacionfpydeportes.gob.es/ca/servicios-al-ciudadano/catalogo/general/23/2300114/ceuta/2300114-2024-fpgs.html), [Melilla](https://www.educacionfpydeportes.gob.es/servicios-al-ciudadano/catalogo/general/23/2300114/melilla/2300114-2024-fpgs.html)): convocatorias 2024-25 con listados definitivos de admitidos, espera y excluidos en PDF. | Listados oficiales por curso; no hay tabla de corte agregada. | **Alta** (PDFs con datos personales; calcular mínimo admitido por centro/ciclo/vía y no guardar nombres; escala 22). |
| **Andalucía** | 5.221 (25-26) | [Escolarización FP](https://www.juntadeandalucia.es/educacion/portales/web/escolarizacion/formacion-profesional) y Secretaría Virtual: «notas de corte del curso pasado» por cupo; consulta dinámica. | Pendiente verificar archivo histórico oficial; no localizado en esta revisión. | **Alta / incierta** (5.221 filas; fuente dinámica; sin archivo verificado). |
| **Canarias** | 787 (23-24) | [Admisión y matrícula FP](https://www.gobiernodecanarias.org/educacion/web/formacion_profesional/admision_matricula/) y visor de notas de corte: publica notas del último curso por estudio y centro; BOC indica «último curso escolar». Hay PDFs de 22-23 en blogs de centros. | Solo último curso en el visor; sin archivo oficial verificado. | **Media-alta** (captura anual; datos actuales del repo son de 23-24). |
| **Galicia** | 800 (23-24) | [Admisión FP 2026-27](https://www.edu.xunta.gal/fp/admision-fp-26-27): solo enlaza «as 50 notas de corte máis altas da primeira adxudicación» de GS del curso actual; no se localizó archivo histórico completo. | No verificado; la fuente oficial no ofrece serie completa. | **Alta / limitada** (como mucho top 50 actual; para serie completa habría que buscar listados de adjudicación, no verificados). |
| **Asturias, Extremadura, País Vasco** | Sin datos | `src/data/ccaa-metadata.ts`: consulta individual (Asturias), Rayuela restringido (Extremadura), Ikasgunea individual (País Vasco). | No procede: no hay listado público actual. | **No aplica**; mantener estados vacíos honestos, sin inventar. |

### 5.2 Históricos incorporados y descartes de esta ronda (15/12/2026)

**Cargados (reales, `isSampleData: false`):**

1. **Illes Balears** (`data/historico/baleares.json`, `scripts/historico/ingest_baleares.py`):
   - Fuente: CSV oficial del Cercador de notes de tall `https://www.caib.es/sites/fp/ca/archivopub.do?ctrl=MCRST12786ZI559684&id=559684` (página `https://www.caib.es/sites/fp/ca/cercador_notes_de_tall`), consultado 15/12/2026.
   - 364 series / 364 puntos de **2024-2025**, escala 10: 332 `con_corte` y 32 `sin_solicitudes` (celda vacía = sin aspirantes según la propia página oficial).
   - Empalme: centro + estudio (traducción catalán→castellano de los 90 títulos oficiales, con alias de centros) + turno (Matí/Horabaixa/Temporalització especial) + régimen (General→presencial, Intensiu→dual) + vía (Mitjana 3r i 4t ESO→ESO en GM; Mitjana BATXILLER→Bachillerato en GS). 364/393 registros actuales cubiertos.
   - Verificación 2025-26: 363/364 coinciden con el registro actual; discrepancia documentada: CC Sant Josep Obrer I · Sistemas Microinformáticos y Redes · tarde · ESO (oficial 7,52 vs registro 7,22; el 7,22 coincide con la fila oficial de régimen Intensiu).
2. **Cantabria** (`data/historico/cantabria.json`, `scripts/historico/ingest_cantabria.py`):
   - Fuentes: [Notas de acceso](https://www.educantabria.es/fp/notas-de-acceso), consultada 15/12/2026:
     - 2024-25 PDF: `https://educantabria.es/documents/d/educantabria/notas_de_acceso_24-25-pdf` (columnas ESO/GB/PA-CA/OTROS en GM y TÉCNICO/BACH/PA-CA/OTROS en GS; se toma ESO/BACH; turno según anotación oficial «(tarde)»).
     - 2022-23 XLSX: `https://educantabria.es/documents/39930/12161230/NOTAS+ACCESO_FP_2020_2023_COLUMNAS.xlsx/e3a34dc5-14bf-ff09-c92e-e88599555805?t=1673355269549` (CUPO 1; solo ofertas actuales con turno único).
     - 2021-22 XLSX: `https://educantabria.es/documents/39930/12161190/FP_CORTExACCESO.xlsx/fb58cfa5-8040-25cf-c38f-270456ed3968?t=1673355029698` (CUPO 1; leyenda oficial del libro: ESO en GM y Bachillerato en GS).
   - 221 series / 487 puntos, escala 10: 2021-22 (198), 2022-23 (204) y 2024-25 (85); 482 `con_corte` y 5 `sin_datos_publicados`. 221/267 registros actuales cubiertos.
   - **2023-24 no se ingiere**: los PDFs oficiales de ese curso solo publican intervalos de nota («entre 5,01 y 5,5»), no notas exactas por oferta.

**Descartados en esta ronda (sin rellenar series):**

- **Aragón**: archivos oficiales 2024-25 y 2025-26 descargados y válidos, pero el empalme de vías no es verificable con los `Cupo A/B` actuales (ver tabla 5.1). Queda pendiente rehacer las vías actuales desde la fuente oficial o acordar una equivalencia documentada.
- **Navarra**: PDFs oficiales de varios cursos localizados, pero los grupos/subgrupos oficiales no equivalen 1:1 a `Cupo A/B/C`; pendiente de crosswalk.
- **Comunidad Valenciana, Madrid, Murcia, Castilla-La Mancha**: no se ha completado la verificación de PDFs/Excel históricos con el empalme de vías actuales (en Madrid las URL probadas de baremos 25-26 devolvieron 404; en Valencia la página vigente ya solo enlaza 26-27). No se cargan datos no verificados.
- **Castilla y León, La Rioja, Ceuta y Melilla**: listados oficiales con datos personales; requieren agregación mínima por grupo sin conservar identificadores. Ceuta mantiene solo el **ejemplo** marcado `isSampleData: true`.
- **Andalucía, Canarias, Galicia, Cataluña**: sin archivo histórico completo verificado en esta ronda (Galicia solo publica top 50 de GS del curso actual; Canarias, último curso; Cataluña, desde 2024-25 con herramienta dinámica; Andalucía, consulta dinámica).
- **Asturias, Extremadura, País Vasco**: no publican listados públicos de corte.

**Pendiente de verificación / siguientes pasos:** crosswalk Aragón/Navarra; captura anual de Baleares 2025-26 como histórico cuando exista 2026-27 (la herramienta ya no mostrará 24-25 cuando rote); resolver la discrepancia de Baleares (actualizar el registro actual a 7,52 o justificar la fuente); ampliar Cantabria con 2023-24 si algún documento oficial publica notas exactas; resto de comunidades según sección 7.

## 6. Riesgos y mitigaciones

| Riesgo | Mitigación |
| --- | --- |
| **Precisión orientativa / fechas de corte** | Copy permanente «orientativas y cambian cada curso»; no se calcula predicción; se muestra el curso de cada punto y la fuente; no se comparan cursos de escalas distintas sin aviso. |
| **Datos inventados o interpolados** | Estados vacíos honestos; `notaCorte: null` con estado explícito; huecos rompen tramos; tests que verifican que no hay variación con un punto o con huecos; `isSampleData` obligatorio en ejemplos y visible en UI. |
| **Cambios de escala entre cursos** | `escalaMaxima` por punto; validación contra escala del punto; aviso de cambio; normalización base 10 solo visual y anunciada; la tabla muestra valores originales. |
| **Cupos/vías que cambian de nombre** | `viaAcceso` forma parte de la clave; `granularidad` explícita; si no hay equivalencia verificada no se empalma; se avisa cuando la serie es agregada. |
| **Códigos internos `EDU-` no estables** | Validación de enlace (`data:validate:historico`); tabla de equivalencias al ingerir; usar códigos oficiales de centro cuando la fuente los traiga. |
| **Privacidad (listados con nombres)** | Los scripts de ingesta deben agregar el mínimo por grupo y descartar nombres/DNI/NIF en el mismo proceso; nunca escribir PDFs con datos personales en el repo (caché ignorada `.cache/`); revisar antes de commit. |
| **Escalas autonómicas y baremos distintos** | Escala por punto y por registro; no se normaliza el dato almacenado; en gráficos multi-escala se avisa y la tabla conserva la escala original. |
| **Accesibilidad** | SVG con texto alternativo completo, tabla equivalente, avisos textuales además de color, foco y contraste del sistema de diseño; revisar con axe cuando haya datos reales. |
| **Rendimiento** | Histórico fuera del payload v2, carga diferida solo si `tieneHistorico`, caché de sesión, sin Zod en cliente; presupuesto: no aumentar el HTML inicial de comunidades sin histórico. |
| **Página oficial que rota de curso** | Las URL de PDFs antiguos pueden desaparecer (Valencia ya solo enlaza 26-27; Madrid 26-27). Capturar y archivar la fuente (URL + fecha) al ingerir; no depender de que el curso actual siga enlazado. |

## 7. Plan de implantación por fases y esfuerzo

| Fase | Alcance | Esfuerzo (jornadas de persona) | Estado |
| --- | --- | --- | --- |
| **0. Base técnica y UI** | Esquema Zod de series, análisis, payload `v:1`, ruta estática, carga diferida, Sparkline/TrendChart/DetailSheet/ResultsTable/CompareView, tests, ejemplo Ceuta marcado, validador. | 3–4 d | **Hecho** (commiteado en este worktree). |
| **1. Pilotaje con historia abierta** | Baleares (2024-25) y Cantabria (2021-22, 2022-23, 2024-25): scripts de ingesta, JSON, validación y tests. | 3–5 d | **Hecho** (Baleares 364 series/364 puntos; Cantabria 221 series/487 puntos). |
| **1b. Crosswalk de vías Aragón y Navarra** | Rehacer/mapear vías actuales desde la fuente oficial (Aragón: Grupo 1/2/3/4; Navarra: GA1B/GA1A/GA2/GA3) y empalmar sus Excel/PDF históricos ya localizados. | 3–5 d | Pendiente (datos oficiales localizados; bloqueado por empalme de vías). |
| **2. Ampliación a archivo estructurado** | Comunidad Valenciana, Madrid, Murcia, Castilla-La Mancha. Parseo de PDF/Excel, mapeo de vías, captura de URLs vivas. | 5–9 d (1–2 d por comunidad) | Pendiente. |
| **3. Fuentes con datos personales** | Castilla y León, La Rioja, Ceuta y Melilla: agregación mínima por grupo desde listados oficiales, sin conservar identificadores. | 4–8 d | Pendiente. |
| **4. Fuentes dinámicas o parciales** | Andalucía, Cataluña, Canarias, Galicia: evaluar si hay archivo o solo captura anual; cargar solo lo publicado (p. ej. top 50 de Galicia si se decide, marcado como parcial) o dejar vacío honesto. | 3–6 d según hallazgos | Pendiente. |
| **5. Mantenimiento** | Rutina anual: actualizar curso actual + capturar/ingerir histórico nuevo; validar; revisar discrepancia fuente oficial vs compilada. | 1–2 d/curso | Pendiente (proceso). |

La fase 1 ya está ejecutada: Baleares y Cantabria muestran series reales en la app; el resto de comunidades sin histórico mantiene el estado vacío honesto. La siguiente inversión con mejor retorno es el crosswalk de vías de Aragón y Navarra (ambas con archivos oficiales ya localizados), seguido de Comunidad Valenciana y Madrid si se confirma el empalme de vías con los datos actuales.

## 8. Criterios de aceptación y pruebas

Implementadas en `tests/historico.test.ts` y verificadas con `npm test` (**58 pruebas, 2 archivos, todas en verde**):

- [x] El histórico de ejemplo de Ceuta valida con Zod, se marca `isSampleData: true` y enlaza con 2 ofertas reales actuales.
- [x] Se rechazan cursos duplicados, notas fuera de la escala del punto, estados incoherentes con la nota e identidades de serie repetidas.
- [x] El histórico heredado del registro se valida contra la escala de cada punto (no contra la actual).
- [x] 1 punto: sin línea, sin variación ni tendencia.
- [x] 2 puntos consecutivos y misma escala: variación; 3 consecutivos: tendencia.
- [x] Huecos: sin conexión y sin variación entre cursos no consecutivos.
- [x] Cambio de escala: tramos separados, `cambiosEscala` y variación solo si los dos últimos comparten escala.
- [x] Puntos `null` con estado se conservan sin convertirse en 0 ni romper la serie con ceros.
- [x] `resolverHistorico` prioriza misma vía, admite granularidad inferior con comodines y no cruza centros.
- [x] Payload histórico `v: 1` comprime y reconstruye puntos, escalas, estados, fuentes y `null` sin pérdida.
- [x] El payload de registros `v: 2` sigue siendo compatible con históricos enriquecidos.
- [x] `resolverHistorico` añade el curso actual del registro a la serie de la misma vía sin duplicarlo y no lo mezcla en series agregadas.
- [x] Baleares se carga como real (`isSampleData: false`), 364 series de 2024-25, 364/364 enlazan y 2025-26 lo aporta el registro actual.
- [x] Cantabria se carga como real con 2021-22, 2022-23 y 2024-25, sin inventar 2023-24; los huecos rompen los tramos.
- [x] Históricos reales y ejemplo de Ceuta conviven sin mezclarse.
- [x] `npm run data:validate:historico` valida los 3 archivos y comprueba el enlace con ofertas actuales (Baleares 364/364, Cantabria 221/221, Ceuta 2/2 de ejemplo).
- [x] `npm run data:validate:all` valida los 16 JSON de comunidad sin cambios.

Verificación de calidad ejecutada en este worktree:

- `npm run typecheck`: correcto.
- `npm run lint`: correcto, sin avisos.
- `npm test`: 58/58.
- `npm run build -- --webpack`: correcto; 27 páginas estáticas y rutas SSG `/historico/baleares`, `/historico/cantabria` y `/historico/ceuta`.
- `npm run build` (Turbopack): falla en este entorno por el junction `node_modules` hacia el checkout principal (`Could not find the Next.js package… Files outside the workspace root are not compiled`), no por el código; con el mismo código y `--webpack` compila y prerrenderiza. En un checkout con `node_modules` propio o `npm ci` debe verificarse también `npm run build` con Turbopack.

Criterios de aceptación para siguientes comunidades:

- [ ] Cada nueva comunidad enlaza al menos una serie real o documenta por qué no se empalma.
- [ ] Ninguna serie real muestra un punto 2025-26 distinto de la nota actual sin explicación; si hay discrepancia, se corrige el registro o se documenta (como la de Baleares).
- [ ] Revisión visual en 320, 360, 390, 768, 1024, 1280, 1440 px sin desbordes y con axe 0 violaciones en ficha, tabla y comparador.
- [ ] El HTML inicial de una comunidad sin histórico no cambia de tamaño; el de una con histórico no pide el JSON si no se necesita.
- [ ] Todo histórico real tiene `fuente.url` + fecha por punto, y ningún archivo contiene nombres/DNI/NIF.

## 9. Decisiones abiertas y alternativas descartadas

### Decisiones abiertas

1. **Empalme de vías oficiales con cupos compilados**: ¿se acepta la granularidad oficial aunque no coincida con «Cupo A/B/C» (opción segura recomendada), o se invierte en una tabla de equivalencias por comunidad y año? Afecta a Navarra, Valencia, Aragón, Cataluña y Andalucía.
2. **Serie por registro vs. por oferta**: implementado por oferta+vía+adjudicación con `null` como comodín; falta decidir para cada fuente que publique solo por centro/ciclo/turno si se guarda como granularidad menor (recomendado) o si se agrega a nivel de comunidad (no recomendado para comparar un centro concreto).
3. **Fuente única para 2025-26**: los datos actuales vienen de una recopilación pública inicial; si la fuente oficial de 2025-26 no coincide, ¿se reemplaza el registro actual por la fuente oficial? Recomendación: sí, fuente oficial como verdad y documentar la diferencia. Caso abierto: Baleares CC Sant Josep Obrer I · SMX tarde · ESO (oficial 7,52 / actual 7,22; el actual coincide con la fila oficial Intensiu).
4. **Tratamiento de Galicia/Canarias/Andalucía** si no aparece archivo completo: publicar series parciales claramente etiquetadas (p. ej. top 50) o mantener solo estado vacío. Recomendación: no publicar series parciales como si fueran completas; si se hacen, etiquetarlas como «parcial» en la UI.
5. **Captura anual**: decidir si el mantenimiento se hace con revisión manual de URLs oficiales o con comprobación programada de cambios en las páginas de admisión.

### Alternativas descartadas

- **Meter los cursos pasados como registros en `data/ccaa/<slug>.json`**: duplicaría filas en la tabla, contaminaría totales y filtros (no hay filtro de curso) y rompería la lectura de «convocatoria actual». Descartado.
- **Meter el histórico en `payload v2` como `historico` por fila**: repite la serie por fila, mezcla escalas y fuentes sin estructura y engorda el HTML inicial; además obliga a versionar v2 para todos los clientes. Se mantiene v2 y se usa un JSON estático aparte.
- **Guardar el histórico dentro de `CompareItem` en `localStorage`**: crece el almacenamiento del comparador, se queda obsoleto al actualizar datos y duplica lo que ya está en el JSON estático. Descartado.
- **Convertir «sin solicitudes»/«todos admitidos» en 5 o 0**: inventa una nota que la fuente no publica. Se modela como estado con `notaCorte: null`; si una fuente publica 5 como mínimo en vacantes (caso de Cataluña), se conserva el valor publicado solo si la fuente lo da como tal y se documenta.
- **Normalizar todas las series a base 10 para almacenar**: pierde la escala original y contradice el principio del proyecto de mostrar el baremo autonómico; la normalización solo se usa para dibujar cuando las escalas cambian y se avisa.
- **Librería de gráficos (Recharts u similar)**: añade peso al bundle sin necesidad; los SVG propios actuales bastan y mantienen el presupuesto JS.
