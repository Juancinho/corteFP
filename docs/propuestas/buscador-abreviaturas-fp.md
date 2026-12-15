# Buscador más inteligente: reconocimiento de siglas y abreviaturas de FP

> **Estado:** propuesta **implementada** en la rama `t3/fp-search-aliases` (worktree de trabajo).
> Fecha de redacción: 2026-12-15. Este documento conserva el análisis, la propuesta y las
> decisiones tomadas; al final se indica qué se implementó y cómo se verificó.

---

## 1. Resumen ejecutivo y recomendación

El buscador global (`/api/busqueda` + `src/lib/search.ts`) ya es tolerante a acentos,
mayúsculas, signos y espacios, pero **no entiende siglas de FP**: hoy `DAM`, `DAW`, `ASIR`,
`TCAE`, `SMR`, `TSEAS`, `TSAF` o `TES` no encuentran su ciclo porque las siglas no aparecen
en el título ni en las palabras clave del índice. Además, `GS`/`GM` producen ruido: al buscar
por subcadena coinciden con los cursos de especialización cuyo título incluye «(Acceso GS)» o
«(Acceso GM)», que **no** son de Grado Superior/Medio, y no con los ciclos de ese grado.

La recomendación, ya aplicada, es un **diccionario curado de siglas en código** que se resuelve
**en tiempo de consulta** (sin tocar el índice precalculado ni aumentar su tamaño ni el JS
inicial):

- Las siglas se reconocen **solo como token completo** (`DAM` sí; `DA` o `DAMN` no), después de
  normalizar acentos, mayúsculas, signos y espacios; se admite `D.A.M.` / `d a m` y conectores
  (`DAM/DAW`, `DAM o DAW`).
- Las siglas de ciclo se traducen al **nombre corto oficial** y se restringen a elementos de
  tipo `ciclo`, con una puntuación superior para que no compitan con coincidencias casuales.
- Las siglas de nivel (`GS`, `GM`, `GB`, `CFGS`, `CFGM`, `CFGB`, `FPB`) actúan como **filtro
  estructurado por grado** (`item.grado`), lo que elimina el ruido de «Acceso GS/GM».
- Varias siglas de ciclo en una consulta se combinan en **OR** (`DAM/DAW`); los términos libres
  restantes se exigen todos (**AND**), p. ej. `DAM Madrid`.
- La API devuelve `interpretacion` cuando hay siglas y el diálogo muestra «Interpretado como
  DAM → Desarrollo de Aplicaciones Multiplataforma» (también anunciado en la región `aria-live`).
- Los filtros locales de `/ciclos` y de las fichas de comunidad usan la misma lógica, para que
  `DAM` funcione igual en todo el sitio.

**Coste:** cero dependencias nuevas, cero bytes en el índice de servidor (5.880 destinos,
~1,8 MB) y cero bytes en el JS inicial; el diccionario y el analizador quedan fuera del chunk
del diálogo (que se sigue cargando con `next/dynamic`) y solo se añaden ~4 KB sin comprimir
repartidos entre los chunks de `/ciclos` y comunidad. Esfuerzo real aproximado: **1,5–2 jornadas
de desarrollo y pruebas** (ver §7).

---

## 2. Estado actual relevante (antes de la mejora)

### 2.1. Normalización y scoring

- `src/lib/fp-utils.ts` (antes líneas 28–36) define `normalizarTexto`: `NFD`, quita diacríticos,
  pasa a minúsculas y sustituye todo lo que no sea `[a-z0-9]` por espacio.
- `src/lib/search.ts` (antes 39–51) memoriza en un `WeakMap` los documentos normalizados
  (`titulo`, `subtitulo`, `keywords`, `haystack`) para no repetir miles de normalizaciones.
- `buscarEnIndiceConTotal` (antes 66–100) exige que **todos** los términos aparezcan como
  subcadena en `haystack` y puntúa: título exacto `+100`, empieza por la consulta `+55`, contiene
  la consulta `+32`; por término, título empieza por `+12`, contiene `+7`; keyword `+2`. Ordena
  por score, tipo (`ciclo` → `centro` → `localidad` → `familia` → `comunidad`) y título.
- Limitación clave: es búsqueda por **subcadena**, no por token. `dam` coincide con cualquier
  palabra que lo contenga (p. ej. «Amsterdam»), `gs` con «Acceso GS» y una sigla de tres letras
  no se deduce del nombre oficial.

### 2.2. Índice, prebuild y API

- `src/data/repository.ts` `getSearchIndex()` (líneas 404–555) construye el índice: 19
  comunidades, 27 familias, un elemento `ciclo` por `(comunidad, códigoCiclo, nombre)` —1.982
  elementos con notas—, 2.694 centros, 1.124 localidades y 34 ciclos oficiales sin notas
  (líneas 541–551). Total actual: **5.880 destinos**.
- Los ciclos con notas usan el nombre de la fuente (p. ej. «Desarrollo de Aplicaciones
  Multiplataforma», «… (bilingüe inglés)», «… + Desarrollo de Aplicaciones Web»); los ciclos sin
  notas usaban `nombreMostrar` con prefijo («Técnico Superior en…») y **no** tenían `grado` en el
  elemento del índice, aunque `SearchIndexItem` ya lo admite (`src/types/fp.ts:344-354`).
