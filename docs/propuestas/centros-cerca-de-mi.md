# 05 · Centros cerca de mí

> Documento de análisis, propuesta y registro de implantación. Estado: **implementado** en la rama `t3/nearby-centers-research` (worktree de `main`). Fecha de los datos y consultas web: **15/12/2026**.

## 1. Resumen ejecutivo y recomendación

**Qué se quería.** Poder introducir una localidad o un código postal, elegir un radio de 10, 25, 50 o 100 km y ver los centros de FP con notas de corte más próximos, aprovechando las coordenadas ya presentes en los datos y ampliando cobertura sin inventar ubicaciones. Es especialmente útil cerca de límites autonómicos y provinciales (Guadalajara ↔ Madrid, Alcalá de Henares ↔ Guadalajara, Castellón ↔ Tarragona, etc.).

**Hallazgos clave del análisis**

- El modelo de centro (`src/types/fp.ts`, `CentroSchema`) solo tiene `nombre`, `codigoCentro`, `titularidad`, `coordenadas?` y `web?`. **No hay código postal, dirección ni municipio**; `localidad` y `provincia` viven a nivel de registro (`src/types/fp.ts:126-127`).
- De **23.974 registros / 2.694 centros** (16 comunidades; Asturias, Extremadura y País Vasco no tienen notas), **solo 184 centros (6,8 %) tienen coordenadas y todos son de Galicia** (796 registros, 3,3 %); 183 coordenadas únicas (dos centros de Pontevedra comparten punto). La web existe en 762 registros (172 centros, todos de Galicia).
- El payload actual (`src/lib/payload.ts`) ya deduplica centros con `coordenadas` y `web` por comunidad. Enviar los 24k registros con coordenadas al cliente no tiene sentido: el índice global de 2.694 centros con coordenadas ocupa ~209 KB JSON (~54 KB gzip) y el 99,4 % de los centros necesita coordenadas aproximadas, no exactas.
- **Cobertura ampliada de forma honesta y verificable:** 184 centros con coordenadas publicadas (`centro`), 2.398 con centroide del municipio INE de su localidad (`municipio`) y 97 con núcleo de población para pedanías/barrios (`entidad`). Quedan **15 centros sin ubicación** (0,6 %), que no entran en el filtro y se declaran en la interfaz.
- **Geocodificación offline:** se generó una tabla con **8.080 de los 8.131 municipios INE con coordenadas** (51 sin coordenada), 10.797 códigos postales (13.986 pares CP↔municipio) y 70 entidades de población. El autocompletado funciona contra un endpoint propio (`/api/localidades`); **no se llama a Nominatim ni a ningún geocodificador externo en tiempo de ejecución**.
- **Distancias:** haversine (ortodrómica) en el servidor; filtrado global sin restringir comunidad. Responde en ~15–56 ms en local para una página de 15 centros (~25 KB JSON sin comprimir con 68 ofertas).

**Recomendación (y decisión tomada).** Implementar una ruta propia `/cerca` con isla cliente, dos endpoints (`/api/localidades` y `/api/cerca`), un índice precalculado en `prebuild` (`data/cerca-indice.json`, fuera de git), geocodificación offline en servidor y un catálogo de ubicaciones de centros con precisión explícita (`data/centros-geo.json`). Lista ordenada por distancia como vía principal, mapa SVG propio opcional (d3-geo + TopoJSON ya presentes) y enlaces a la ficha real, OpenStreetMap y cómo llegar. **Cero dependencias nuevas en runtime.**

## 2. Estado actual relevante (punto de partida)

| Pieza | Dónde | Situación inicial |
| --- | --- | --- |
| Modelo de centro | `src/types/fp.ts:80-90` | `coordenadas` opcional `[lon, lat]` con rango España; `web` opcional; sin CP ni dirección |
| Localidad / provincia | `src/types/fp.ts:126-127` | A nivel de registro; 1.115 localidades únicas normalizadas |
| Códigos de centro | `scripts/scrape-educaweb.mjs:223-230` | Solo 74 oficiales (70 Madrid, 4 Castilla-La Mancha); el resto `EDU-` (hash de nombre+localidad), no emparejables por código |
| Datos Galicia | `scripts/enrich-centros-web.ts:68-115`, `:321-324` | Buscador oficial de la Xunta (`https://www.edu.xunta.gal/fp/centros`): web, lat/lon y localidad |
| Payload comunidad | `src/lib/payload.ts:26-34`, `:111-125` | Columnar v2 con `coordenadas` y `web` deduplicadas por centro |
| Repositorio | `src/data/repository.ts:148-154`, `:290-295` | `getPayloadComunidad`, `getAllRegistrosCargados`, caché por proceso |
| Mapa | `src/lib/geo.ts`, `src/components/map/SpainMap.tsx`, `src/data/spain-ccaa.topo.json` | TopoJSON propio de 32 KB (península, Baleares, Ceuta, Melilla y recuadro de Canarias); proyección cónica conforme; d3-geo + topojson-client; sin puntos de centros |
| Enlaces de ubicación | `src/components/fp/DetailSheet.tsx:110-130`, `:473-545` | OpenStreetMap por coordenada o búsqueda por texto; «Cómo llegar» y «Ver en Google Maps» |
| Estado URL | `src/components/fp/CommunityExplorer.tsx:194-210`, `:266-287` | Query string como estado, leído tras hidratar y sincronizado con `replaceState`; `UrlParamsObserver` |
| Búsqueda y prebuild | `src/app/api/busqueda/route.ts`, `scripts/build-search-cache.ts` | Patrón de índice precalculado en `prebuild`, caché en memoria y cabeceras CDN |
| Fuentes | `src/app/fuentes/page.tsx`, `src/data/ccaa-metadata.ts` | 19 territorios con portales oficiales |

