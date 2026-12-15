# CorteFP

Explorador y comparador de **últimos cortes publicados de Formación Profesional en España** (notas de corte orientativas, con su curso de referencia y escala). Mapa interactivo de las 17 comunidades autónomas + Ceuta y Melilla, filtros combinables, comparación con «Mi nota», comparador de hasta 4 ciclos/centros y «Mi lista de preferencias» (hasta 20 opciones ordenables, con margen por escala, PDF imprimible y enlace para compartir).

> **Datos publicados, no inventados, y cobertura completa de ciclos.** La aplicación incluye 23.974 registros de últimos cortes publicados de 16 comunidades y **cada registro enlaza a la página o documento oficial de admisión o de cortes de su comunidad** (las 19 referencias oficiales están en `/fuentes`). Además, el catálogo oficial de **TodoFP** está integrado al completo: **224 de 224 ciclos** de las **27 familias** profesionales en Grado Básico, Grado Medio, Grado Superior y Cursos de Especialización. De ellos, 190 tienen cortes publicados en alguna comunidad y 34 (5 de Básico, 24 de Especialización y 5 de GM/GS) se muestran en `/ciclos` y en el buscador con su ficha oficial, sin inventar datos. Las tres comunidades sin datos publicados cargados (Asturias, Extremadura y País Vasco) explican por qué su administración no publica listados abiertos de corte y enlazan a su canal oficial de admisión.

### Lenguaje preciso

La interfaz evita expresiones que prometan plaza («Entras», «admitido», «nota de corte» sin matiz). El vocabulario se centraliza en `src/lib/copy.ts` y `src/lib/constants.ts`:

- **último corte publicado**: nota mínima con la que se adjudicó plaza en una vía y curso concretos, según la fuente; en cabeceras estrechas se abrevia «último corte».
- **curso de referencia**: curso al que corresponde cada registro (la mayoría son 2025-2026; Canarias y Galicia 2023-2024; Especialización de Castilla-La Mancha 2026-2027).
- **escala**: baremo de la convocatoria (10, 16, 17, 22, 26, 28, 70, 80, 90…). La normalización a base 10 es solo orientativa.
- **orientativo**: el corte cambia cada curso, depende de cupos/desempates y no garantiza plaza.
- **plazas vacantes**, **por prioridad** y **sin datos publicados**: estados no numéricos.
- «Mi nota» compara con el último corte publicado en la escala del registro: **Superas el último corte**, **Cerca del último corte (±0,5)** o **Por debajo del último corte**; el resultado es orientativo y no una previsión de admisión.

| Escritorio: mapa de comunidades | Comunidad | Móvil |
| --- | --- | --- |
| ![Mapa interactivo con panel de Madrid](docs/screenshots/home-mapa.png) | ![Ficha de Madrid con barra de filtros](docs/screenshots/comunidad-madrid.png) | ![Home móvil](docs/screenshots/home-movil.png) |

---

## 1. Stack