- `scripts/build-search-cache.ts` (líneas 14–24) escribe en `prebuild`
  `data/busqueda-indice.json` y `data/busqueda-sugerencias.json` (ignorados por git,
  `.gitignore`; 1,8 MB y ~4,6 KB según `README.md:345-347`).
- `src/app/api/busqueda/route.ts`: trunca `q` a 80 caracteres (línea 86), cachea 200 consultas en
  memoria con clave `q.toLocaleLowerCase("es-ES")` (antes 96–105) y lee el índice precalculado
  comprobando `mtime` frente a `data/ccaa/*.json` y `data/catalogo-ciclos.json` (líneas 32–55).
  Devuelve como máximo 40 resultados y `total`.
- **Trampa de diseño evitada:** si las siglas se hornearan solo en `keywords` del índice
  precalculado, un `busqueda-indice.json` local antiguo (que solo se invalida por `mtime` de los
  datos, no del código) no las tendría, y además el ranking por keyword solo suma `+2`.

### 2.3. Catálogo oficial y utilidades de nombre

- `data/catalogo-ciclos.json`: 224 ciclos oficiales de TodoFP (`fuente.fechaActualizacion`
  2026-12-14): 28 de Grado Básico, 64 de Grado Medio, 94 de Grado Superior y 38 de
  Especialización. Nombres oficiales relevantes verificados contra este archivo:
  - «Técnico en Sistemas Microinformáticos y Redes» (línea 552).
  - «Técnico en Cuidados Auxiliares de Enfermería» (línea 668).
  - «Técnico en Emergencias Sanitarias» (línea 677).
  - «Técnico Superior en Acondicionamiento Físico» (línea 836).
  - «Técnico Superior en Enseñanza y Animación Sociodeportiva» (línea 845).
  - «Técnico Superior en Administración y Finanzas» (línea 854).
  - «Técnico Superior en Administración de Sistemas Informáticos en Red» (línea 1276).
  - «Técnico Superior en Desarrollo de Aplicaciones Multiplataforma» (línea 1285).
  - «Técnico Superior en Desarrollo de Aplicaciones Web» (línea 1294).
- `src/lib/catalogo.ts` ya ofrece `limpiarNombreOficial`, `nombreCortoOficial` y
  `claveCicloComparacion` (líneas 33–61) para quitar prefijos de nivel y sufijos de acceso.
- `scripts/build-catalog.mjs` (líneas 1–12) regenera `data/catalogo-ciclos.json` desde TodoFP; por
  eso las siglas **no** se añadieron al JSON oficial (se perderían al regenerar).

### 2.4. UI, filtros locales y tests

- `src/components/search/GlobalSearch.tsx`: debounce de 110 ms (línea 56), cancelación con
  `AbortController`, caché cliente de 60 resultados por consulta en minúsculas (líneas 115–156) y
  carga diferida de `SearchDialog` con `next/dynamic` (líneas 16–19).
- `src/components/search/SearchDialog.tsx`: cmdk + Radix, `shouldFilter={false}`; sugerencias
  curadas (antes sin siglas), placeholder «Ciclo, centro o ciudad…», estado vacío que pedía «el
  nombre oficial del ciclo», agrupación con `agruparItems` importado de `@/lib/search` (línea 33
  original) —lo que arrastraba `search.ts` al chunk cliente— y región `aria-live` con el número
  de resultados.
- `src/components/ciclos/CatalogoCiclos.tsx` (líneas 118–132 originales) y
  `src/lib/fp-utils.ts` (`aplicarFiltros`, `getDisponibilidadFiltros`) hacen su propio filtrado
  local por subcadena; sin cambios, `DAM` funcionaría en el buscador global pero no en `/ciclos`
  ni en el buscador de una comunidad.
- Tests: `tests/fp.test.ts:442-461` solo cubre sugerencias ligeras, `enfermeria` y `zzzzzz`.
  `vitest.config.mts` incluye `tests/**/*.test.ts` en entorno `node`.

---

## 3. Propuesta funcional (implementada)

### 3.1. Diccionario de siglas

**Siglas de ciclo** (se traducen al nombre corto oficial y restringen a `tipo: "ciclo"`):

| Sigla | Nombre corto oficial (catálogo TodoFP) | Grado | Claves normalizadas |
|---|---|---|---|
| DAM | Desarrollo de Aplicaciones Multiplataforma | superior | `dam` |
| DAW | Desarrollo de Aplicaciones Web | superior | `daw` |
| ASIR | Administración de Sistemas Informáticos en Red | superior | `asir` |
| SMR | Sistemas Microinformáticos y Redes | medio | `smr` |
| TCAE | Cuidados Auxiliares de Enfermería | medio | `tcae` |
| TSEAS | Enseñanza y Animación Sociodeportiva | superior | `tseas` |
| TSAF | Acondicionamiento Físico | superior | `tsaf` |
| TES | Emergencias Sanitarias | medio | `tes` |

**Siglas de nivel** (filtro estructurado por `grado`): `GS` / `CFGS` → Grado Superior; `GM` /
`CFGM` → Grado Medio; `GB` / `CFGB` / `FPB` → Grado Básico. `FPB` se incluye porque sigue siendo
muy usada para la antigua FP Básica, hoy Grado Básico.