**Limitaciones detectadas**

1. Solo el 6,8 % de los centros tenía coordenadas; «cerca de mí» con esos datos sería inútil fuera de Galicia.
2. Las localidades de la fuente compilada incluyen barrios, pedanías, erratas y nombres cooficiales: con la lista de municipios INE y los alias del scraper, 95,4 % de las 1.115 localidades coinciden con un municipio; 51 no (p. ej. Cabezo de Torres, El Palmar, Maó, Port de Sagunt, Les Masies de Voltregà).
3. No existe código postal en los datos de origen, así que el CP se usa para **geocodificar el origen** del usuario, no como atributo del centro.
4. El mapa de comunidades no sirve tal cual a escala local: hacía falta reencuadrar y proyectar puntos.
5. Riesgo de engordar el bundle: `ccaa-metadata.ts` arrastra `ccaa-siluetas.json` (41 KB) y los payloads de comunidad pesan hasta ~62 KB gzip (Andalucía).

## 3. Propuesta funcional

### 3.1 Experiencia y flujo

1. **Entrada:** enlace «Centros cerca de mí» en el hero de la home, en el panel lateral del explorador (`HomeExplorer`) y en el pie; ruta propia `/cerca` (estática, indexable, canónica).
2. **Origen:** buscador con autocompletado (`LocalidadCombobox`) que acepta municipio, entidad de población o CP de 5 dígitos. Debajo, botón opcional «Usar mi ubicación» con texto explícito de privacidad. Si hay una búsqueda previa guardada, se ofrece el chip «Continuar con …» y «Olvidar».
3. **Radio:** grupo de botones 10 / 25 / 50 / 100 km (por defecto 25), etiquetado como «en línea recta».
4. **Filtros:** nivel (Todos, Básico, Medio, Superior, Especialización), familia profesional (27) y texto libre para centro o ciclo.
5. **Resultados:** lista de centros ordenada por distancia, con:
   - nombre, localidad, provincia y comunidad (para visibilizar el cruce de comunidad);
   - distancia redondeada (`12,4 km`);
   - aviso visible si la ubicación es aproximada («centro del municipio» o «entidad de población») con la explicación de que la distancia es orientativa;
   - ofertas agrupadas por ciclo + modalidad + turno + curso: nivel, familia, ciclo, modalidad, turno, curso, nº de vías/cupos agrupados, nota mínima–máxima con la **escala autonómica original** (`/28`, `/70`, `/80`, `/90`…) o estado sin corte («Vacantes», «Por prioridad», «Sin datos»);
   - enlace «Ver ficha» a `/comunidades/<slug>?registro=<id>` (abre la ficha real ya existente), «Ver en OpenStreetMap» y «Cómo llegar» (Google Maps desde el origen);
   - paginación acumulativa «Ver más centros (quedan N)» de 15 en 15.
6. **Mapa opcional:** botón «Ver mapa» que carga bajo demanda un SVG esquemático con el círculo del radio, el origen y los centros (color distinto para exactos y aproximados); el mapa muestra los centros ya cargados en la lista y lo indica.
7. **Cobertura y honestidad:** bloque desplegable con «2.679 de 2.694 centros tienen ubicación: 184 con coordenadas publicadas, 2.495 aproximadas; 15 sin coordenadas no aparecen». Nota sobre distancia en línea recta, mares/fronteras, escalas autonómicas no comparables y fuentes.

### 3.2 Casos límite