- **Next.js 16.5** (App Router, Turbopack) + **React 19.3** + **TypeScript 5.9** en modo `strict`.
- **Tailwind CSS v4** + **shadcn/ui** (Radix UI: Dialog, Sheet, Popover, Tooltip, ToggleGroup, Command/`cmdk`, Table, Badge, Select…).
- **[Glisse](https://glisse.kelvinzhang.ca) 1.0.2** (`glisse/styles.css`) para la capa Apple Liquid Glass: navbar (`Glass` + `Button`), controles del mapa (`SegmentedControl`), buscador del hero (`SearchField`), barra de filtros flotante (`Glass`, `Switch` y `Slider`), switch del catálogo, botón principal de la ficha y dock del comparador.
- **Motion** (`motion/react`) con física de muelle `stiffness: 320, damping: 30` y `MotionConfig reducedMotion="user"`.
- **d3-geo + topojson-client** para proyectar un TopoJSON simplificado propio (32 KB) con península, Baleares, Ceuta, Melilla y recuadro de Canarias.
- **Zod 4** para validar datos; **tsx** + `csv-parse` para la ingesta; **Vitest** para pruebas.
- Tipografía: **Instrument Sans** (titulares) + **Inter** (texto y cifras tabulares), autoalojadas con `next/font`.

---

## 2. Puesta en marcha

```bash
npm install
npm run dev            # http://localhost:3000

npm run typecheck      # TypeScript estricto
npm run lint           # ESLint (Next core-web-vitals + TypeScript)
npm test               # pruebas de esquema, filtros, escalas, «Mi nota» global, payload, búsqueda, lista de preferencias, datos reales, catálogo, fuentes oficiales, facetas, navegación, centros cerca de mí y accesibilidad del zoom
npm run build          # build de producción (prebuild regenera el caché del buscador)
npm run start          # servidor de producción

npm run data:validate:all   # valida los 16 JSON de data/ccaa con Zod
npm run data:officialize    # actualiza las referencias visibles a la web oficial de cada comunidad
npm run data:extra-oficial  # incorpora Grado Básico (Aragón, Madrid, La Rioja) y Especialización (Castilla-La Mancha)
npm run data:enrich-web     # añade webs oficiales y coordenadas de centros de Galicia y páginas de ciclo verificadas
npm run geo:build           # regenera las tablas offline de municipios/CP y la ubicación de los centros (data/geo y data/centros-geo.json)
npm run catalog:build       # regenera el catálogo oficial de TodoFP (224 ciclos)
```

> `npm install` puede mostrar un aviso de scripts de `esbuild` bloqueados por la política de `allowScripts` de npm 12. Vitest y tsx funcionan igualmente; si tu entorno los bloquea, ejecuta `npm install-scripts approve esbuild`.

### Variables de entorno

No hacen falta variables de entorno. Los datos se leen de `data/ccaa/*.json` en tiempo de ejecución. Si despliegas en un entorno serverless, `next.config.ts` ya incluye `outputFileTracingIncludes` para esos JSON.

---

## 3. Árbol del proyecto

```text
.
├── data/
│   ├── ccaa/                         # 16 datasets reales normalizados (uno por comunidad)
│   ├── calendario/                   # calendario de admisión verificado (un JSON por comunidad)
│   ├── catalogo-ciclos.json          # catálogo oficial TodoFP: 224 ciclos, 27 familias, 4 niveles
│   ├── fuentes/plantilla.csv         # CSV canónico de ejemplo
│   └── raw/                          # (ignorado) descargas oficiales sin procesar
├── public/
│   ├── icon.svg, favicon.ico, apple-touch-icon.png
├── scripts/
│   ├── scrape-educaweb.mjs           # extracción inicial → data/ccaa/*.json (con caché)
│   ├── officialize-data.ts           # referencias visibles → web oficial + origenCompilacion
│   ├── validate-data.ts              # validador/ingesta CSV y JSON con Zod
│   ├── build-catalog.mjs             # catálogo oficial de ciclos desde las 27 familias de TodoFP
│   ├── build-map.mjs                 # regenera TopoJSON + siluetas desde GeoJSON
│   └── mappings/ejemplo-ceuta.json   # mapeo de columnas para CSV
├── src/
│   ├── app/
│   │   ├── layout.tsx                # fuentes, metadata, Glisse, providers
│   │   ├── page.tsx                  # Home: hero + mapa + familias + ciclos
│   │   ├── globals.css               # Tailwind v4 + tokens + capas Liquid Glass
│   │   ├── api/busqueda/route.ts     # sugerencias y búsqueda global en servidor (Cmd/Ctrl + K)
│   │   ├── api/lista/route.ts        # resuelve las claves de una lista compartida contra datos vigentes
│   │   ├── comunidades/page.tsx      # índice de las 19 comunidades
│   │   ├── comunidades/[slug]/page.tsx
│   │   ├── ciclos/page.tsx           # catálogo oficial completo (224 ciclos)
│   │   ├── fuentes/page.tsx          # 19 portales oficiales, cobertura y metodología
│   │   ├── comparar/page.tsx
│   │   ├── mi-lista/page.tsx         # «Mi lista de preferencias» (orden, margen, PDF, compartir)
│   │   └── not-found.tsx
│   ├── components/
│   │   ├── layout/                   # FloatingNavbar, NavPanels, ThemeToggle, Footer, Brand, PrefetchLink
│   │   ├── ciclos/CatalogoCiclos.tsx # catálogo oficial filtrable por texto, grado y familia
│   │   ├── map/                      # SpainMap, CommunitySilhouette
│   │   ├── home/                     # HomeHero, HomeExplorer, FamilyGrid
│   │   ├── fp/                       # FilterBar, ResultsTable, DetailSheet, CompareDock,
│   │   │                             # CompareView, CommunityExplorer, CommunityHeader,
│   │   │                             # EmptyCommunity, Badges, Sparkline, TrendChart
│   │   ├── lista/                    # ListaView, ListaItemRow (arrastre + versión impresa),
│   │   │                             # NotaCampo, CompartirListaDialog, ImportarListaBanner
│   │   ├── search/                    # GlobalSearch (provider y carga diferida) y SearchDialog (UI)
│   │   ├── providers/                # Theme, Ambient, Compare, Lista, AppProviders
│   │   └── ui/                       # componentes shadcn/ui
│   ├── data/
│   │   ├── repository.ts             # capa de datos desacoplada (fs + Zod + resúmenes + catálogo)
│   │   ├── ccaa-metadata.ts          # 19 territorios: nombres, escalas, portales, siluetas
│   │   ├── familias.ts               # 27 familias con icono y color (26 + IA y Data)
│   │   ├── spain-ccaa.topo.json      # TopoJSON simplificado (generado)
│   │   └── ccaa-siluetas.json        # siluetas SVG (generadas)
│   ├── lib/
│   │   ├── fp-utils.ts               # filtros, orden, comparación con «Mi nota», escalas
│   │   ├── catalogo.ts               # emparejamiento de títulos oficiales con nombres de la fuente compilada
│   │   ├── payload.ts                # compresión columnar v2 servidor→cliente de registros (incluye webs)
│   │   ├── lista-preferencias.ts     # lógica pura de «Mi lista»: claves p-, orden, notas/margen, almacenamiento y URL
│   │   ├── registro-validacion.ts    # validación ligera compartida de registros en localStorage (sin Zod)
│   │   ├── geo.ts                    # proyecciones y niveles del mapa
│   │   ├── search.ts                 # búsqueda tolerante a acentos
│   │   └── format.ts, constants.ts, utils.ts
│   └── types/fp.ts                   # esquema Zod + tipos del dominio
├── tests/fp.test.ts
├── DESIGN.md                         # dirección visual y decisiones de diseño
└── components.json                   # configuración shadcn/ui
```

---

## 4. Modelo de datos (`src/types/fp.ts`)

Cada comunidad vive en `data/ccaa/<slug>.json`:

```jsonc
{
  "schemaVersion": 1,
  "comunidadId": "madrid",
  "isSampleData": false,
  "fechaImportacion": "2026-12-14",
  "fuenteGeneral": {
    "nombre": "Comunidad de Madrid · Admisión en Formación Profesional",
    "url": "https://www.comunidad.madrid/educacion/admision-formacion-profesional",
    "fechaActualizacion": "2026-12-14"
  },
  "origenCompilacion": {
    "nombre": "Educaweb · Notas de corte de Formación Profesional (recopilación pública inicial)",
    "url": "https://www.educaweb.com/notas-corte/",
    "fechaRecopilacion": "2026-12-14"
  },
  "registros": [
    {
      "comunidadId": "madrid",
      "provincia": "Madrid",
      "localidad": "Madrid",
      "centro": { "nombre": "IES Las Musas", "codigoCentro": "EDU-XXXXXXX", "titularidad": "publico" },
      "ciclo": {
        "nombre": "Higiene Bucodental",
        "codigoCiclo": "EDU-XXXXXXX",
        "grado": "superior",
        "familiaProfesional": "Sanidad",
        "modalidad": "presencial",
        "turno": "manana"
      },
      "admision": {
        "curso": "2025-2026",
        "adjudicacion": "Adjudicación publicada",
        "viaAcceso": "Bachillerato",
        "notaCorte": 21.44,
        "escalaMaxima": 28,
        "estado": "con_corte",
        "fuente": {
          "nombre": "Comunidad de Madrid · Admisión en Formación Profesional",
          "url": "https://www.comunidad.madrid/educacion/admision-formacion-profesional",
          "fechaActualizacion": "2026-12-14"
        }
      }
    }
  ]
}
```

Reglas que valida Zod (y que el repositorio vuelve a comprobar al cargar):

- `estado: "con_corte"` **exige** `notaCorte` numérico entre `0` y `escalaMaxima`.
- `sin_corte_vacantes`, `por_prioridad` y `sin_datos_publicados` **exigen** `notaCorte: null`.
- `escalaMaxima` es configurable por registro (1–100): la app soporta 10, 17, 22, 26, 28, 70, 80…
- `comunidadId` del registro debe coincidir con el del archivo.
- Las claves funcionales duplicadas (mismo centro, ciclo, modalidad, turno, curso, adjudicación y vía) se rechazan.
- `historico` es opcional; si existe, se valida contra la escala de cada punto y pinta sparklines y gráficos de evolución. Los históricos normalizados viven aparte en `data/historico/<slug>.json` (series por oferta y vía, con escala y estado por curso, solo cursos anteriores al actual) y se sirven como JSON estático en `/historico/<slug>`; `npm run data:validate:historico` los valida. **Históricos oficiales reales cargados (15/12/2026)**: Illes Balears (364 series de 2024-25) y Cantabria (221 series; 2021-22, 2022-23 y 2024-25), generados con `scripts/historico/ingest_baleares.py` y `scripts/historico/ingest_cantabria.py`. Ceuta conserva un histórico de **ejemplo** (`isSampleData: true`) marcado como tal en la interfaz. El resto de comunidades sin histórico oficial empalmable muestra el estado vacío honesto y oculta la columna en la tabla. Propuesta, fuentes y descartes en `docs/propuestas/06-evolucion-notas-corte.md`.
- `isSampleData` marca de forma inequívoca datos de ejemplo (la UI muestra badges y avisos). Los 16 archivos actuales tienen `isSampleData: false`.

### Escalas autonómicas soportadas

| Comunidad | Escala | Motivo |
| --- | --- | --- |
| Madrid | **28** en GM/GS / **16** en GB | GM/GS: nota media (10) + año de titulación (5/4/2, no suma por cada año) + 5 por estudiar/residir en Madrid + hasta 3 por vía vinculada + hasta 5 por idioma en ciclos bilingües (B2: 2, C1: 4, C2: 5). El máximo 28 solo se alcanza en bilingües con C2; sin bilingüe es 23. GB: 10 por cursar 3.º de ESO o 5 por 2.º + hasta 6 por edad, sin nota media |
| Cataluña | **17** en GS / **10** en GM | La nota de acceso se multiplica por 1,7 si la modalidad o familia es preferente |
| Castilla y León | **26** en GS / **16** en GM | GS: nota media + modalidad prioritaria (5) + materia (2) + GM de la misma opción (5) + familia numerosa (2) + territorio (2/1). GM: nota media + familia numerosa (2) + preferencia de GB (2, solo Técnico Básico) + territorio (2/1) |
| Castilla-La Mancha | **10** en GM/GS / **22** en Especialización | El baremo de la convocatoria llega a 22 en GM, GS y Especialización: nota media (10) + 12 si el título se obtuvo en Castilla-La Mancha o 2 si fuera. Los cortes cargados de GM/GS están a escala 10 (curso 2025-2026) y no son comparables directamente con ese baremo; la calculadora no los usa como nota |
| La Rioja | **70** en GS / **80** en GM / **90** en GB | GS: hasta 60 por año de finalización (tramos fijos 60/50/40/30) o vía + hasta 10 de nota media. GM: hasta 70 (70/60/50/40) o vía + hasta 10 de nota media. GB: bloque único de 80 a 10 según edad, curso de ESO (3.º o 2.º) y centro de origen (La Rioja u otra comunidad) + nota media |
| Ceuta y Melilla | **22** | Baremo del Ministerio: nota media (10) + año de titulación (5 si es 2024-2026, 3 si 2023 o antes) + ciudad/empadronamiento (5) + vinculación (2) |
| Resto | **10** | Nota media o de acceso sobre 10; la admisión se resuelve por cupos, prioridades y desempates (incluido el Grado Básico de Aragón) |

La tabla, el comparador y la ficha muestran siempre la escala original (`/28`, `/70`…) y un badge explicativo cuando difiere de 10. El slider «Mi nota» cambia automáticamente de escala al elegir Grado Medio o Grado Superior en las comunidades que mezclan baremos. La normalización a base 10 solo se usa para resumir rangos que mezclan escalas o para el «corte más bajo» del comparador.

---

## 5. Datos reales incluidos (15/12/2026)

| Comunidad | Registros | Ciclos | Centros | Curso | Escala |
| --- | ---: | ---: | ---: | --- | --- |
| Andalucía | 5.221 | 265 | 631 | 2025-2026 | 10 |
| Aragón | 887 | 133 | 125 | 2025-2026 | 10 |
| Illes Balears | 393 | 92 | 80 | 2025-2026 | 10 |
| Canarias | 787 | 113 | 126 | 2023-2024 | 10 |
| Cantabria | 267 | 108 | 55 | 2025-2026 | 10 |
| Castilla-La Mancha | 2.552 | 123 | 139 | 2025-2026 · 2026-2027 | 10 / 22 |
| Castilla y León | 2.311 | 117 | 185 | 2025-2026 | 16 / 26 |
| Cataluña | 3.797 | 171 | 383 | 2025-2026 | 10 / 17 |
| Ceuta | 51 | 42 | 6 | 2025-2026 | 22 |
| Comunidad Valenciana | 2.608 | 113 | 277 | 2025-2026 | 10 |
| Galicia | 800 | 111 | 186 | 2023-2024 | 10 |
| La Rioja | 226 | 83 | 35 | 2025-2026 | 70 / 80 / 90 |
| Madrid | 2.000 | 201 | 316 | 2025-2026 | 16 / 28 |
| Melilla | 36 | 33 | 7 | 2025-2026 | 22 |
| Región de Murcia | 1.388 | 140 | 114 | 2025-2026 | 10 |
| Navarra | 650 | 135 | 29 | 2025-2026 | 10 |
| **Total** | **23.974** | — | — | — | — |

### Fuentes oficiales por territorio

La referencia visible de cada registro (ficha, comparador, ficha de comunidad y `/fuentes`) es la página oficial de admisión o de notas de corte de su comunidad:

| Territorio | Referencia oficial | Estado |
| --- | --- | --- |
| Andalucía | [Escolarización FP](https://www.juntadeandalucia.es/educacion/portales/web/escolarizacion/formacion-profesional) | 5.221 registros |
| Aragón | [Proceso de admisión a FP](https://educa.aragon.es/-/admisionfp) | 887 registros (incluye Grado Básico oficial) |
| Asturias | [Admisión FP presencial, semipresencial y virtual](https://www.educastur.es/estudiantes/fp/admision-presencial) | Sin listado público: consulta individual (DNI + SMS) |
| Castilla-La Mancha | [Admisión FP presencial](https://educacion.castillalamancha.es/admision-de-alumnado/fp-presencial) | 2.552 registros (incluye Especialización 2026-2027) |
| Castilla y León | [Admisión FP](https://www.educa.jcyl.es/fp/es/admision-alumnado-87329/calendario-admision-matricula) | 2.311 registros |
| Cataluña | [Preinscripció FP](https://preinscripcio.gencat.cat/ca/inici) | 3.797 registros |
| Ceuta | [Admisión FP Ceuta](https://www.educacionfpydeportes.gob.es/contenidos/ba/ceuta-melilla/ceuta/formacionprofesional/admision-fp/admision-presencial.html) | 51 registros |
| Comunidad Valenciana | [CEICE Notes de tall](https://ceice.gva.es/es/web/formacion-profesional/notes-de-tall) | 2.608 registros |
| Extremadura | [Admisión Grado Medio y Superior](https://www.educarex.es/fp/admision-grado-medio-superior.html) | Sin listado público: listados en Rayuela |
| Galicia | [Admisión FP 2026-2027](https://www.edu.xunta.gal/fp/admision-fp-26-27) | 800 registros |
| Illes Balears | [Cercador de notes de tall](https://www.caib.es/sites/fp/ca/cercador_notes_de_tall/) | 393 registros |
| La Rioja | [FP Grado Superior](https://www.larioja.org/educarioja-fp/es/grado-superior) | 226 registros (incluye Grado Básico oficial) |
| Madrid | [Admisión en Formación Profesional](https://www.comunidad.madrid/educacion/admision-formacion-profesional) | 2.000 registros (incluye Grado Básico oficial) |
| Melilla | [Admisión FP Melilla](https://www.educacionfpydeportes.gob.es/contenidos/ba/ceuta-melilla/melilla/portada/formacion-profesional/admision-alumnos-fp.html) | 36 registros |
| Navarra | [Admisión Grado Superior](https://www.educacion.navarra.es/web/dpto/admisi%C3%B3n-gs) | 650 registros |
| País Vasco | [Proceso de adjudicación de plazas](https://www.euskadi.eus/informacion/proceso-de-adjudicacion-de-plazas-en-ciclos-formativos-de-fp/web01-a2hlanhz/es/) | Sin listado público: consulta individual en Ikasgunea |
| Región de Murcia | [Admisión a ciclos formativos de FP](https://www.carm.es/web/pagina?IDCONTENIDO=23242&IDTIPO=100&RASTRO=c816$m17010) | 1.388 registros |

- **Referencia visible y procedencia:** cada registro guarda en `admision.fuente` la página o el documento oficial de su comunidad (la misma que enlazan la ficha, el comparador y `/fuentes`). La recopilación inicial de 23.413 registros se hizo el 14/12/2026 a partir de las páginas públicas de Educaweb, que a su vez recopila datos de las administraciones educativas; esa procedencia queda registrada en `origenCompilacion` de cada dataset. Los 561 registros restantes proceden directamente de documentos oficiales (ver más abajo) y cada uno conserva el enlace exacto al Excel/PDF de origen en `admision.fuente`. Ninguna referencia visible en la interfaz enlaza a Educaweb.
- **Comunidades sin datos publicados cargados:** Asturias, Extremadura y País Vasco. Sus administraciones no publican un listado abierto de cortes por ciclo: Asturias publica baremo y adjudicación mediante consulta individual (DNI + código SMS); Extremadura publica los listados en Rayuela (acceso restringido); Euskadi consulta la adjudicación en Ikasgunea. La ficha explica el motivo y enlaza a la página oficial de admisión y al portal de FP, sin cifras inventadas.
- **Códigos `EDU-`:** la fuente compilada no publica códigos oficiales de centro ni de ciclo en esas fichas. Para no inventar códigos oficiales, el scraper genera claves internas estables con prefijo `EDU-` y la interfaz las oculta. Los centros de Madrid y Castilla-La Mancha incorporados desde documentos oficiales sí llevan su código oficial de centro. Los nombres de centros, ciclos, familias y localidades son los publicados; las localidades que aparecen como barrios o con erratas se resolvieron contra el municipio del INE o el centro educativo (ver `ALIAS_LOCALIDADES` en el scraper).
- **Vías codificadas:** en Andalucía, Aragón, Castilla y León, Castilla-La Mancha, Cataluña, Comunidad Valenciana, Murcia y Navarra la fuente compilada agrupa cupos con códigos (`A`, `1A`, `2B`…). Se conservan como `Cupo A`, `Cupo 1A`… en `viaAcceso`; en el resto se usa la etiqueta literal de la fuente (`Bachillerato`, `ESO`, `Técnico (GM)`…).
- **Grado Básico y Cursos de Especialización (561 registros oficiales):**
  - **Aragón, Grado Básico 2025-2026** (119 registros, 21 ciclos): Excel oficial «Notas de corte FPB 2025-2026» publicado en `educa.aragon.es`. Solo se incorporan las ofertas de 1.º con nota numérica; las filas «NV» (todas las solicitudes admitidas, sin nota) no se convierten en cifras.
  - **Madrid, Grado Básico 2025-2026** (333 registros, 19 ciclos): PDF oficial «Baremo de corte para acceso a ciclos formativos. Grado Básico». Baremo máximo 16.
  - **La Rioja, Grado Básico 2025-2026** (81 registros, 15 ciclos): listado definitivo oficial de alumnado admitido. La nota de cada grupo (centro, ciclo, turno y cupo) es la menor `Baremación` admitida (máximo 90). El PDF original incluye datos personales; el script solo agrega la puntuación mínima y no guarda ningún dato identificativo.
  - **Castilla-La Mancha, Cursos de Especialización 2026-2027** (28 registros, 14 ciclos): cinco PDF de adjudicación definitiva (uno por provincia). La nota es el menor `Total` admitido por centro y curso (escala 22). Se conserva el curso 2026-2027 en cada registro y la Comunidad muestra ambos cursos (2025-2026 · 2026-2027) sin ocultar ninguno.
  - El esquema, los filtros, las badges, el payload y el comparador ya soportan los cuatro grados y escalas por registro; `npm run data:extra-oficial` regenera e incorpora estos datos de forma idempotente (requiere `pdftotext` de Poppler para los PDF).

### Cobertura del catálogo oficial (TodoFP)

El catálogo se genera con `scripts/build-catalog.mjs` leyendo las 27 familias de TodoFP y se valida con Zod (`CatalogoCiclosSchema`). Después se cruza con los 23.974 registros reales para saber qué ciclos tienen notas y en qué comunidades.

| Nivel | Ciclos oficiales | Con notas cargadas | Sin notas publicadas |
| --- | ---: | ---: | ---: |
| Grado Básico | 28 | 23 | 5 |
| Grado Medio | 64 | 62 | 2 |
| Grado Superior | 94 | 91 | 3 |
| Cursos de Especialización | 38 | 14 | 24 |
| **Total** | **224** | **190** | **34** |

- **224 de 224 ciclos oficiales** están en `/ciclos` y en el buscador global (los 34 sin notas se añaden al índice como «Sin notas publicadas» y enlazan a su ficha oficial de TodoFP y a «Dónde estudiarlo»).
- Los 190 ciclos con notas enlazan directamente a la comunidad con más registros y al filtro exacto de esa oferta.
- Las dos únicas titulaciones de la nueva familia **Inteligencia Artificial y Data** («Aprendizaje automático: gestión de datos y entrenamiento» y «Aprendizaje automático: instalación, despliegue y explotación de sistemas») aparecen en `/ciclos` y en el buscador con el estado «Sin notas publicadas»; la familia se muestra en la home como «Sin notas · 2 oficiales».
- Los 5 ciclos de GM/GS sin notas cargadas son títulos de nueva implantación: Procesado y Transformación de la Madera (GM), Servicios Funerarios (GM), Diseño y construcción artesanal de instrumentos musicales de cuerda (GS), Mantenimiento Aeromecánico de Aviones con Motor de Pistón (GS) y Mantenimiento Aeromecánico de Helicópteros con Motor de Pistón (GS).
- Los 5 ciclos de Grado Básico sin notas públicas localizadas son: Alojamiento y Lavandería, Actividades Marítimo-Pesqueras, Mantenimiento de Embarcaciones Deportivas y de Recreo, Actividades Domésticas y Limpieza de Edificios y Vidriería y Alfarería. (Aragón sí publica «Actividades Domésticas…», pero solo con centros que admitieron a todas las solicitudes sin nota numérica; no se inventa un corte.)
- Los 24 Cursos de Especialización sin notas localizadas no tienen adjudicación pública con puntuaciones en las fuentes consultadas; en Castilla-La Mancha, además, el único grupo de «Fabricación Inteligente» no tuvo alumnado admitido en la adjudicación definitiva.

---

### Centros cerca de mí (`/cerca`)

- **Qué hace:** permite introducir una localidad o un código postal, elegir un radio de **10, 25, 50 o 100 km** y ver los centros con notas de corte dentro de ese radio, ordenados por distancia en línea recta (haversine). Busca en **todas las comunidades a la vez**, así que resuelve cruces de frontera (p. ej. Guadalajara → Madrid). Filtros de nivel, familia y texto; enlace «Ver ficha» a `/comunidades/<slug>?registro=<id>`, enlaces a OpenStreetMap y a cómo llegar, y un mapa SVG esquemático opcional (d3-geo + TopoJSON propios, se carga al pulsar «Ver mapa»).
- **Ubicación de los centros (`data/centros-geo.json`):** cada centro tiene una precisión explícita: `centro` (coordenadas publicadas por la comunidad; 184 centros de Galicia), `municipio` (centroide del municipio INE de la localidad; 2.398) o `entidad` (núcleo de población de GeoNames para pedanías/barrios; 97). **15 centros no tienen ubicación** y no entran en el filtro por distancia; la interfaz lo indica. Las ubicaciones aproximadas nunca se presentan como dirección exacta del centro. `npm run geo:build` regenera `data/geo/municipios.json` (8.080 de los 8.131 municipios INE con coordenadas; 51 sin coordenada), `data/geo/cps.json` (10.797 CP → municipio), `data/geo/entidades.json` (70 entidades usadas por los centros), `data/centros-geo.json`; `scripts/build-nearby-cache.ts` (en `prebuild`) genera `data/cerca-indice.json` con los centros y las ofertas agrupadas (13.962).
- **Geocodificación offline:** `data/geo/municipios.json` se construye con la relación de municipios del INE (`@doncicuto/es-municipalities`), coordenadas de GeoNames (CC BY 4.0) y, para municipios sin coincidencia, el geolocalizador del SCNE (consultado una sola vez y cacheado en `.cache/geo/`). Los CP proceden del Callejero del Censo Electoral del INE (pares CP↔municipio). En tiempo de ejecución no se llama a Nominatim ni a ningún servicio externo: `/api/localidades` busca en la tabla cargada en servidor.
- **API:** `GET /api/localidades?q=…` (autocompletado), `?id=m-28079` / `cp-28001` / `e-…`, o `?lat=&lon=` (municipio más cercano, redondeo a 2 decimales y sin caché). `GET /api/cerca?loc=<id>&radio=10|25|50|100&grado=&familia=&q=&pagina=` devuelve una página de 15 centros con sus ofertas (nota mín–máx, escala original, vías agrupadas) y la cobertura; `lat`/`lon` es opcional y se resuelve al municipio más cercano. Respuestas cacheables en CDN cuando el origen es un id público; `private, no-store` cuando hay coordenadas.
- **Privacidad:** no se pide ubicación por defecto. El botón «Usar mi ubicación» es opcional, redondea a 3 decimales en el navegador y solo envía la posición para resolver el municipio; ni la URL ni `localStorage` guardan coordenadas GPS (solo el municipio o CP elegido, con opción «Olvidar»). La distancia es en línea recta: no tiene en cuenta carreteras, mar ni fronteras; en Canarias, Baleares, Ceuta y Melilla puede incluir puntos separados por mar.

## 6. Cómo añadir o actualizar datos reales sin tocar la UI

### Opción A — JSON ya normalizado

1. Crea `data/ccaa/<slug>.json` con el esquema de arriba (`<slug>` debe ser uno de los 19 ids de `COMUNIDAD_IDS`).
2. Valídalo:

   ```bash
   npm run data:validate -- --file data/ccaa/mi-comunidad.json
   npm run data:validate:all
   ```

3. En desarrollo, reinicia `npm run dev` (o espera a que recompile). En producción las páginas son estáticas/SSG: ejecuta `npm run build && npm run start` para regenerar las páginas estáticas (61 en el build actual) y el caché del buscador (`prebuild` crea `data/busqueda-indice.json` y `data/busqueda-sugerencias.json`, ignorados por git; si faltan o están obsoletos, `/api/busqueda` los recalcula).

### Opción B — CSV oficial descargado (Xunta, Junta, Gencat, Madrid, TodoFP…)

1. Copia el CSV a `data/raw/<nombre>.csv` (ignorado por git).
2. Si las cabeceras no son alias reconocidos (provincia, localidad, centro, ciclo, grado, familia, modalidad, turno, vía de acceso, nota de corte, escala, estado, fuente…), crea un mapeo como `scripts/mappings/ejemplo-ceuta.json`:

   ```json
   {
     "columns": { "ciclo.nombre": "Titulació", "admision.notaCorte": "Nota tall" },
     "constants": { "admision.curso": "2025-2026" }
   }
   ```

3. Valida e importa:

   ```bash
   npm run data:validate -- \
     --file data/raw/mi-comunidad.csv \
     --ccaa galicia \
     --map scripts/mappings/mi-comunidad.json \
     --fuente-fecha 2025-09-12 \
     --out data/ccaa/galicia.json
   ```

4. El script normaliza acentos, coma decimal, `--`/vacío → `null`, estados, grados, familias, histórico compacto (`2023-2024:8,1|2024-2025:8,3`), booleano `--sample` para datos de ejemplo y rechaza cualquier fila inválida sin escribir nada. Después ejecuta `npm run data:validate:all`.

### Opción C — Regenerar la recopilación y aplicar las fuentes oficiales

```bash
npm run data:scrape             # extrae con caché en .cache/educaweb y ejecuta data:officialize
npm run data:validate:all
```

El scraper se apoya en el HTML público de Educaweb, espacia las peticiones (concurrencia 3 y pausa), cachea cada página y separa el parseo de tarjetas de la escritura final. Al terminar, `npm run data:officialize` sustituye la referencia visible de cada registro por la página oficial de su comunidad (definida en `src/data/ccaa-metadata.ts`) y conserva la procedencia de la recopilación en `origenCompilacion`. Respeta los términos de uso de la fuente y vuelve a comprobar la estructura HTML si cambia. Para un despliegue serio, contrasta siempre con el portal oficial de cada comunidad.

### Opción D — Actualizar solo las referencias oficiales

```bash
npm run data:officialize        # reescribe fuenteGeneral y admision.fuente con la web oficial
npm run data:validate:all
```

### Otras herramientas

- `npm run data:officialize` sincroniza las referencias visibles de los 16 JSON con `portalAdmision` de `src/data/ccaa-metadata.ts` sin tocar las notas y conserva los enlaces a documentos oficiales concretos incorporados con `data:extra-oficial`.
- `npm run data:extra-oficial` descarga (con caché en `.cache/oficial/`) y lee los documentos oficiales de Grado Básico de Aragón (Excel), Madrid y La Rioja (PDF) y de Cursos de Especialización de Castilla-La Mancha (PDF), agrega las notas y las fusiona de forma idempotente en los JSON de `data/ccaa/`. Necesita `pdftotext` (Poppler) instalado para extraer el texto de los PDF; los datos personales de los listados de La Rioja y Castilla-La Mancha no se guardan.
- `npm run data:enrich-web` recorre el buscador oficial de centros de FP de Galicia (`edu.xunta.gal/fp/centros`, con caché en `.cache/oficial/`), enlaza cada centro con su web y coordenadas oficiales y guarda en `ciclo.webCiclo` solo páginas concretas verificadas (por ejemplo, la de Anatomía Patológica y Citodiagnóstico en el IES Lamas de Abade). Si un centro o ciclo no tiene URL oficial verificada, la ficha no muestra enlace ni genera búsquedas en Google.
- `npm run calendar:validate` valida `data/calendario/*.json` con Zod (fases, fuentes oficiales https, fechas de verificación no futuras y cursos pendientes sin fechas). El calendario se sirve en `/calendario` y `/calendario/<comunidad>`.
- `npm run catalog:build` regenera `data/catalogo-ciclos.json` desde las 27 familias de TodoFP (224 ciclos; sin notas de corte).
- `npm run map:build` regenera `src/data/spain-ccaa.topo.json` y `src/data/ccaa-siluetas.json` desde el GeoJSON de comunidades (incluye Ceuta y Melilla).
- `npm run data:validate -- --help` muestra todas las opciones.
- El validador acepta JSON con sobre (`{ comunidadId, registros }`) o un array de registros + `--ccaa`.

---

## 7. Arquitectura y rendimiento

- **Capa de datos desacoplada:** `src/data/repository.ts` lee, valida con Zod, detecta duplicados y calcula resúmenes por comunidad, grado y familia; la UI nunca lee archivos directamente.
- **Páginas estáticas y navegación instantánea:**
  - `/`, `/comunidades`, las 19 fichas `/comunidades/[slug]` (`generateStaticParams`), `/ciclos`, `/fuentes`, `/comparar`, `/mi-lista`, `/cerca`, `/donde-me-da-la-nota`, `/recientes`, `/calculadora`, las 7 fichas `/calculadora/[comunidad]`, `/calendario`, las 19 fichas `/calendario/[slug]` y los históricos `/historico/[slug]` se prerrenderizan en el build (páginas estáticas/SSG con `Cache-Control: s-maxage=31536000`). Los endpoints dinámicos son `/api/busqueda`, `/api/lista` (resuelve las claves de una lista compartida contra los datos vigentes con un índice memorizado por proceso), `/api/comparativa` (resuelve comparativas compartidas), `/api/cerca` y `/api/localidades`. El servidor responde en ~5-20 ms en caliente y puede servirse desde CDN; ya no se ejecuta Zod ni se serializan payloads en cada visita.
  - La URL sigue siendo el estado: los parámetros de filtros, orden, página y `registro` se leen en cliente tras hidratar (`CommunityExplorer`, `CatalogoCiclos`, `HomeExplorer`) y `UrlParamsObserver` sincroniza cambios de query del router dentro de la misma ruta (p. ej. desde el buscador). `loading.tsx` muestra esqueletos inmediatos en `/comunidades` y en la ficha de comunidad si la red tarda.
  - La barra superior de escritorio queda con **Mapa** (sustituye a Inicio: el logo ya vuelve al inicio), **Comunidades** y **Ciclos** (desplegables bajo demanda con las 19 siluetas y las 27 familias; su contenido solo se monta al abrirse), **Comparar** (contador canónico del comparador), **Mi lista** (botón azul que enlaza a `/mi-lista`) y los botones de búsqueda y tema. Por debajo de 1024 px todo se pliega en el desplegable **«Explorar»** (accesos, comunidades, familias plegables, fuentes y selector de tema). La navbar, las migas y la lista de comunidades usan `PrefetchLink`: no precargan rutas al entrar en la página y lanzan el prefetch al pasar el puntero, enfocar o tocar, evitando descargar los chunks pesados de Inicio (mapa) o Comparar desde otras secciones. El footer, el catálogo, fuentes y los enlaces repetidos llevan `prefetch={false}`. Medido en local con Chromium: el cambio de título de página al navegar entre Inicio, Comunidades y una comunidad ocurre en ~15–145 ms (antes 200–1.500 ms).
- **Buscador bajo demanda y precocinado:**
  - El índice global (~5.880 destinos, ~1,8 MB, incluidos los 34 ciclos oficiales sin notas) **nunca sale del servidor**: `scripts/build-search-cache.ts` lo precalcula en `prebuild` junto con las sugerencias (`data/busqueda-*.json`, ignorados por git) y `/api/busqueda` los lee con comprobación de frescura por `mtime`. Si faltan, recalcula desde el repositorio. La primera llamada en frío baja de ~850 ms a ~70 ms (sugerencias) y ~45 ms (primera consulta); las siguientes rondan 4–8 ms.
  - **Caché en CDN y cliente:** `/api/busqueda` responde con `Cache-Control`, `CDN-Cache-Control` y `Vercel-CDN-Cache-Control` (`s-maxage=86400` y `stale-while-revalidate=604800` para sugerencias; `s-maxage=3600` y `stale-while-revalidate=86400` para consultas). En servidor memoriza además las últimas 200 consultas y en cliente `GlobalSearch` guarda hasta 60 resultados por consulta normalizada, así que volver a una búsqueda reciente no repite petición.
  - Sin `q` devuelve unas sugerencias curadas de ~4,6 KB; con `q` filtra en servidor con el índice normalizado memorizado en un `WeakMap` y devuelve como máximo 40 resultados agrupados y el total. El diálogo (`SearchDialog`) se carga con `next/dynamic()` como chunk aparte y cancela peticiones obsoletas con `AbortController`.
- **Carga ligera en móvil:**
  - Los registros de una comunidad se envían comprimidos en formato columnar v2 con diccionarios (`src/lib/payload.ts`): Andalucía pasa de ~4,5 MB a menos de 350 KB de HTML (~62 KB gzip); la home y los paneles usan además payloads reducidos y memorizados.
  - En las fichas, los enlaces a OpenStreetMap usan una consulta limpia (centro, localidad y «España», sin duplicar provincia) y se acompañan de «Cómo llegar» y «Ver en Google Maps». Si el registro oficial trae `web` del centro o `webCiclo`, se enlazan directamente; si no consta una URL verificada, no se muestra enlace ni se manda a una búsqueda de Google. Galicia incluye ya la web y coordenadas oficiales de sus centros (762 registros) y la página verificada del ciclo de Anatomía Patológica y Citodiagnóstico del IES Lamas de Abade.
  - La tabla pagina de 10 en 10; el filtrado usa `useDeferredValue` y muestra esqueletos mientras trabaja. `DetailSheet` (ficha lateral con `TrendChart`, `Sheet` y enlaces OSM) se carga con `next/dynamic()` y ahora se precarga solo al primer gesto sobre los resultados (puntero, toque o foco), no en idle, para no descargar su chunk si no se abre la ficha.
  - **Presupuesto de JavaScript afinado:** las constantes base viven en `src/types/fp-base.ts` sin Zod, de modo que los esquemas de validación (~120 KB) quedan solo en servidor/scripts; `CompareProvider` valida `localStorage` con una comprobación ligera; Motion se carga solo en las rutas que animan (Inicio, mapa, comparador y dock) con `MotionConfig` local; la navbar (cápsula deslizante en CSS y paneles condicionales, sin Motion ni nuevas dependencias), migas y enlaces repetidos no precargan rutas pesadas; `FAMILIAS_BASE` separa los datos de familias de sus 28 iconos para que el panel «Ciclos» no los arrastre al chunk raíz; y el dock del comparador se importa cuando hay elementos. En local, la entrada en Galicia baja de 24 a 14 scripts iniciales y de ~2,05 MB a ~1,39 MB decodificados. Con la nueva barra, `/ciclos` suma ~6,5 KB gzip de JS inicial (16 scripts frente a 15; 329,6 KB frente a 323,1 KB gzip) y sigue sin incluir Motion entre sus scripts iniciales.
  - **Cristal Apple con coste controlado:** Glisse se usa en la capa flotante y controles principales (navbar, controles del mapa, buscador del hero, barra de filtros fija con `Switch`/`Slider` de «Mi nota», switch del catálogo, botón principal de la ficha y dock del comparador). El fondo ambiental no lleva `data-glisse-backdrop` y las filas y tarjetas repetidas usan superficies sólidas adaptativas para mantener la navegación en ~30–135 ms.
- **URL como estado:** comunidad, búsqueda, grado, familia, provincia, localidad, vía, modalidad, turno, nota, orden, página y registro abierto se reflejan en la query string y son compartibles/recargables.
- **Sensación nativa en móvil con zoom accesible:** viewport `width=device-width, initial-scale=1, viewport-fit=cover` sin `maximum-scale` ni `user-scalable` (WCAG 1.4.4), `touch-action: manipulation` en controles (compatible con pinch-zoom; solo elimina el doble toque), `overscroll-behavior-y: none`, campos a 16 px en todos los anchos para evitar el zoom automático de iOS (incluido horizontal e iPad), `safe-area-inset` en navbar, barra de filtros fija y hojas. Con viewport corto (`max-height: 480px`, zoom de escritorio o móvil apaisado) la navbar pasa al flujo, la barra sticky se suelta, las hojas y el buscador ocupan toda la altura con scroll único y el dock deja de tapar; al ampliar con pellizco en móvil (`visualViewport.scale`, `usePageZoom`) se retiran navbar y dock y se suelta la barra sticky. Blobs ambientales sin animación y tooltip del mapa desactivado en táctil; controles del mapa en una sola fila; selectores temáticos (Radix) en lugar de `<select>` nativo.
- **Filtros inteligentes:** las opciones que dejarían 0 resultados con el resto de filtros activos se eliminan de los desplegables, toggles y combobox (`getDisponibilidadFiltros`), en lugar de mostrarse apagadas; los campos que se quedan sin alternativas se ocultan (por ejemplo, Localidad hasta que hay provincia y hay localidades compatibles).
- **Comparador:** hasta 4 elementos, persistido en `localStorage` (`cortefp-compare-v1`), con ventana de «Deshacer» de 5 s al quitar o vaciar. En `/comparar` incluye «Guardar en mi lista» para pasar sus opciones a «Mi lista de preferencias».
- **Mi lista de preferencias (`/mi-lista`):** hasta 20 elementos ordenados por preferencia, persistidos en `localStorage` (`cortefp-lista-v1`) con envoltorio versionado `{ v, items, notas, actualizadoEl }`, sin registro. Cada elemento es una instantánea de oferta + vía con una clave estable `p-…` (64 bits en dos FNV-1a sobre la clave funcional sin curso ni adjudicación). Ordenación con botones «Subir»/«Bajar» (teclado, lector de pantalla y un solo puntero) y arrastre por asa con Pointer Events y auto-scroll. Margen frente al último corte solo en la escala propia del registro: nota común sobre 10 y una nota por `comunidadId:escala` para baremos compuestos (no se convierten notas entre escalas). Exportación a PDF con `@media print` + `window.print()` (0 KB de librería). Compartir con `/mi-lista?l=1.<clave>,…` (341 caracteres con 20 claves, sin notas), resuelto por `GET /api/lista?c=…`; los elementos no disponibles se marcan y el resto se importa con vista previa (añadir o sustituir con confirmación y «Deshacer»). La página es `noindex`, el dock del comparador se oculta en `/mi-lista` y el almacenamiento se sincroniza entre pestañas.
- **Mi nota global y comparación:** perfil local `cortefp-nota-v1` con valor, escala, grado, vía y comunidad de origen (`MiNotaDialog`); solo se reutiliza automáticamente con el mismo grado, escala y regla de baremo (`src/data/escalas.ts`), sin conversiones lineales entre baremos. La calculadora sincroniza su resultado con ese perfil canónico cuando la comunidad y el grado tienen una regla equivalente. El buscador reconoce siglas de FP (DAM, DAW, ASIR, TCAE, SMR, GS/GM/GB…) mediante alias curados en `src/data/alias-ciclos.ts`.
- **¿Dónde me da la nota? (`/donde-me-da-la-nota`):** formulario con nota media, procedencia académica, grado, familia y comunidades; cálculo en cliente sobre índice columnar precalculado, agrupado por verde/azul/naranja/rojo y con rango honesto en baremos aditivos o multiplicativos. Perfil propio en `cortefp-perfil-nota-v1`.
- **Calculadora de baremo (`/calculadora`):** motor declarativo validado con Zod (`data/baremo/2026-2027/`, 7 comunidades verificadas) con desglose paso a paso, avisos de orientación y enlace para aplicar el resultado en el explorador. `npm run data:validate:baremo` valida las reglas.
- **Calendario de admisión (`/calendario`):** fases verificadas de Madrid, Castilla-La Mancha y Castilla y León (39 fases, curso 2026-2027; el resto de comunidades muestra estado vacío honesto con enlace oficial), cuenta atrás `Europe/Madrid` segura frente a hidratación y exportación `.ics`/Google Calendar.
- **Histórico de cortes:** series oficiales reales de Illes Balears (2024-25) y Cantabria (2021-22, 2022-23 y 2024-25) en `data/historico/`, con payload compacto en `/historico/<slug>`, carga diferida en tabla/ficha/comparador y análisis que no conecta escalas distintas ni interpola huecos. Ceuta mantiene una serie de ejemplo marcada.
- **Centros cerca de mí (`/cerca`):** geocodificación offline de municipios y códigos postales (INE), radios de 10/25/50/100 km, geolocalización opcional y cobertura con precisión explícita (coordenadas exactas, centroide de municipio o entidad).
- **Compartir comparativa e historial:** `/comparar?c=1.…` con resolución en `/api/comparativa` (actualiza al curso más reciente o marca no disponible); historial local `cortefp-recent-v1` con franja en Inicio, grupos en el buscador y página `/recientes`.
- **Tema:** claro / oscuro / sistema, sin destello inicial (script inline + `data-theme` y `color-scheme`), con `ThemeToggle` en la navbar.

---

## 8. Calidad, accesibilidad y motion

- **Auditoría axe-core** (WCAG 2 A/AA + buenas prácticas) sobre home escritorio y móvil, comunidad, hoja de filtros móvil, ficha de detalle, diálogo de búsqueda, catálogo de ciclos, fuentes oficiales y comparador. La regla `meta-viewport` se mantiene **activa** (ya no se desactiva): el viewport permite zoom hasta 200 % o más (WCAG 1.4.4) y no declara `maximum-scale` ni `user-scalable=no`. Repetir la auditoría con axe DevTools/Lighthouse sin exclusiones al tocar layout o viewport; la comprobación automatizada del proyecto (`tests/a11y-zoom.test.ts`) cubre la política de viewport, los 16 px en campos y la ausencia de `touch-action: none`.
- **Navegación por teclado:** enlace «Saltar al contenido», navbar con `aria-current`, mapa con `role="button"`, `tabIndex`, `Enter`/`Espacio` y `aria-label` descriptivo por comunidad (incluidos Ceuta y Melilla); `Esc` cierra diálogos y hojas; foco visible en todos los controles; `Cmd/Ctrl + K` abre el buscador; flechas + `Enter` recorren y abren resultados.
- **Formularios:** inputs con `aria-label`, `name`, `autoComplete="off"` y `spellCheck={false}` en búsquedas; selects nativos con fondo y color explícitos; toggles con `aria-pressed`.
- **Estados:** hover, active, focus-visible, disabled, loading (esqueletos y «Cargando…»), error (reintento del buscador), vacío (sin resultados, sin datos, sin histórico) y `aria-live="polite"` en avisos del comparador y conteo de resultados.
- **Motion:** muelles 320/30 en mapa, comparador y dock; la cápsula activa de navegación se desliza con `transform`/`width` y transición CSS (`.nav-pill`, sin Motion en páginas estáticas) y respeta `prefers-reduced-motion`; `prefers-reduced-motion` desactiva animaciones y cada componente con Motion envuelve su árbol en `MotionConfig reducedMotion="user"`.
- **Carga y navegación:** páginas estáticas/SSG, prefetch selectivo, esqueletos de carga, ficha de detalle diferida y buscador precocinado en `prebuild` (ver sección 7).
- **Pruebas:** 288 tests en Vitest (esquema, umbrales de nota, normalización de escalas, filtros, orden con nulos, disponibilidad de facetas, perfil local de «Mi nota» y compatibilidad de baremos, compresión columnar v2 y webs validadas, búsqueda en servidor, sugerencias ligeras y alias de siglas, integridad de los 23.974 registros reales, cobertura de los 224 ciclos oficiales, fuentes oficiales de los 19 territorios, escalas propias del Grado Básico y los Cursos de Especialización, «Mi lista de preferencias»: claves estables, orden, notas/margen por escala, validación de almacenamiento, codec de URL y resolutor de claves, helpers de navegación, «Centros cerca de mí»: haversine, geocodificación offline, cobertura, filtrado por radio y paginación, «¿Dónde me da la nota?», calculadora de baremo, calendario de admisión, histórico y accesibilidad del zoom).

---

## 9. Diseño

La dirección visual, tokens y referencias están en [`DESIGN.md`](./DESIGN.md). En resumen:

- **Instrument Sans + Inter**, cifras tabulares, jerarquía por tamaño y peso (sin texto en degradado ni «kickers» decorativos). Las filas usan metadatos tipográficos (`Grado Medio · Familia`, `Localidad, Provincia · Público`) en lugar de cápsulas repetidas; el color se reserva a excepciones (`Concertado`, escala distinta de 10, estados especiales).
- **Grises neutros + acento cobalto**: superficies limpias con filetes hairline (`black/[0.06]` / `white/[0.06]`), fondo ambiental suave y un único acento de acción; **Glisse** en navbar, controles del mapa, buscador del hero, barra de filtros fija, switch del catálogo, CTA de la ficha y dock del comparador.
- **Tabla escaneable**: en las tres primeras columnas el título va arriba y el metadato debajo; `Corte` alineado a la derecha en cabecera y cifras, con micro-barra de 2 px proporcional a la escala que se tiñe en verde/ámbar/rojo al activar «Mi nota».
- **Mapa como protagonista**: TopoJSON simplificado, coropleta por número de ciclos (no por dificultad), tooltip interactivo, lista alternativa, Canarias en recuadro y Ceuta/Melilla con marcadores accesibles.
- **Referencias**: Apple Human Interface Guidelines y WWDC25 «Meet Liquid Glass» (claridad, deferencia, profundidad; el cristal como capa funcional), la disciplina tipográfica de Linear/Raycast y la claridad de datos de Flighty/Apple Weather.

---

## 10. Aviso legal

CorteFP es un proyecto independiente sin afiliación con ninguna administración pública ni con las fuentes públicas compiladas. Los últimos cortes publicados son orientativos, corresponden al curso de referencia de cada registro, cambian cada curso, no garantizan plaza y pueden depender de cupos, desempates y criterios de prioridad autonómicos. La información vinculante es la que publica la convocatoria oficial de la administración educativa competente. Verifica las condiciones de uso de cualquier fuente antes de redistribuir sus datos.