Decisiones de alcance:

- Se incluyen solo siglas **contrastadas** con el nombre oficial del catálogo y de uso extendido.
  No se inventan siglas autonómicas ni se añaden alias dudosos de dos letras (`AF`, `EI`, `CAE`,
  `PRP`…) en esta primera versión; el mecanismo para añadirlas es una entrada en
  `src/data/alias-ciclos.ts` más su comprobación automática contra el catálogo.
- Las siglas de ciclo **no** devuelven centros, localidades ni familias aunque contengan esas
  letras: `DAM` es una intención de ciclo. `TCAE madrid` filtra por los términos libres dentro de
  los ciclos de TCAE (la comunidad aparece en `subtitulo`, p. ej. «Comunidad de Madrid»).
- `GS` en solitario devuelve los ciclos de Grado Superior (hasta 40 en pantalla, con el total
  real); no se añadió un destino de «nivel» porque habría requerido ampliar `SearchItemType`,
  iconos y agrupación.

### 3.2. Flujos y ejemplos de consulta → resultado esperado

Datos reales del índice actual (2026-12-15); los totales incluyen variantes del mismo ciclo por
comunidad (bilingüe, intensivo, turnos…) y dobles titulaciones:

| Consulta | Interpretación | Resultado esperado |
|---|---|---|
| `DAM`, `dam`, `Dám`, `  DAM  `, `DAM,` | DAM → Desarrollo de Aplicaciones Multiplataforma | Solo elementos `ciclo` cuyo título contiene el nombre; **25** elementos (15 con el título base, uno por comunidad con datos, más variantes y dobles titulaciones DAM+DAW). Aviso «Interpretado como DAM → …». |
| `DAW` | DAW → Desarrollo de Aplicaciones Web | Solo ciclos DAW; **27** elementos con variantes. |
| `ASIR` | ASIR → Administración de Sistemas Informáticos en Red | Solo ciclos ASIR; **16** elementos base (16 comunidades). |
| `SMR` | SMR → Sistemas Microinformáticos y Redes | Solo ciclos SMR. |
| `TCAE` | TCAE → Cuidados Auxiliares de Enfermería | Solo ciclos TCAE; **16** comunidades. |
| `TSEAS`, `TSAF`, `TES` | Ciclo correspondiente | Solo ese ciclo y sus variantes. |
| `T.C.A.E.`, `d a m`, `D.A.W.`, `g.s.` | Iniciales separadas contraídas a la sigla | Igual que `TCAE`, `DAM`, `DAW`, `GS`. |
| `DAM Madrid` / `madrid dam` | DAM AND término libre «madrid» | Ciclos DAM cuya ficha (subtítulo/palabras clave) contiene Madrid; el orden de las palabras no importa. |
| `DAM/DAW`, `dam daw`, `DAM o DAW` | OR de siglas de ciclo | Unión de DAM y DAW: **49** elementos (las dobles titulaciones DAM+DAW cuentan una vez); ambos avisos de interpretación. |
| `DAM GS` | DAM AND Grado Superior | Los mismos 25 de DAM (DAM ya es superior). |
| `DAM GM` | DAM AND Grado Medio | 0 resultados (combinación contradictoria); estado vacío con sugerencia de siglas. |
| `GS`, `CFGS` | GS → Grado Superior (filtro de grado) | Solo ciclos con `grado: "superior"`; **no** aparecen cursos de especialización con «(Acceso GS)» en el título. |
| `GM`, `CFGM`; `GB`, `CFGB`, `FPB` | Grado Medio / Grado Básico | Solo ciclos de ese grado, incluidos los oficiales sin notas. |
| `GS informática` | Grado Superior AND «informática» | Ciclos de Grado Superior que contienen «informática» (título, familia o palabras clave). |
| `DA`, `DAWX`, `DAMN` | Sin sigla (coincidencia parcial/subcadena no válida) | Comportamiento normal anterior; `DAWX` da 0 resultados. |
| `enfermeria` | Sin sigla | Mismo comportamiento y orden que antes (regresión cubierta por `tests/fp.test.ts`). |

### 3.3. UX, textos, móvil/escritorio y accesibilidad

- **Sugerencias iniciales** del diálogo: se sustituyó la sugerencia larga «Desarrollo de
  Aplicaciones Web» por `DAW` y se añadieron `DAM` y `TCAE` (`SearchDialog.tsx:62-71`), para
  enseñar que las siglas funcionan sin escribir una consulta.
- **Placeholders**: «Ciclo, sigla, centro o ciudad…» en móvil y «Busca un ciclo, sigla, familia,
  ciudad o centro…» en escritorio, tanto en el diálogo como en el campo del hero
  (`SearchDialog.tsx` y `GlobalSearch.tsx`); `aria-label` incluye «siglas».
- **Aviso de interpretación**: banda sobria bajo la cabecera del diálogo, solo cuando hay siglas
  y hay lista visible: «Interpretado como DAM → Desarrollo de Aplicaciones Multiplataforma»
  (`SearchDialog.tsx:256-264`). En `/ciclos` se muestra el mismo texto bajo los filtros
  (`CatalogoCiclos.tsx:242-249`).