| Caso | Comportamiento |
| --- | --- |
| Búsqueda en frontera autonómica | Se filtra sobre todos los centros con ubicación, sin filtrar por comunidad. Test real: Alcalá de Henares a 25 km devuelve Madrid y Castilla-La Mancha. |
| Localidad no encontrada | «Sin coincidencias. Prueba con el nombre del municipio o un código postal de 5 dígitos». |
| Municipio sin coordenada (51 de 8.131) | No aparece como origen con coordenadas; el endpoint devuelve 404 honesto («No encontramos esa localidad…»). El CP de ese municipio tampoco tiene coordenada si ninguno de sus municipios la tiene. |
| CP compartido por varios municipios | Se usa la media de coordenadas de sus municipios y se muestra «CP 09640 · … y N más»; la distancia es aproximada al CP. |
| Centro sin coordenadas (15) | No entra en el filtro; se informa del total en cobertura. |
| Centro con coordenada de municipio/entidad | Se incluye, marcado como ubicación aproximada. |
| Sin resultados en el radio | Estado vacío con botón «Ampliar a X km» y «Quitar filtros». |
| Centro con varias escalas en el mismo grado | Cada oferta conserva su escala original; nunca se normaliza para ordenar (el orden es por distancia). |
| Centro con vías/cupos distintos | Se agrupan en una oferta con nota mín–máx y contador de vías; el enlace abre el registro de menor corte. |
| Territorios insulares y Ceuta/Melilla | La distancia es geodésica; el radio puede cruzar mar. Se advierte en el texto de metodología. |
| Geolocalización denegada o sin soporte | Mensaje accesible (`aria-live`) y se sigue pudiendo buscar por texto. |
| Enlace compartido `/cerca?loc=…` | Se resuelve el id contra la tabla offline y se lanza la búsqueda; si el id no existe, error honesto. |

### 3.3 Móvil y escritorio

- **Móvil:** una columna; panel de búsqueda con controles a ancho completo; inputs a 16 px (evita zoom iOS, como el resto del proyecto); botones de radio/nivel con `flex-wrap`; tarjetas de centro con ofertas apiladas y accione en fila propia; mapa plegado tras «Ver mapa» (carga diferida).
- **Escritorio:** resultados en columna principal y panel lateral sticky (mapa + cobertura). Rejilla de búsqueda en 4 columnas para radio/nivel/familia.
- **Tema claro/oscuro:** tokens existentes (`bg-card`, `border-border`, `text-muted-foreground`, `--accent-strong`, `--warning`).

### 3.4 Accesibilidad

- Combobox con `role="combobox"`, `aria-expanded`, `aria-controls`, `aria-autocomplete="list"`, `aria-activedescendant`, listbox con `role="option"`/`aria-selected`, navegación con flechas, Enter, Escape y Tab; cierre al pulsar fuera.
- Radios y niveles con `ToggleGroup` (Radix, `aria-pressed`/`data-state`), etiquetas `aria-label` por botón.
- Estado de resultados en `role="status" aria-live="polite"`; errores en `role="alert"`; geolocalización en `aria-live="polite"`; `aria-busy` en la sección mientras carga.
- Mapa con `role="img"` y `aria-label` descriptivo; los puntos llevan `<title>`; la lista ordenada es la alternativa completa y el mapa no es imprescindible.
- Enlaces con texto visible y `aria-label` cuando añade contexto; `target="_blank"` con `rel="noopener noreferrer"`; foco visible (`focus-visible:ring`) en todos los controles; `prefers-reduced-motion` respetado (solo spinner estándar).

### 3.5 Textos clave

- Cabecera: «Centros cerca de mí» · «Introduce tu localidad o código postal y elige un radio de 10, 25, 50 o 100 km… aunque estén en otra comunidad autónoma».
- Privacidad: «Opcional. Solo para encontrar tu municipio; no guardamos tu posición».
- Tras GPS: «Ubicación aproximada: [municipio] ([provincia]). Usamos el centro del municipio; tu posición no se guarda».
- Aviso de precisión: «Ubicación aproximada (centro del municipio / entidad de población): la distancia es orientativa y no corresponde a la dirección exacta del centro».
- Metodología: distancia ortodrómica en línea recta; sin carreteras, transporte público, mar ni fronteras; escalas autonómicas originales.

## 4. Propuesta técnica (y cómo se ha implementado)

### 4.1 Modelo de datos

- **`CentroSchema`** (`src/types/fp.ts`): se añade `coordenadasPrecision?: "centro" | "municipio" | "entidad"`, opcional para no romper los JSON existentes. Las coordenadas exactas siguen viviendo en `data/ccaa/*.json` (Galicia).
- **Catálogo de ubicaciones `data/centros-geo.json`** (2.679 centros con ubicación; 254.687 B, ~249 KB): `{ v, generado, nota, fuentes, centros: [{ c, id, lat, lon, p, m }] }`, con `p` = precisión y `m` = código INE del municipio cuando aplica. Se separa de los 16 JSON de notas para no inflar los payloads por comunidad y para poder regenerarlo sin tocar las notas.
- **Tablas offline `data/geo/`**:
  - `municipios.json`: 8.131 filas `[codigoIne, nombreIne, provincia, ccaa, lat, lon, fuente, alias[]]`; 8.080 con coordenadas (7.598 GeoNames + 482 SCNE) y 51 sin coordenada; ~734 KB.
  - `cps.json`: 10.797 CP → `[codigosIne...]` (13.986 pares); ~220 KB.
  - `entidades.json`: 70 entidades de población usadas por los centros: `[geonameId, nombre, provincia, ccaa, lat, lon]`.