- **Accesibilidad**: el texto del aviso se añade a la región `role="status" aria-live="polite"`
  existente («N resultados. Interpretado como: DAM, Desarrollo de…»), de modo que un lector de
  pantalla anuncia la expansión sin depender del color; el aviso visible usa texto y contraste
  heredados del tema. En `/ciclos` el aviso lleva `role="status"`. No se cambian atajos ni
  gestión de foco; los chips siguen conservando el foco al pulsarlos.
- **Estado vacío**: ahora sugiere «el nombre oficial del ciclo, su sigla (DAM, DAW, TCAE…), una
  familia profesional, una ciudad o un centro».
- **Móvil/escritorio**: sin cambios de estructura; el aviso ocupa una línea adicional (hasta dos
  si hay dos siglas) y hace scroll con el resto de la pantalla; en móvil a pantalla completa el
  campo mantiene 16 px y `inputMode="search"`.
- **URL/almacenamiento**: el buscador global sigue sin persistir la consulta (se limpia al
  cerrar); no se añadió `localStorage` ni estado URL nuevo. `/ciclos` mantiene `?q=` como hasta
  ahora, por lo que `?q=DAM` es compartible y al recargar se expande igual.

### 3.4. Casos límite

- Mayúsculas/minúsculas, acentos y signos: los absorbe `normalizarTexto`; `Dám` → `dam`.
- Puntuación entre letras: `D.A.W.` se normaliza a `d a w` y se contrae a `daw` **solo** si el
  resultado es una sigla conocida; `a b c` sigue buscándose como letras sueltas.
- Espacios múltiples: los colapsa la normalización y la ruta (`route.ts:86`).
- Siglas repetidas (`DAM DAM`): se deduplican y la interpretación sale una vez.
- Siglas de ciclo + grado: se exigen ambas; si son incompatibles (`DAM GM`) da 0 resultados.
- Varias siglas de grado (`GS GM`): se combinan en OR de grados; se muestran ambos avisos.
- Palabras que contienen una sigla (`Amsterdam`, `Acceso GS`, `asir` como verbo): al exigir token
  completo y, para siglas, restringir a `tipo: "ciclo"`, no generan falsos positivos.
- Centros o localidades que se llamen como una sigla: no se devuelven al buscar la sigla; es una
  limitación asumida (poco probable y peor el ruido que el falso negativo).
- Búsqueda por localidad con sigla (`DAM Barcelona`): el elemento de ciclo es por comunidad
  (Cataluña), no incluye municipios; mismo comportamiento que con el nombre completo hoy.
- `DAM` con más de 40 coincidencias (variantes): la API devuelve los 40 mejores y `total`.

---

## 4. Propuesta técnica (implementada)

### 4.1. Modelo de datos y módulos

| Archivo | Papel |
|---|---|
| `src/data/alias-ciclos.ts` (nuevo) | Diccionario curado tipado: `ALIAS_CICLOS` (8 entradas con `alias`, `claves`, `nombreCorto`, `grado`) y `ALIAS_GRADOS` (7 claves: `GS`, `CFGS`, `GM`, `CFGM`, `GB`, `CFGB`, `FPB`). Sin lógica ni I/O. |
| `src/lib/texto.ts` (nuevo) | Extrae `normalizarTexto` para romper el ciclo de imports entre `fp-utils` y el analizador. `fp-utils` lo reexporta, así que los imports existentes no cambian. |
| `src/lib/search-aliases.ts` (nuevo) | `analizarConsulta(consulta)` (normaliza, contrae iniciales, resuelve tokens, separa alias de términos libres, calcula `interpretacion` y `grados` filtro) y `coincideDocumentoConAlias` para filtros locales. |
| `src/lib/search.ts` | `getDocumentos` añade `tituloCorto = normalizarTexto(nombreCortoOficial(item.titulo))`; `buscarEnIndiceConTotal` analiza la consulta, restringe los alias a `tipo: "ciclo"`, aplica grado, puntúa y devuelve `interpretacion`. Reexporta los helpers de agrupación para no romper imports. |
| `src/lib/search-groups.ts` (nuevo) | Saca `TIPO_BUSQUEDA_LABEL`, `agruparItems` y `agruparResultados` a un módulo sin lógica de servidor; `SearchDialog` importa de aquí para que el diccionario y el scoring no entren en el chunk cliente. |
| `src/app/api/busqueda/route.ts` | Cachea con clave normalizada (`normalizarTexto(q)`), guarda `interpretacion` junto a `items`/`total` y la añade a la respuesta JSON solo si existe. |
| `src/data/repository.ts` | Los 34 ciclos oficiales sin notas reciben `grado: ciclo.grado` (línea 550) para que `GS`/`GM`/`GB` los incluyan. |
| `src/components/search/GlobalSearch.tsx` | Tipos de `interpretacion`, se guarda en el estado y en la caché cliente de 60 consultas y se pasa a `SearchDialog`. |
| `src/components/search/SearchDialog.tsx` | Prop `interpretacion`, aviso visible, anuncio en `aria-live`, chips y textos actualizados. |
| `src/components/ciclos/CatalogoCiclos.tsx` | Filtro local con `analizarConsulta` + `coincideDocumentoConAlias`; aviso «Interpretado como» con `role="status"`. |
| `src/lib/fp-utils.ts` | `aplicarFiltros` y `getDisponibilidadFiltros` usan el analizador y `coincideDocumentoConAlias`; sin consulta o sin alias no se normaliza el título del ciclo (se evita coste extra en el caso común). |

### 4.2. Algoritmo de consulta y ranking

1. **Normalizar:** `normalizarTexto(consulta)` (minúsculas, sin acentos, signos → espacios).
2. **Contraer iniciales:** secuencias de tokens de una letra que no sean conector (`o`, `y`, `u`)
   se unen si el resultado está en el diccionario (`d a w` → `daw`, `t c a e` → `tcae`,
   `g s` → `gs`). Si no, se dejan como estaban.
3. **Resolver tokens:** cada token se busca en `MAPA_CICLOS` y `MAPA_GRADOS` (claves exactas).
   - Alias de ciclo → `aliasCiclos` (deduplicado por nombre).
   - Alias de grado → `aliasGrados` / `grados` (deduplicado por grado).
   - Resto → `terminos`.
   - Si hay algún alias, los conectores `o`/`y`/`u` dejan de exigirse como términos libres.
4. **Filtrar documentos** (`src/lib/search.ts:104-121`):
   - Con alias, solo `tipo === "ciclo"`.
   - Si hay alias de ciclo, `tituloCorto` debe incluir la clave canónica (admite variantes como
     «(bilingüe inglés)» o dobles titulaciones como «DAM + DAW»).
   - Si hay grados, `item.grado` debe estar entre ellos.
   - Todos los `terminos` libres deben aparecer en `haystack` (AND).
5. **Puntuar** (`search.ts:124-147`):
   - Con alias de ciclo: `+130` si `tituloCorto === clave` (título base) o `+100` si es variante
     que contiene la clave; con solo alias de grado: `+10`.
   - Por cada término libre se mantiene la bonificación existente (título/título corto `+12`/`+7`,
     keyword `+2`).
   - Sin alias se conserva exactamente el scoring anterior (`+100`/`+55`/`+32`, por término
     `+12`/`+7`, keyword `+2`).
6. **Ordenar y recortar** igual que antes (score, tipo, título con `localeCompare("es")`) y
   devolver `{ resultados, items, total, interpretacion? }`.

**Por qué no se indexan las siglas en `keywords`:** habría que regenerar el índice y añadir
~60–120 KB al JSON de 1,8 MB, la puntuación de keyword (`+2`) perdería frente a coincidencias
casuales de título, `GS` seguiría chocando con «Acceso GS» y un `busqueda-indice.json` local
obsoleto (frescura solo por `mtime` de datos) no incorporaría las siglas. La expansión en
consulta es O(1) por token y reutiliza la caché `WeakMap` de documentos normalizados.

### 4.3. Estado URL/localStorage y presupuesto JS

- Sin estado persistente nuevo. La consulta del diálogo es estado React local como antes; en
  `/ciclos`, `?q=DAM` sigue en la URL y se expande al cargar.
- **Índice de servidor:** 0 bytes añadidos (5.880 destinos; solo cambia `grado` en 34 elementos
  sin notas, ya previsto en el tipo).
- **Respuesta API:** 0 bytes si no hay siglas; ~60–90 bytes por alias cuando se usa
  `interpretacion`.
- **JS cliente inicial (home):** 0 bytes. `SearchDialog` sigue siendo chunk diferido; el
  diccionario y `search.ts` ya no se importan desde `SearchDialog` (se importa
  `search-groups.ts`). `search-aliases.ts` + `alias-ciclos.ts` sí entran en los chunks de
  `/ciclos` y de las páginas de comunidad por el filtrado local, con un coste estimado de
  3–4 KB sin comprimir (~1–1,5 KB gzip), dentro del margen del presupuesto descrito en
  `README.md:352`.
- **Servidor:** una consulta con alias añade un análisis de tokens (constante) y el mismo barrido
  lineal de 5.880 documentos; el coste adicional es despreciable frente a los 4–8 ms en caliente
  documentados (`README.md:345`). La caché de 200 consultas y la de CDN siguen funcionando.

### 4.4. Dependencias nuevas

Ninguna. No se añadió ninguna librería de búsqueda, fuzzy matching ni datos externos.

---

## 5. Datos y fuentes necesarios

### 5.1. Nombres oficiales

Verificados contra `data/catalogo-ciclos.json` (generado desde TodoFP; consulta de los datos:
2026-12-15) y, para contraste normativo, contra las fuentes oficiales enlazadas en el propio
catálogo y consultadas el **15-12-2026**:

- **DAM** — «Técnico Superior en Desarrollo de Aplicaciones Multiplataforma»: RD 450/2010
  (`https://www.boe.es/diario_boe/txt.php?id=BOE-A-2010-8067`); ficha TodoFP
  `https://www.todofp.es/que-estudiar/familias-profesionales/informatica-comunicaciones/des-aplicaciones-multiplataforma.html`.