- **Índice de búsqueda `data/cerca-indice.json`** (generado en `prebuild`, ignorado por git, ~4,5 MB en servidor): centros con `c`, `id`, `n`, `l`, `p`, `lat`, `lon`, `pr`, `of[]` y ofertas agrupadas `{ id (registro representativo), ciclo, codigoCiclo, grado, familiaProfesional, modalidad, turno, curso, notaMin, notaMax, escalaMaxima, estado, vias }`; más `sinUbicacion` y `cobertura`. **Nunca se envía entero al cliente.**
- **Tipos** (`src/types/cerca.ts`): `RADIOS_KM`, `LocalidadCerca`, `OfertaCerca`, `CentroCerca`, `CoberturaCerca`, `RespuestaCerca`, `RespuestaLocalidades`.

### 4.2 Módulos y archivos

| Archivo | Papel |
| --- | --- |
| `scripts/build-geo-data.mjs` | Descarga/cachea GeoNames (CC BY 4.0), pares CP↔municipio del INE y completa municipios sin match con el geolocalizador del SCNE (caché `.cache/geo/scne-cache.json`). Genera `data/geo/municipios.json` y `cps.json`. |
| `scripts/build-centros-geo.mjs` | Cruza los centros de `data/ccaa/*.json` con municipios, entidades y alias; aplica correcciones documentadas de localidades; genera `data/centros-geo.json` y `data/geo/entidades.json`; informa de la cobertura. |
| `scripts/lib/alias-localidades.mjs` | Alias de localidades extraídos de `scripts/scrape-educaweb.mjs` (compartidos; el scraper ahora los importa). |
| `scripts/build-nearby-cache.ts` | `prebuild`: escribe `data/cerca-indice.json` (2.694 centros, 13.962 ofertas agrupadas, ~0,6 s). |
| `src/lib/geo-cerca.ts` | Haversine (`distanciaKm`), radios, redondeo, validación de coordenadas de España, formato de distancia, anillo geodésico (`circuloGeoJson`), `nombreNaturalIne`. Sin dependencias. |
| `src/lib/cerca.ts` | Lógica pura: `crearEntradaLocalidad`, `buscarLocalidades`, `localidadesMasCercanas`, `resolverLocalidad`, `construirIndiceCerca`, `consultarCerca` (radio, filtros, paginación, orden). |
| `src/data/localidades-repository.ts` | Carga perezosa y en caché de municipios/entidades/CP en servidor. Sin Zod ni datasets de notas. |
| `src/data/cerca-repository.ts` | Carga el índice precalculado si está vigente (compara `mtime` con `data/ccaa/*.json` y `data/centros-geo.json`) o lo reconstruye; `getGeoCentros`, `getComunidadesCerca`. |
| `src/app/api/localidades/route.ts` | `GET ?q=`, `?id=`, `?lat=&lon=`. Caché CDN 24 h para `q`/`id`; `private, no-store` para coordenadas; caché en memoria de 300 consultas. |
| `src/app/api/cerca/route.ts` | `GET ?loc=&radio=&grado=&familia=&q=&pagina=` o `?lat=&lon=&radio=`. 15 centros por página. Caché CDN 1 h si el origen es id público; privada si hay GPS. |
| `src/app/cerca/page.tsx` | Página estática (27.ª ruta prerrenderizada) con metadata, migas y `UrlParamsObserver`. |
| `src/components/cerca/CercaExplorer.tsx` | Isla cliente: estado, URL, localStorage, geolocalización, lista, paginación, panel de cobertura. |
| `src/components/cerca/LocalidadCombobox.tsx` | Combobox accesible con debounce (180 ms) y cancelación. |
| `src/components/cerca/MapaCerca.tsx` | Mapa SVG opcional (carga dinámica `ssr: false`): reencuadre con `crearProyeccionLocal` de `src/lib/geo.ts`, siluetas de comunidades, círculo, puntos y leyenda. |
| `src/lib/geo.ts` | Nuevas exportaciones `getFeaturesMapa` y `crearProyeccionLocal` (cónica conforme o mercator para Canarias/mezcla). |
| `src/components/home/HomeHero.tsx`, `HomeExplorer.tsx`, `src/components/layout/Footer.tsx` | Enlaces de entrada a `/cerca`. |
| `tests/cerca.test.ts` | 18 pruebas Vitest (ver §8). |
| `package.json`, `next.config.ts`, `.gitignore` | `prebuild` encadena búsqueda + cerca; `geo:build`; trazado de `data/geo`, `centros-geo.json` y `cerca-indice.json`; índice ignorado. |

### 4.3 Estado: URL y localStorage

- **URL** (compartible y recargable; `replaceState` sin navegación): `/cerca?loc=m-28079&radio=50&grado=superior&familia=Sanidad&q=enfermeria`. `loc` es un id estable (`m-<códigoIne>`, `cp-<cp>`, `e-<geonameId>`); **nunca** se escribe lat/lon del GPS. La página es estática: el estado se lee tras hidratar (mismo patrón que `CommunityExplorer`) y se escucha el evento `cortefp:urlparams`.
- **localStorage** (`cortefp:cerca-ultima-localidad`): solo la última localidad/CP elegido (id, nombre, provincia, coordenadas públicas del municipio). Se ofrece «Continuar con …» y «Olvidar». No se guarda la geolocalización.