- **DAW** — «Técnico Superior en Desarrollo de Aplicaciones Web»: RD 686/2010
  (`https://www.boe.es/diario_boe/txt.php?id=BOE-A-2010-9269`); ficha TodoFP
  `https://www.todofp.es/que-estudiar/familias-profesionales/informatica-comunicaciones/des-aplicaciones-web.html`.
- **ASIR** — «Técnico Superior en Administración de Sistemas Informáticos en Red»: RD 1629/2009
  (`https://www.boe.es/diario_boe/txt.php?id=BOE-A-2009-18355`); ficha TodoFP
  `https://www.todofp.es/que-estudiar/familias-profesionales/informatica-comunicaciones/admin-sist-informaticos-red.html`.
- **SMR** — «Técnico en Sistemas Microinformáticos y Redes»: RD 1691/2007
  (`https://www.boe.es/diario_boe/txt.php?id=BOE-A-2008-819`); ficha TodoFP
  `https://www.todofp.es/que-estudiar/familias-profesionales/informatica-comunicaciones/sistemas-microniformaticos-redes.html`.
- **TCAE** — «Técnico en Cuidados Auxiliares de Enfermería»: RD 546/1995
  (`https://www.boe.es/diario_boe/txt.php?id=BOE-A-1995-13533`); la sigla TCAE la usa el
  Ministerio de Sanidad, p. ej. «Situación del Personal Técnico en Cuidados Auxiliares de
  Enfermería (PTCAE) en España. 2025»
  (`https://www.sanidad.gob.es/areas/cuidadosEnSalud/investigacionDatos/informePTCAE.htm`,
  consultada el 15-12-2026).
- **TES** — «Técnico en Emergencias Sanitarias»: RD 1397/2007
  (`https://www.boe.es/diario_boe/txt.php?id=BOE-A-2007-20202`), actualizado por RD 287/2023
  (`https://www.boe.es/diario_boe/txt.php?id=BOE-A-2023-10393`); ficha TodoFP
  `https://www.todofp.es/que-estudiar/familias-profesionales/sanidad/emergencias-sanitarias.html`.
- **TSEAS** — «Técnico Superior en Enseñanza y Animación Sociodeportiva»: RD 653/2017
  (`https://www.boe.es/buscar/doc.php?id=BOE-A-2017-8301`); ficha TodoFP
  `https://todofp.es/que-estudiar/familias-profesionales/actividades-fisicas-deportivas/ensenanza-animacion-sociodeportiva.html`.
  La sigla TSEAS es de uso común en centros y portales de FP, pero no aparece como denominación
  oficial en el RD.
- **TSAF** — «Técnico Superior en Acondicionamiento Físico»: RD 651/2017
  (`https://www.boe.es/buscar/doc.php?id=BOE-A-2017-7981`); ficha TodoFP
  `https://todofp.es/que-estudiar/familias-profesionales/actividades-fisicas-deportivas/acondicionamiento-fisico.html`.
  Igual que TSEAS, la sigla es de uso común y no una denominación oficial del RD.
- **CFGB / CFGM / CFGS** — Ciclo Formativo de Grado Básico / Medio / Superior: glosario del
  «Sistema estatal de indicadores de la educación 2026» del Ministerio de Educación, Formación
  Profesional y Deportes
  (`https://www.libreria.educacion.gob.es/ebook/186945/free_download/`, consultado el
  15-12-2026); también en TodoFP
  (`https://todofp.es/como-cuando-y-donde-estudiar/acceso-fp-desde-fp/acceso-estudios-otros.html`).
  `FPB` es la sigla de la antigua Formación Profesional Básica, mapeada al actual Grado Básico.

### 5.2. Cómo ampliar el diccionario

1. Añadir la entrada en `ALIAS_CICLOS` o `ALIAS_GRADOS` de `src/data/alias-ciclos.ts` con la
   clave ya normalizada (minúsculas, sin acentos ni signos) y el `nombreCorto` **exacto** del
   catálogo oficial.
2. Ejecutar `npm test`: la prueba «cada alias de ciclo apunta a un único ciclo oficial del
   catálogo» falla si el nombre o el grado no coinciden con exactamente un ciclo de
   `data/catalogo-ciclos.json` (por ejemplo, tras un renombrado de TodoFP).
3. Si se quiere que el alias aparezca también en el orden de `interpretacion` o en una futura
   ayuda, no hace falta tocar el índice ni el prebuild.

Datos que no existen en el repo y no se han inventado: no hay un listado oficial de siglas de
ciclos (las siglas son de uso social, no una denominación administrativa), ni frecuencias de
búsqueda reales, ni alias autonómicos documentados. Cualquier ampliación debe justificarse con
uso observado o fuente oficial y añadirse con su prueba.

---

## 6. Riesgos y mitigaciones

| Riesgo | Mitigación |
|---|---|
| **Sigla mal atribuida** (p. ej. un alias que no corresponde al nombre oficial o un ciclo renombrado) | Diccionario pequeño y contrastado; prueba que valida cada alias contra el catálogo oficial; para añadir uno nuevo hay que pasar la prueba. |
| **Ruido por subcadena** (`dam` en «Amsterdam», `gs` en «Acceso GS», `asir` como verbo) | Alias solo por token completo; si hay alias, se restringe a `tipo: "ciclo"` y los de nivel filtran por `item.grado`. Pruebas específicas de `DA`, `DAWX`, `DAMN` y `GS`. |
| **Ambigüedad de siglas** (`GS` como Grado Superior frente a «Acceso GS»; `GM`; `FPB` como denominación anterior) | Se prioriza la interpretación útil para el buscador (nivel o ciclo), se explica en «Interpretado como» y `GS`/`GM` no devuelven especializaciones. Las siglas dudosas de dos letras quedan fuera. |
| **Pérdida de coincidencias legítimas** (un centro llamado «DAM» o búsqueda de una sigla dentro de un nombre de centro) | Se acepta como coste del enfoque; el centro sigue siendo localizable por su nombre completo o localidad. |
| **Privacidad** | No cambia: las consultas siguen yendo a `/api/busqueda` (servidor propio, caché de CDN por URL); no se añade telemetría, analítica ni almacenamiento de consultas en cliente. `interpretacion` no contiene datos personales. |
| **Escalas autonómicas** | Los nombres de ciclos provienen de las fuentes y pueden incluir variantes autonómicas («bilingüe», «intensivo», dobles titulaciones); el alias usa el nombre corto oficial y `includes`, por lo que las variantes se incluyen. Siglas autonómicas o denominaciones propias (p. ej. códigos `IFC…`) no se cubren; se pueden añadir como claves del mismo diccionario si se verifican. |
| **Accesibilidad** | El aviso visible no es la única información: se anuncia en la región `aria-live` existente y en `/ciclos` con `role="status"`; sin cambios de foco ni de teclado. Pendiente recomendable: revisión manual con lector de pantalla y contraste en tema claro/oscuro (el aviso usa tokens del tema). |
| **Rendimiento y presupuesto JS** | Índice intacto; alias en consulta; `SearchDialog` importa la agrupación desde `search-groups.ts` para no arrastrar el diccionario al chunk del diálogo; el filtrado local solo normaliza el título del ciclo cuando hay alias. |
| **Índice precalculado obsoleto en desarrollo** | Como los alias no se guardan en `busqueda-indice.json`, cambiar el diccionario no exige regenerarlo. El campo `grado` de los 34 ciclos sin notas sí requiere un índice fresco: en desarrollo, si existía un `busqueda-indice.json` anterior, hay que borrarlo o ejecutar `npm run prebuild` (en producción `prebuild` siempre se ejecuta). |
| **Mantenimiento del catálogo** | `scripts/build-catalog.mjs` regenera el JSON oficial; las siglas viven fuera y la prueba de integridad avisa si un nombre cambia. |

---

## 7. Plan de implantación por fases y esfuerzo

| Fase | Contenido | Estado | Esfuerzo estimado |
|---|---|---|---|
| **Fase 0. Definición** | Verificar nombres oficiales contra el catálogo; elegir siglas contrastadas; decidir alcance (ciclos + niveles, sin alias dudosos). | Hecha | 2–3 h |
| **Fase 1. Núcleo** | `alias-ciclos.ts`, `search-aliases.ts`, `texto.ts`; integración en `search.ts` (match, scoring, `interpretacion`); `grado` en ciclos sin notas; `search-groups.ts`; API y caché. | Hecha | 6–8 h |
| **Fase 2. UI y coherencia** | Aviso «Interpretado como», `aria-live`, textos/chips/placeholders, `interpretacion` en `GlobalSearch`; filtros locales (`CatalogoCiclos`, `aplicarFiltros`, `getDisponibilidadFiltros`). | Hecha | 3–4 h |
| **Fase 3. Pruebas y verificación** | `tests/busqueda-alias.test.ts` (12 pruebas), regresión, typecheck, lint, build. | Hecha | 2–3 h |
| **Fase 4. Ampliación opcional** | Añadir siglas autonómicas o de uso común verificadas (`CAE`, `EI`, `AF`, `TAPSD`, `PRP`…), búsqueda de código de ciclo/familia, o un panel de consultas sin resultados (si se decide medir con privacidad). | Pendiente / fuera de alcance | 0,5–1 día por bloque validado |

**Total invertido:** ~1,5–2 jornadas. Sin dependencias nuevas ni migración de datos.

---

## 8. Criterios de aceptación y pruebas

### 8.1. Criterios de aceptación

- [x] `DAM`, `DAW`, `ASIR`, `TCAE`, `SMR`, `TSEAS`, `TSAF`, `TES` (mayúsculas, minúsculas o con
  acentos/signos) devuelven solo ciclos del nombre oficial correspondiente.
- [x] `GS`, `GM`, `GB`, `CFGS`, `CFGM`, `CFGB`, `FPB` filtran por grado y no devuelven cursos de
  especialización con «(Acceso GS/GM)».
- [x] `DAM Madrid`, `DAM/DAW`, `DAM o DAW`, `DAM GS`, `DAM GM` se comportan según la tabla de
  ejemplos; el orden de los términos no altera el resultado.
- [x] `DA`, `DAWX`, `DAMN` no activan siglas; `enfermeria` mantiene su resultado y orden.
- [x] La API incluye `interpretacion` cuando hay siglas y la omite cuando no; las sugerencias sin
  consulta no cambian.