### 4.4 Privacidad y geolocalización

- Por defecto no se pide permiso de ubicación; se busca por texto.
- «Usar mi ubicación» es una acción explícita; el navegador redondea a 3 decimales (~100 m) antes de enviar `lat`/`lon` a `/api/localidades`; el servidor redondea a 2 decimales (~1 km), resuelve el municipio más cercano y responde con **el centro del municipio**, no con la posición. La respuesta lleva `Cache-Control: private, no-store`; no hay registro de coordenadas ni de IP en el código.
- La URL resultante usa `loc=m-…` (municipio) y no revela la posición GPS.

### 4.5 Rendimiento y presupuesto JS

- `/cerca` es HTML estático; el chunk del explorador no importa `ccaa-metadata` (evita los 41 KB de siluetas) ni Zod (`fp-base` y `constants` son ligeros), ni d3-geo/topojson: `MapaCerca` se carga con `next/dynamic` (`ssr: false`) solo al pulsar «Ver mapa».
- `GET /api/cerca` devuelve 15 centros con sus ofertas: medición real en local con Madrid 10 km → **25.675 B de JSON** (68 ofertas, 140 centros en radio, 10 páginas); `grado=basico` 100 km → 13.751 B; ~15–56 ms por petición en caliente.
- `GET /api/localidades` responde 10–58 ms y ~0,1–1,5 KB; el índice de centros (4,5 MB servidor) se carga una vez por proceso y, si existe `cerca-indice.json` vigente, no revalida Zod en cada cold start. Cálculo por petición: 2.679 haversine (despreciable).
- No se envían los 24k registros ni los 2.694 centros con coordenadas al cliente: solo la página solicitada. El mapa usa los centros ya cargados.
- Dependencias nuevas: **ninguna**. d3-geo/topojson ya estaban; haversine y proyección local son código propio (~100 líneas).

## 5. Datos y fuentes necesarias

Consultas realizadas el **15/12/2026** (salvo que se indique otra fecha en la web). Las URLs son las verificadas durante el análisis.