- [x] Los filtros de `/ciclos` y de comunidad reconocen las mismas siglas.
- [x] `npm run typecheck`, `npm run lint`, `npm test` y `npm run build` pasan.
- [ ] Revisión manual futura con lector de pantalla y en móvil real (no bloqueante).

### 8.2. Pruebas automatizadas

Nuevo archivo `tests/busqueda-alias.test.ts` (12 pruebas):

1. Claves normalizadas y sin duplicados entre ciclos y grados.
2. Cada alias de ciclo apunta a un único ciclo oficial del catálogo (nombre corto + grado).
3. Alias de nivel apuntan a grados válidos.
4. Cada sigla de ciclo, en cuatro variantes de formato, devuelve exactamente los ciclos
   esperados y la interpretación correcta.
5. Ejemplos concretos DAM, DAW, ASIR, TCAE, SMR.
6. Acentos (`Dám`), iniciales (`D.A.M.`, `D.A.W.`, `T.C.A.E.`, `g.s.`) y espacios.
7. No activación por coincidencia parcial (`da`, `dawx`, `damn`).
8. OR de siglas (`DAM/DAW`, `dam daw`, `DAM o DAW`, `D.A.W. o D.A.M.`), AND con término libre
   (`DAM Madrid`, `madrid dam`), combinaciones de grado (`DAM GM` → 0, `DAM GS` → DAM) y dobles
   titulaciones contadas una sola vez.
9. Filtro de grado `GS`/`CFGS`, `GM`/`CFGM`, `GB`/`CFGB`/`FPB`, `GS informática` y ausencia de
   «Acceso GS».
10. `GET /api/busqueda?q=DAM`: `modo: "busqueda"`, resultados de ciclo e `interpretacion`.
11. `GET /api/busqueda` sin consulta: sugerencias curadas sin `interpretacion`.
12. `aplicarFiltros` y `getDisponibilidadFiltros` equiparan `DAM` con el nombre oficial y `GS`
    con el filtro de grado.

Se mantienen las 36 pruebas previas de `tests/fp.test.ts` (48 en total).

### 8.3. Verificación ejecutada

- `npm run typecheck`: sin errores.
- `npm run lint`: sin errores ni avisos.
- `npm test`: 2 archivos, **48 pruebas superadas**.
- `npm run build`: compilación de producción correcta con Next.js 16.5.1; `prebuild` genera
  «índice con 5880 destinos y 15 sugerencias»; 26 páginas estáticas/SSG y `/api/busqueda`
  dinámica.

---

## 9. Decisiones abiertas y alternativas descartadas

1. **Expansión en consulta (elegida) frente a enriquecer `keywords` en el índice.** La segunda
   suma tamaño al índice, empeora el ranking (keyword `+2`), no arregla «Acceso GS» y depende de
   regenerar el caché; se descartó.
2. **Diccionario en código (elegido) frente a JSON editable o campo `alias` en
   `catalogo-ciclos.json`.** El JSON del catálogo lo regenera `scripts/build-catalog.mjs` y su
   esquema Zod es cerrado; el módulo tipado se valida con Vitest contra el catálogo y no añade
   lecturas de disco. Si en el futuro edita el diccionario personal no técnico, se puede mover a
   `data/alias-ciclos.json` manteniendo la misma validación.
3. **Siglas de nivel como filtro estructurado (elegido) frente a expandirlas a texto «grado
   superior».** La expansión textual seguiría devolviendo «Acceso GS» o exigiría reescribir el
   título; el filtro por `item.grado` es exacto y barato. Requiere dar `grado` a los ciclos sin
   notas.
4. **OR entre siglas de ciclo (elegido) frente a AND.** `DAM DAW` como AND siempre daría 0;
   `DAM/DAW` es una consulta habitual. Los términos libres siguen siendo AND.
5. **Solo `tipo: "ciclo"` cuando hay siglas (elegido).** Evita ruido de centros/localidades y
   coincide con la intención de la sigla; el coste es que un centro llamado «DAM» no aparecería
   al buscar «DAM».
6. **Sin fuzzy matching ni corrección de erratas.** El comentario de `search.ts` habla de
   «erratas leves de espaciado»; no se añade distancia de edición para no introducir falsos
   positivos ni dependencias. `DA` no sugiere `DAM`/`DAW`; se puede valorar en el futuro con
   umbral y aviso explícito.
7. **Siglas pendientes de validar:** `CAE` (Cuidados Auxiliares de Enfermería), `EI` (Educación
   Infantil), `AF`/`ADF` (Administración y Finanzas), `TAPSD` (Atención a Personas en Situación
   de Dependencia), `PRP`/`PRL` (Prevención de Riesgos Profesionales) y siglas autonómicas. No se
   incluyeron por ambigüedad o falta de contraste suficiente; el mecanismo de ampliación es
   añadir la entrada y su prueba. Tampoco se incluyen códigos de ciclo/familia (`IFC…`, `SAN…`)
   porque el usuario final no suele conocerlos.
8. **Números de ciclos:** los totales mostrados (25 DAM, 27 DAW, 49 en la unión) dependen de los
   datos cargados y de las variantes publicadas; las pruebas calculan el esperado contra el
   índice en vez de fijar cifras, para no romperse cuando se actualicen los datasets.