| Dato | Fuente | Licencia / condiciones | Uso |
| --- | --- | --- | --- |
| Municipios INE (8.131) | Paquete `@doncicuto/es-municipalities` (devDependency ya existente), basado en la Relación de municipios y sus códigos del INE | Datos abiertos INE (atribución) | Esqueleto de `municipios.json` y códigos INE |
| Coordenadas de municipios y entidades | GeoNames `ES.zip` (https://download.geonames.org/export/dump/ES.zip) y `admin2Codes.txt` | CC BY 4.0 (atribución) | 7.598 municipios + 70 entidades; 97 centros con precisión `entidad` |
| Municipios sin match | Geolocalizador del Sistema Cartográfico Nacional (https://geolocalizador.idee.es/v1/search) | Servicio público del SCNE (consulta puntual, caché local) | 482 municipios; 51 sin coordenada |
| CP ↔ municipio | Callejero del Censo Electoral del INE (https://ine.es/prodyser/callejero), pares derivados en `regi-es/ds-codigos-postales-ine-es` (`data/codigos_postales_municipios.csv`) | Datos abiertos INE; derivado con atribución | 10.797 CP, 13.986 pares |
| Coordenadas exactas de centros | Xunta de Galicia · Buscador de centros de FP (https://www.edu.xunta.gal/fp/centros) vía `scripts/enrich-centros-web.ts` | Publicadas por la Xunta; atribución | 184 centros, 796 registros |
| Alternativa oficial para NGMEP | IGN · Nomenclátor Geográfico de Municipios y Entidades de Población, descarga 2026 CSV+MDB 9,59 MB (https://centrodedescargas.cnig.es/CentroDescargas/nomenclator-geografico-municipios-entidades-poblacion) | Compatible CC BY 4.0 (Orden FOM/2807/2015) | Sustituto recomendado de GeoNames/SCNE cuando se automatice la descarga; el formulario CNIG pide sesión/reCAPTCHA, por eso no se usó en esta iteración |
| Alternativa CartoCiudad | IGN CartoCiudad, GeoPackage por provincia y REST geocoder (https://centrodedescargas.cnig.es/CentroDescargas/cartociudad) | Licencia IGN compatible CC BY 4.0 | Calles, portales y CP con coordenadas; útil para pasar de centroide a portal |
| Política de Nominatim | https://operations.osmfoundation.org/policies/nominatim/ | Máximo 1 req/s global, User-Agent/Referer, atribución ODbL, **autocompletado y consultas sistemáticas prohibidos** | Motivo para **no** usar Nominatim en el cliente ni para geocodificación masiva |
| Enlaces de mapas | OpenStreetMap (`openstreetmap.org`) y Google Maps (`google.com/maps/dir`) | Enlaces salientes, sin incrustar ni consumir teselas | «Ver en OpenStreetMap» y «Cómo llegar» |

**Cómo verificar o ampliar los datos**

1. `npm run geo:build` regenera las tablas desde `.cache/geo/` (si falta, descarga GeoNames y el CSV de CP; el SCNE se consulta solo si quedan municipios sin coordenada y se cachea).
2. Para incorporar coordenadas exactas de centros de otras comunidades hay fuentes abiertas verificadas en el análisis, con coordenadas o geocodificación:
   - **Andalucía:** «Directorio de centros docentes no universitarios de Andalucía» (datos.gob.es, CSV 2024/2025 con coordenadas geográficas).
   - **Aragón:** «Educación y Cultura: información geográfica — Centros Educativos» (opendata.aragon.es, `resource_id=167`, CSV/GeoJSON con `latitud`/`longitud`, CP, web; CC BY 4.0).
   - **Castilla y León:** «Directorio de Centros Docentes» (datosabiertos.jcyl.es, CSV con `COORD. LONGITUD`, `COORD. LATITUD`, `C.POSTAL`, `WEB`; CC BY 4.0; también capa IDECYL).
   - **Comunidad Valenciana:** «Centros docentes de la Comunitat Valenciana» (dadesobertes.gva.es; CSV con `longitud`, `latitud`, `codigo_postal`, `url_es`; WFS del ICV).
   - **Cataluña:** «Directorio de centros docentes» (analisi.transparenciacatalunya.cat, CSV/GeoJSON; geocodificación EPSG 25831, habría que convertir a WGS84).
   - **Navarra:** «Centros educativos» (datosabiertos.navarra.es, curso 2026-2027, con `Latitud (Google Maps)`, `Longitud (Google Maps)`, `CP`, `URL`).
   - **Madrid:** «Centros escolares públicos» (datos.comunidad.madrid, CSV/JSON); comprobar si incluye coordenadas antes de usarlo.
   - **Extremadura:** «Centros educativos en Extremadura» (XLSX 2024-2025); sin notas cargadas, solo útil como catálogo.
   - **Galicia:** ya integrado (Xunta).
   - **Canarias, Baleares, Cantabria, Castilla-La Mancha, La Rioja, Murcia, Ceuta y Melilla:** localizar el catálogo o portal de datos abiertos equivalente y verificar columnas de coordenadas/CP antes de enlazarlo.
3. El emparejamiento con los centros existentes debe ser por **código oficial de centro** cuando exista (hoy solo 74 centros lo tienen) o por nombre normalizado + localidad + provincia con umbral de similitud y revisión de los ambiguos, guardando la fuente y fecha por centro. Mientras no se haga, las coordenadas de municipio/entidad se muestran como aproximadas.

**Sobre los datos de centros de la propuesta (referencia para la ampliación):** los catálogos oficiales permitirían añadir web, CP y coordenadas exactas del centro. No se han ingerido en esta iteración para no introducir emparejamientos dudosos sin revisión; el catálogo `data/centros-geo.json` está preparado para recibir `p: "centro"` con fuente por comunidad.

## 6. Riesgos y mitigaciones

| Riesgo | Mitigación implementada / propuesta |
| --- | --- |
| **Precisión orientativa:** distancias en línea recta (no por carretera), centroides de municipio para el 89 % de los centros y coordenadas de entidad para pedanías | Se etiqueta cada centro (`centro` / `municipio` / `entidad`), se avisa en la tarjeta y en la metodología, y se enlaza a OSM y a cómo llegar. No se presenta ninguna ubicación aproximada como dirección exacta. |
| **Privacidad:** geolocalización es dato personal | Búsqueda por texto por defecto; GPS opcional con consentimiento explícito del navegador; redondeo en cliente (3 decimales) y servidor (2); respuesta `private, no-store`; URL y localStorage solo con el municipio/CP; botón «Olvidar»; sin logs de coordenadas. |
| **Escalas autonómicas:** cortes de comunidades distintas no son comparables (10, 16, 17, 22, 26, 28, 70, 80, 90) | Se muestra siempre la escala original junto a la nota; nunca se ordena por nota entre comunidades; texto explicativo en resultados; «Ver ficha» lleva a la ficha con desglose por vías. |
| **Accesibilidad** | Combobox ARIA con teclado, listbox, `aria-live`, `aria-busy`, `role="alert"`, mapa con texto alternativo y lista como vía principal, foco visible, 16 px en móvil, contraste con tokens existentes. Auditoría axe pendiente en integración final (no hay navegador en este entorno). |
| **Cobertura incompleta:** 15 centros sin ubicación y 51 municipios sin coordenada | Se informa del total en cobertura y en estados vacíos; los centros sin ubicación no entran en el filtro; los municipios sin coordenada devuelven error honesto; el pipeline GeoJSON/SCNE es regenerable al mejorar fuentes. |
| **Dependencia de GeoNames (colaborativo)** | Solo se usa para coordenadas aproximadas de municipio/entidad, nunca para notas ni como verdad oficial; atribución CC BY 4.0 visible; se documenta el NGMEP del IGN como sustituto oficial. |
| **Rendimiento / cold start** | Índice precalculado en `prebuild` (~0,6 s), caché por proceso, caché CDN, paginación de 15 centros, mapa diferido, sin dependencias nuevas. |
| **CP compartido o atípico** | Se documenta que la coordenada del CP es la media de sus municipios y que puede haber códigos sin municipio INE asociado (1 fila descartada). |
| **Islas, mar y fronteras** | Aviso explícito de que el radio es geodésico; no se promete tiempo de viaje. |

## 7. Plan de implantación por fases y esfuerzo

Estimaciones orientativas (persona-día):

| Fase | Trabajo | Esfuerzo | Estado |
| --- | --- | --- | --- |
| 0. Datos | `build-geo-data.mjs` (municipios/CP/entidades), `build-centros-geo.mjs` (catálogo con precisión), alias compartidos, cobertura y revisión de casos sin match | 1,5–2 j | **Hecho**: 8.080/8.131 municipios, 10.797 CP, 2.679/2.694 centros con ubicación |
| 1. Lógica y API | `geo-cerca.ts`, `cerca.ts`, repositorios, `/api/localidades`, `/api/cerca`, caché y prebuild | 1–1,5 j | **Hecho** |
| 2. UI `/cerca` | Página estática, explorador, combobox, filtros, estados, URL/localStorage, geolocalización, enlaces en home/footer | 1,5–2 j | **Hecho** |
| 3. Mapa y pulido | Proyección local en `geo.ts`, `MapaCerca`, leyenda, carga diferida, textos de metodología | 0,5–1 j | **Hecho** |
| 4. Coordenadas exactas por CCAA | Ingesta de catálogos oficiales (Aragón, CyL, CV, Navarra, Andalucía, Cataluña…), emparejamiento por código oficial/nombre+localidad, revisión de ambiguos y actualización de `data/centros-geo.json` | 2–4 j | Pendiente (fuentes verificadas en §5) |
| 5. QA y auditoría | Pruebas con teclado/lector, axe-core (añadir `/cerca` a la auditoría), medición de bundle en CI, revisión de textos y de escalas | 0,5–1 j | Parcial: tests y build hechos; axe con navegador pendiente |

## 8. Criterios de aceptación y pruebas

### Criterios de aceptación (implementados)

1. `/cerca` es una ruta estática prerrenderizada y aparece en el build (27 páginas).
2. Se puede buscar por municipio, entidad o CP y elegir 10/25/50/100 km.
3. Los resultados están ordenados por distancia ascendente, todos dentro del radio y sin restringir comunidad.
4. La lista muestra centro, localidad/provincia/comunidad, distancia, precisión, ciclos, corte en escala original y enlace a ficha real.
5. La cobertura se declara: 184 exactos, 2.398 municipio, 97 entidad, 15 sin ubicación.
6. La URL refleja `loc`, `radio`, `grado`, `familia` y `q`; recargar o compartir reproduce la búsqueda.
7. La geolocalización es opcional, no guarda la posición y la respuesta con `lat`/`lon` es `private, no-store`.
8. `/api/cerca` no devuelve más que la página solicitada (15 centros); el índice global no se envía al cliente.
9. Sin dependencias nuevas; mapa cargado solo al pulsar «Ver mapa».

### Pruebas automatizadas (`tests/cerca.test.ts`, 18 pruebas)

- Haversine (Madrid–Barcelona ≈ 505 km, simetría, 1° latitud), radios válidos/por defecto, coordenadas España, formato de distancia, anillo geodésico de 73 puntos, nombres INE con coma invertida.
- Localidades: municipios (>7.800), CP (>9.000), todas con lat/lon finitas; Madrid (`m-28079`), Vitoria-Gasteiz (`m-01059`), A Coruña; CP 28001 y prefijo 2800; CP inexistente; acentos/mayúsculas; <2 caracteres y sin coincidencias; resolución por id; municipio más cercano a Madrid.
- Índice real: 2.694 centros; 2.679 con ubicación; 184 exactos (todos Galicia); 15 sin ubicación; 2.694 centros con ofertas; precisión válida; presencia de Madrid con precisión `municipio`.
- Consulta: radio 10 km en Madrid ordenado y dentro de radio; radio 50 incluye más; **cruce de comunidad** Alcalá de Henares 25 km → Madrid y Castilla-La Mancha; origen CP 28001; filtros de grado y familia; paginación y página fuera de rango; escalas originales (16 y 28 conviven en Madrid); integridad de `registroId` contra los registros reales de la comunidad; exclusión de centros sin coordenadas y aviso de 15.

### Verificación ejecutada (15/12/2026)

- `npm run typecheck`: **OK** (sin errores).
- `npm run lint`: **OK** (0 errores; 0 warnings tras limpiar los del script).
- `npm test`: **2 archivos, 54 pruebas aprobadas** (36 previas + 18 nuevas).
- `npx next build --webpack`: **OK**; 27 páginas estáticas (incluye `/cerca`), rutas dinámicas `/api/cerca` y `/api/localidades`.
- `npm run build` (Turbopack): **falla en este entorno por el junction `node_modules`** → `Error: Could not find the Next.js package (next/package.json)`; Turbopack no sigue el enlace a `C:\Users\tj14o\.t3\projects\hermanacarmen\node_modules` por estar fuera del workspace root. No es un fallo del código: con la instalación real de dependencias o `--webpack` compila. Evidencia: el prebuild sí se ejecuta y genera ambos índices.
- Pruebas HTTP en local (`next start -p 3210`): `/api/localidades?q=madrid` → 5 resultados, primero `m-28079 Madrid`; `?q=28001` → `cp-28001 CP 28001 · Madrid`; `?id=m-28079` → 1 resultado; `?lat=40.4168&lon=-3.7038` → `m-28079` con `private, no-store`; `/api/cerca?loc=m-28079&radio=10` → 200, 140 centros en radio, 15 mostrados, 10 páginas, 68 ofertas, 25.675 B, `public, s-maxage=3600…`; `radio=999` → normaliza a 25; `loc=no-existe` → 404 con mensaje; `lat/lon` → origen `geolocalizacion`, `private, no-store`; `/cerca` → 200, 54.031 B estáticos.
- No se pudo usar el navegador integrado (`[browser.not_attached]`): la comprobación visual, axe-core y la hidratación en navegador real quedan para la integración final.

## 9. Decisiones abiertas y alternativas descartadas

- **¿Centroide de municipio o coordenada exacta?** Se implementó el modelo de dos precisiones (`municipio`/`entidad` + `centro`). La ampliación a coordenadas exactas por comunidad queda como fase 4; requiere emparejamiento revisado y fuentes por CCAA (§5). No se inventaron coordenadas.
- **¿Nominatim en el cliente?** Descartado: su política prohíbe el autocompletado, limita a 1 req/s global y desaconseja consultas sistemáticas. Además acoplaría el sitio a un servicio donado y a la red del usuario.
- **¿Índice de centros en el cliente?** Descartado para el índice global: aunque 2.694 centros caben en ~54 KB gzip, obligaría a descargar los payloads de todas las comunidades del radio (hasta cientos de KB) o a un segundo índice de ofertas; el endpoint devuelve solo 15 centros (~25 KB) y pagina.
- **¿Mapa con Leaflet/MapLibre?** Descartado por presupuesto JS y por depender de teselas externas; se reutilizó d3-geo/TopoJSON con reencuadre local. Limitación asumida: el mapa local es esquemático (sin calles); para navegar se enlaza a OSM/Google Maps.
- **¿Tabla propia de CP con centroides calculados de direcciones?** Se usa CP → municipio(s) INE y la media de coordenadas de sus municipios. Para precisión de portal haría falta CartoCiudad o el NGMEP de entidades; queda como mejora.
- **¿Más radios o radio libre?** Se ciñó a 10/25/50/100 km (requisito); cualquier otro valor en la URL se normaliza a 25.
- **¿Ordenar por nota?** Descartado por defecto: mezclar escalas autonómicas (10/16/17/22/26/28/70/80/90) induce comparaciones falsas. Si se añade en el futuro, debe ser dentro de una misma convocatoria/escala o claramente etiquetado.
- **Dependencia `@doncicuto/es-municipalities`:** sigue siendo devDependency; los municipios generados viven en `data/geo/municipios.json`, por lo que el runtime no depende de ella.
- **Cableado con otras mejoras en paralelo:** no se enlazó «cerca de mí» con «Mi nota», «Mi lista» ni calendario para no depender de rutas que no existen en este worktree. Puntos naturales de integración futura: (a) filtro «que me dé la nota» usando `compararNotaConUsuario` en las ofertas de la lista; (b) botón «Añadir a mi lista» por oferta; (c) enlace desde la ficha de comunidad «Ver centros cerca de aquí» usando las coordenadas del centro si son exactas. El endpoint ya devuelve `registroId` y la escala original para facilitarlo.
- **Datos de ejemplo:** no se añadieron; todas las coordenadas y nombres provienen de fuentes reales citadas. Los 15 centros sin ubicación se muestran como ausentes del filtro, sin inventar ubicación.

## 10. Anexo: comandos útiles

```bash
npm run geo:build        # regenera data/geo/* y data/centros-geo.json desde .cache/geo (descarga fuentes si faltan)
npx tsx scripts/build-nearby-cache.ts   # regenera data/cerca-indice.json (también en prebuild)
npm run typecheck
npm run lint
npm test
npx next build --webpack # build en worktree con node_modules en junction (Turbopack no sigue el junction)
```
