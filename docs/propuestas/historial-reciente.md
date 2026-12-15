# «Consultas recientes» e «Historial reciente»

> **Estado:** propuesta **implementada y verificada** en la rama `t3/recent-consultation-history` (el hash de commit se indica en la entrega).
> **Fecha de análisis:** 2026-12-15. **Ámbito:** CorteFP (Next.js 16 App Router, React 19, TypeScript estricto, Tailwind v4, Vitest).
> **Fuentes externas:** no se ha consultado ninguna web ni normativa externa; todas las cifras y referencias salen del repositorio y de comprobaciones locales de solo lectura. No se han añadido dependencias.

---

## 1. Resumen ejecutivo y recomendación

CorteFP no tenía historial de ningún tipo: solo el comparador (`cortefp-compare-v1`) y el tema (`cortefp-theme`) usaban `localStorage`, y el buscador global guardaba en memoria una caché de resultados que se pierde al recargar. Se ha implementado un historial **estrictamente local, versionado y sin datos personales sensibles** con dos colecciones bajo la misma clave `cortefp-recent-v1`:

- **Consultas de entidades** (`items`): hasta **20 entradas** (máximo 10 ciclos y 10 centros), ordenadas por uso reciente, sin marcas de tiempo.
  - **Ciclo consultado:** llegar a `/comunidades/<id>?q=<código de ciclo>` (con `grado` opcional) desde catálogo, inicio, buscador, enlace directo o el propio historial, siempre que el `q` coincida exactamente con un código de ciclo y no sea ambiguo entre niveles.
  - **Centro consultado:** abrir la ficha lateral de un registro (`DetailSheet`) o llegar mediante `?q=` con el nombre exacto y no ambiguo de un centro. La identidad es el centro (comunidad + código de centro), de modo que cambiar de vía o de ciclo dentro de la ficha actualiza la entrada en vez de duplicarla; guarda el último `registroId` y un `q` de respaldo.
- **Búsquedas recientes** (`busquedas`): hasta **8 términos** escritos en el buscador global, guardados **solo cuando la persona abre un resultado** (no en cada pulsación ni al cerrar el buscador). Los términos se normalizan (espacios colapsados, máximo 80 caracteres, mínimo 2) y se deduplican por minúsculas en `es-ES`.
- **Nada de notas ni datos de cuenta:** no se persisten `nota`, `notaUsuario`, `usarNota`, DNI, correo, nombre ni URL arbitrarias. Los enlaces se reconstruyen a partir de campos validados. El historial no se envía al servidor.

**Dónde se muestra (recomendación adoptada):**

1. **Buscador global vacío** (`SearchDialog`): sustituye las sugerencias curadas «Prueba con» por dos grupos navegables con teclado, «Consultas recientes» (máx. 4) y «Búsquedas recientes» (máx. 5), cuando hay historial. Si el endpoint de sugerencias falla, las consultas locales siguen visibles con un aviso en línea y «Reintentar».
2. **Inicio:** franja compacta «Consultas recientes» bajo el héroe, máx. 4 elementos + «Ver todo», solo si hay historial y siempre tras hidratar (no ocupa espacio si está vacía).
3. **Página propia `/recientes`** (`noindex`, estática, enlazada desde la franja, el pie y la propia página): lista completa «Ciclos y centros» y «Búsquedas recientes», borrado individual, «Borrar historial» con «Deshacer» (5 s), interruptor «Guardar consultas recientes en este dispositivo» y texto de privacidad.
4. **No se muestra dentro de la ficha de comunidad ni en `DetailSheet`:** esas pantallas son origen de eventos, no superficies de historial; así no se añade ruido ni JS a las páginas de datos.

**Decisiones clave:**

- **No reutilizar la caché de `GlobalSearch` como historial persistente:** es memoria volátil, FIFO de 60 consultas, no exportable y con resultados completos pesados. Se persisten solo los términos y se reconstruyen resultados llamando a `/api/busqueda` (que ya cachea en CDN y en cliente).
- **Sin provider global:** un store externo mínimo + `useSyncExternalStore` evita añadir un provider a `AppProviders` y JS a páginas que no muestran historial. Solo importan el store quienes registran eventos y el hook quienes pintan historial.
- **Sin Zod en cliente:** validación manual ligera, siguiendo `CompareProvider` (`CompareProvider.tsx:29-33`) y el presupuesto JS del proyecto (`README.md:352`).
- **Sin nuevas dependencias.**

---

## 2. Estado actual relevante (análisis previo)

### 2.1. Rutas y modelo de navegación

- Rutas existentes antes del cambio: `/`, `/comunidades`, `/comunidades/[slug]` (19 SSG), `/ciclos`, `/fuentes`, `/comparar`, `/api/busqueda` (dinámico); 26 páginas estáticas/SSG según `README.md:341`. **No existía ni existe una ficha por ciclo ni una ficha por centro**: el detalle de una oferta es la hoja lateral de la comunidad (`DetailSheet`) y los ciclos del catálogo enlazan a la comunidad con filtros.
- `/comunidades/[slug]/page.tsx:50-74`: página estática que renderiza `CommunityHeader` + `CommunityExplorer` y monta `UrlParamsObserver` dentro de `Suspense`.
- `/api/busqueda/route.ts:84-110`: sin `q` devuelve sugerencias curadas; con `q` (recortado a 80 caracteres, línea 86) filtra el índice en servidor (máx. 40 resultados) y cachea en CDN. El índice tiene 5.880 destinos según el build local (`prebuild`: 5.880 destinos, 15 sugerencias).

### 2.2. `CommunityExplorer`: estado en URL y ficha lateral

- `CommunityExplorer.tsx` es cliente y mantiene filtros, orden, página y registro abierto en la URL. Al hidratar lee `window.location.search` y aplica parámetros (`aplicarParamsUrl`); también escucha el evento `cortefp:urlparams` que dispara `UrlParamsObserver` cuando el router cambia la query dentro de la misma ruta (`UrlParamsObserver.tsx:12-20`).
- La sincronización local → URL usa `window.history.replaceState` (no navegación). Parámetros soportados: `q`, `grado`, `familia`, `provincia`, `localidad`, `via`, `modalidad`, `turno`, `nota`, `sort`, `dir`, `pagina` y `registro`.
- `?registro=<id>` abre `DetailSheet` solo si el `id` existe entre los registros descomprimidos de la comunidad; si no existe, antes cerraba la ficha **sin ningún aviso** y la URL se reescribía sin `registro`. Los ids son `r-<fnv1a>` calculados con la clave funcional (`fp-utils.ts:51-69`), por lo que **pueden cambiar si cambian los datos** (nuevo curso, adjudicación, etc.).
- `DetailSheet` se carga con `next/dynamic` (`ssr: false`) al primer gesto sobre resultados y muestra la ficha, el desglose por vías (botones que llaman a `onSelectRegistro` sin cerrar la hoja) y el CTA del comparador.
- `ResultsTable` pagina de 10 en 10 y llama a `onOpen(registro)`; abrir una fila es el gesto que identifica una consulta de centro/registro.

### 2.3. Catálogo, inicio y buscador

- `CatalogoCiclos.tsx` filtra 224 ciclos por `q`, `grado`, `familia` y `con-notas`, sincroniza la URL con `replaceState` y escucha `cortefp:urlparams`. Cada ciclo con notas enlaza a `/comunidades/<comunidadPrincipal>?grado=<grado>&q=<consulta>` (donde `consulta` es el código de un registro, `repository.ts:700-712`). Los ciclos sin notas (34) enlazan a TodoFP o «Dónde estudiarlo» en pestaña nueva.
- `HomeExplorer.tsx` enlaza los ciclos destacados a `/comunidades/<comunidadPrincipal>?q=<codigoCiclo>` y las familias a `/?familia=<slug>#familias`.
- `GlobalSearch.tsx`:
  - `resultadosRef` es un `Map` en memoria con hasta 60 consultas normalizadas (`q.toLocaleLowerCase("es-ES")`), con expulsión FIFO y valores `{ items, total }` (`GlobalSearch.tsx:71-74`, `:122-145`). **No se persiste, no se expone y no guarda fechas.**
  - `openSearch(initialQuery)` permite abrir el buscador con un texto ya escrito; es la pieza que hace viable un chip de «búsqueda reciente» (`GlobalSearch.tsx:162-174`).
  - `SearchDialog` se carga con `next/dynamic(..., { ssr: false })` (`GlobalSearch.tsx:16-19`), así que su JS solo se descarga al abrir o precargar el buscador; el input vacío muestra sugerencias curadas del servidor y chips estáticos «Prueba con».
- El índice de búsqueda (`repository.ts:404-555`) genera `href` distintos según tipo:
  - `ciclo` con notas → `/comunidades/<id>?q=<codigoCiclo>` (línea 504);
  - `centro` → `/comunidades/<id>?q=<nombre del centro>` (línea 518);
  - `localidad` → `/comunidades/<id>?localidad=<localidad>` (línea 531);
  - `ciclo` oficial sin notas → `/ciclos?q=<nombreCorto>#catalogo` (línea 548);
  - `comunidad` → `/comunidades/<id>` (línea 421); `familia` → `/?familia=<slug>#familias` (línea 433).

### 2.4. Patrón de persistencia existente y presupuesto JS

- `CompareProvider.tsx`: clave `cortefp-compare-v1` (línea 23), validación manual sin Zod (líneas 29-70), lectura tolerante a errores (líneas 87-130), hidratación con `useEffect` (líneas 132-155), aviso con «Deshacer» de 5 s (líneas 164-168, 201-208). Está montado globalmente en `AppProviders.tsx:34-51` y el dock se importa solo si hay elementos (líneas 17-31).
- `ThemeProvider.tsx` usa `cortefp-theme` y un script inline previo a la hidratación para evitar destello (líneas 24-28).
- `README.md:341-353` y `DESIGN.md:129-135` documentan las reglas de rendimiento: páginas estáticas, sin Zod en cliente, Motion limitado, `DetailSheet` diferido, `PrefetchLink` solo al interactuar y presupuesto de navegación.

### 2.5. Hallazgos de datos que condicionan el diseño

Comprobaciones de solo lectura sobre los 23.974 registros y el catálogo local (2026-12-15):

- **Colisiones de código de ciclo entre niveles:** en Aragón y La Rioja el código `EDU-6219FE3` corresponde a «Carpintería y Mueble» de Grado Medio y también de Grado Básico. La identidad de un ciclo en el historial **debe incluir el grado**; si el `q` de la URL no concreta grado y hay colisión, no se registra entidad (se evita inventar el nivel).
- **Nombres de centro repetidos:** dentro de una misma comunidad hay centros con el mismo nombre normalizado y distinto `codigoCentro` (p. ej. Andalucía 23 casos, Cataluña 12, Madrid 7). El índice de búsqueda ya emite un ítem por cada código con el mismo nombre y el mismo `href` `?q=<nombre>`; por eso el historial solo registra un centro por nombre si el código es único; si no, no adivina.
- **Cobertura de enlaces reales** (script de solo lectura con `getSearchIndex()`, `getCatalogoCiclos()` y `detectarConsultaDesdeUrl`):
  - catálogo: **190/190** ciclos con notas y `consulta` resuelven a una entrada de ciclo;
  - buscador, tipo `ciclo`: **1.978** ítems resuelven; **2** son la colisión de nivel citada y **34** son ciclos oficiales sin notas que enlazan a `/ciclos` (no se registran como ciclo consultado; si se abren desde el buscador, sí queda el término de búsqueda);
  - buscador, tipo `centro`: **2.561** ítems resuelven a centro por nombre único; **133** (≈4,9 %) son nombres ambiguos con varios códigos y no se registran como entidad (el término de búsqueda sí se guarda si se abrió desde el buscador).

---

## 3. Propuesta funcional (implementada)

### 3.1. Qué se guarda y qué no

| Evento | Cuándo se registra | Clave de deduplicación | Campos que se guardan |
| --- | --- | --- | --- |
| Ciclo consultado | Al hidratar o recibir una navegación externa del router en `CommunityExplorer` con `?q=` que coincide exactamente con un código de ciclo (con `grado` si existe); o al llegar desde catálogo, inicio, buscador o enlace directo | `ciclo:<comunidad>:<grado>:<código normalizado>` | `titulo`, `grado`, `familia`, `comunidadId`, `comunidadNombre`, `codigoCiclo` |
| Centro consultado (ficha) | Al abrir una fila (`abrirDetalle`) o cambiar de registro dentro de `DetailSheet` (`seleccionarEnDetalle`); también al llegar con `?registro=` válido | `centro:<comunidad>:<código de centro normalizado>` | `titulo` (centro), `comunidadId`, `comunidadNombre`, `codigoCentro`, `localidad` y, si hay ficha, `registroId`, `cicloNombre`, `grado`, `codigoCiclo` |
| Centro consultado (filtro) | Al llegar con `?q=` igual al nombre normalizado de un centro con **un único** `codigoCentro` en la comunidad | igual que centro | igual que centro, sin campos de registro |
| Búsqueda reciente | En `SearchDialog`, al seleccionar un resultado (clic o Enter); nunca al teclear ni al cerrar sin abrir resultado | `clave` = consulta limpia en minúsculas `es-ES` | `consulta` (texto visible limpio, 2–80 caracteres), `clave` |

**No se guarda:** visitas genéricas a `/comunidades/<slug>` sin filtro, selección de familias o localidades, filtros manuales del catálogo, términos de búsqueda que no abren un resultado, ciclos oficiales sin notas, ni la nota del usuario. Tampoco se guardan fechas: el orden del array expresa la recencia y se reduce la huella de datos.

**Prioridad cuando una URL trae varios parámetros:** un `?registro=` válido gana y solo registra el centro (no reordena también el ciclo del `q` de respaldo). Si el registro ya no existe, se usa el `q` de respaldo para registrar el ciclo y se muestra un aviso honesto. Si no hay coincidencia exacta, no se registra nada.

### 3.2. Límites, deduplicación y orden

- Máximo **20 entradas** de entidades: **10 ciclos** y **10 centros**; máximo **8 búsquedas**. Constantes en `recent-history.ts:14-18`.
- Al repetir una consulta se elimina la anterior y se inserta al principio (move-to-front), refrescando los textos y el contexto de registro. No hay duplicados.
- Dos ciclos con el mismo código en grados distintos son entradas distintas; dos registros del mismo centro en ciclos o vías distintas son **una sola entrada de centro** que apunta al último registro abierto.
- Las búsquedas se deduplican por `clave` (sin distinguir mayúsculas); se conserva la grafía de la última búsqueda. «enfermería» y «enfermeria» son claves distintas porque la clave no quita tildes, igual que la caché del servidor.
- Tamaño típico del JSON guardado: ~250–300 bytes con 1 ciclo; el máximo teórico (20 entradas + 8 búsquedas) ronda los 8–12 KB, muy lejos de la cuota de `localStorage` (orden de MB). No se ha medido el máximo exacto con datos reales; el diseño de límites lo acota.

### 3.3. Flujos de uso

1. **Consultar un ciclo desde el catálogo o el inicio.** Al pulsar «Ver notas en…» se navega a `/comunidades/<id>?grado=…&q=<código>`. Al hidratar, `CommunityExplorer` detecta el código y guarda el ciclo. Volver a pulsarlo desde el historial lleva al mismo filtro (con `grado` incluido para no mezclar escalas autonómicas).
2. **Abrir la ficha de un centro.** Al pulsar una fila de resultados se abre `DetailSheet` y se guarda el centro con `registroId`. El enlace del historial es `/comunidades/<id>?registro=<id>&q=<código>&grado=<grado>`: si el registro existe, abre la hoja sobre la tabla filtrada por su ciclo; si el registro desapareció tras actualizar datos, la URL conserva el filtro del ciclo, se muestra el aviso y se registra el ciclo como consulta de respaldo.
3. **Buscar.** En el buscador global se escribe un término; al abrir un resultado se guarda el término y, al llegar al destino, la entidad correspondiente (si es un ciclo o centro reconocible). Si el término era una comunidad, familia o localidad, solo se guarda como búsqueda reciente.
4. **Buscador vacío.** Si hay historial, se muestran primero «Consultas recientes» (hasta 4 ciclos/centros, con icono y subtítulo) y después «Búsquedas recientes» (hasta 5). Seleccionar una entidad navega a su enlace; seleccionar una búsqueda rellena el campo y relanza la búsqueda. Si no hay historial, se mantiene la experiencia anterior con «Prueba con» y las sugerencias curadas. Si el servicio de sugerencias falla pero hay historial local, las consultas recientes siguen disponibles y el error se muestra en una franja con «Reintentar».
5. **Inicio.** Si hay historial activo con entidades, aparece bajo el héroe una franja de una línea con hasta 4 consultas (título + subtítulo) y «Ver todo» → `/recientes`. Sin historial no se renderiza nada.
6. **Gestionar en `/recientes`.** Lista completa por secciones, botón de quitar por fila (con `aria-label` descriptivo), «Borrar historial», aviso con «Deshacer» de 5 s tras quitar o borrar (restauración en memoria; el borrado ya se ha escrito en `localStorage`), interruptor para desactivar el guardado (borra el historial actual y recuerda la preferencia) y reactivación posterior.
7. **Otra pestaña.** El store escucha el evento `storage` y refresca las vistas suscritas cuando cambia la clave en otra pestaña.

### 3.4. Casos límite

- **Registro obsoleto:** aviso visible con `role="status"` («El registro que tenías guardado ya no está disponible. Te mostramos los resultados de la búsqueda.») y filtro de respaldo si `q` está presente; si no, mensaje que pide buscar de nuevo. Se limpia al cerrar el aviso, cambiar filtros o abrir otra ficha. Antes el caso pasaba desapercibido.
- **Código de ciclo ambiguo entre niveles:** no se registra el ciclo si la URL no trae `grado`; la tabla sigue mostrando los registros que coincidan.
- **Centro homónimo con varios códigos:** no se registra entidad por nombre; el usuario puede abrir una ficha concreta para que quede el centro correcto.
- **JSON corrupto, versión desconocida o entrada manipulada:** el historial se lee como vacío o se filtran las entradas inválidas; nunca rompe la página. Una versión futura desconocida no se borra al leer; si se escribe después, se sobrescribe con el formato v1.
- **`localStorage` bloqueado, cuota llena o modo privado estricto:** las escrituras/lecturas están en `try/catch`; si falla la persistencia, el historial sigue funcionando en memoria durante la sesión sin lanzar errores.
- **Historial desactivado:** las acciones de registro son no-op y se conserva `activo: false` en almacenamiento para no volver a guardar hasta reactivar.
- **Nota del usuario en la URL:** aunque la URL tenga `nota=9.4`, el historial solo guarda los campos tipados; ni el JSON ni los enlaces construidos contienen `nota`.
- **Enlaces manipulados:** nunca se guarda un `href`; se reconstruye con `encodeURIComponent` a partir de `comunidadId`, códigos y grado validados.

### 3.5. Móvil y escritorio

- **Inicio:** en móvil la franja es una fila compacta con scroll horizontal sin barra (`no-scrollbar`), cada enlace con área táctil de al menos 40 px de alto y texto truncado a una línea; en `sm+` los elementos pueden envolver. El botón «Ver todo» queda siempre visible a la derecha/abajo.
- **Buscador:** en móvil el diálogo ya ocupa pantalla completa; los grupos recientes reutilizan `CommandItem` (44 px de alto efectivo por `py-2` + texto) y la navegación con flechas/Enter de `cmdk`.
- **`/recientes`:** filas de una columna; en móvil el botón de quitar es de 44×44 px (`size-11 sm:size-10`) y el enlace de la fila ocupa el resto con `min-h-[56px]`; en escritorio el contenido se limita a 920 px para mantener la lectura.
- **`/recientes` en SSR:** muestra un esqueleto con `aria-busy` mientras hidrata, no un estado vacío falso; después aparece el contenido real o el estado vacío/desactivado.
- **El resto de páginas** no cambia su layout salvo el enlace del pie.

### 3.6. Accesibilidad

- Enlaces y botones nativos con foco visible (`focus-visible:ring-2`), sin `div` clicables.
- Franja de inicio: `<section aria-labelledby>` con `h2` real; lista `<ul>`; cada enlace tiene nombre accesible formado por título + subtítulo visible.
- Buscador: grupos `cmdk` con encabezados; las entradas recientes usan el mismo `ItemResultado` con icono `aria-hidden`; las búsquedas recientes llevan texto visible «Volver a buscar»; el estado `sr-only` anuncia el número de consultas recientes; el aviso de error en línea conserva «Reintentar».
- `/recientes`: secciones con `aria-labelledby`, iconos decorativos con `aria-hidden`, prefijo `sr-only` «Ciclo: »/«Centro: » en el título del enlace, botones de quitar con `aria-label` que incluye el nombre («Quitar X de consultas recientes»), aviso de cambio con `role="status"` y `aria-live="polite"`, interruptor con `role="switch"`, `aria-checked` y `aria-labelledby` enlazado a su texto, tamaño táctil ≥ 44 px en móvil, y esqueleto de carga con `role="status"` + `aria-busy`.
- El aviso de registro obsoleto en la comunidad usa `role="status"` y botón de cierre con `aria-label="Cerrar aviso"`.

### 3.7. Textos principales

- Título de sección/página: «Consultas recientes»; subtítulo de página: «Recupera los últimos ciclos, centros y búsquedas que has abierto. Se guardan solo en este navegador y no se envían a nuestros servidores; si compartes el dispositivo, cualquiera que use este navegador podrá verlos. Puedes borrarlos cuando quieras.»
- Grupos del buscador: «Consultas recientes», «Búsquedas recientes»; acción de búsqueda: «Volver a buscar»; error: «No se pudieron cargar las sugerencias.»
- Inicio: «Consultas recientes», «Ver todo».
- `/recientes`: «Ciclos y centros», «Búsquedas recientes», «Borrar historial», «Historial borrado», «Consulta quitada», «Búsqueda quitada», «Deshacer», «Aún no hay consultas recientes», «Cuando abras un ciclo o la ficha de un centro, aparecerá aquí para volver en un toque. No guardamos tu nota ni datos de tu cuenta.», «Las consultas recientes están desactivadas», «Activar consultas recientes», «Guardar consultas recientes en este dispositivo» y la nota de límites/privacidad.
- Aviso de registro obsoleto: «El registro que tenías guardado ya no está disponible. Te mostramos los resultados de la búsqueda.» / «…Prueba a buscar de nuevo el ciclo o el centro.»
- Sin mayúsculas forzadas ni «kickers», en línea con `DESIGN.md:30-31`.

---

## 4. Propuesta técnica (implementada)

### 4.1. Modelo de datos (`cortefp-recent-v1`)

```ts
// src/lib/recent-history.ts
export interface HistorialReciente {
  v: 1;
  activo: boolean;            // false ⇒ items y busquedas vacíos
  items: EntradaHistorial[];  // máx. 20 (10 ciclo + 10 centro), más reciente primero
  busquedas: BusquedaReciente[]; // máx. 8, más reciente primero
}

export interface EntradaCiclo {
  tipo: "ciclo";
  id: string;                 // ciclo:<comunidadId>:<grado>:<normalizarCodigo(codigoCiclo)>
  titulo: string;             // nombre del ciclo (máx. 200)
  grado: "basico" | "medio" | "superior" | "especializacion";
  familia: string;            // máx. 80 (informativo)
  comunidadId: ComunidadId;   // 19 ids de fp-base.ts
  comunidadNombre: string;    // máx. 80
  codigoCiclo: string;        // máx. 24; p. ej. IFC303 o EDU-7A4AA58
}

export interface EntradaCentro {
  tipo: "centro";
  id: string;                 // centro:<comunidadId>:<normalizarCodigo(codigoCentro)>
  titulo: string;             // nombre del centro (máx. 180)
  comunidadId: ComunidadId;
  comunidadNombre: string;
  codigoCentro: string;       // máx. 24
  localidad: string;          // máx. 120
  registroId?: string;        // último r-… abierto (máx. 64)
  cicloNombre?: string;       // máx. 200
  grado?: Grado;
  codigoCiclo?: string;       // máx. 24
}

export interface BusquedaReciente {
  consulta: string;           // 2–80 caracteres, espacios colapsados
  clave: string;              // consulta.toLocaleLowerCase("es-ES")
}
```

- No se guardan `href` ni fechas. Las entradas se reconstruyen al validar (`validarEntrada`), por lo que cualquier campo extra (incluida `nota`) se descarta al leer y al guardar.
- El token `id` no se acepta del almacenamiento: se recalcula a partir de los campos validados; así una manipulación de `id` no puede duplicar ni colisionar entradas.
- `normalizarCodigo` (`recent-history.ts:115-122`) replica la normalización de `normalizarTexto` de `fp-utils` (sin tildes, minúsculas, no alfanumérico → espacio) para que la detección coincida exactamente con el filtro `q` de `CommunityExplorer` y con `textoBusqueda` (`fp-utils.ts`).

### 4.2. Módulos y archivos

| Archivo | Responsabilidad |
| --- | --- |
| `src/lib/recent-history.ts` (nuevo) | Módulo puro: constantes, tipos, constructores validados, normalización/lectura/escritura con almacén inyectable, reducers (`agregarEntrada`, `agregarBusqueda`, `quitar…`, `vaciarConsultas`, `cambiarActivo`), constructores de `href` y `detectarConsultaDesdeUrl`. Sin `window` a nivel de módulo, sin React y sin Zod. |
| `src/lib/recent-history-store.ts` (nuevo) | Store externo de navegador: caché de snapshot, `suscribirHistorial` (con listener `storage` único), `obtenerHistorial`/`obtenerHistorialServidor`, y acciones `registrarCiclo`, `registrarCentroDesdeRegistro`, `registrarCentroDesdeFiltro`, `registrarBusqueda`, `borrarEntrada`, `borrarBusqueda`, `vaciarHistorial`, `establecerHistorialActivo`, `restaurarHistorial`. Persiste con `guardarHistorial` en cada cambio. |
| `src/hooks/use-recent-history.ts` (nuevo) | Hook `"use client"` con `useSyncExternalStore` para el historial y para el flag `hidratado` (snapshot servidor `false`). Expone `historial`, `items`, `busquedas`, `activo`, `hidratado` y acciones estables. Sin provider. |
| `src/components/home/RecentConsultations.tsx` (nuevo) | Franja de inicio (máx. 4 + «Ver todo»). Devuelve `null` si no está hidratado, desactivado o vacío. |
| `src/components/history/RecentHistoryManager.tsx` (nuevo) | UI completa de `/recientes`: esqueleto, desactivado, vacío, listas, quitar, borrar con «Deshacer» 5 s, interruptor y textos de privacidad. |
| `src/app/recientes/page.tsx` (nuevo) | Página estática con migas, título, descripción, `robots: { index: false, follow: true }` y `RecentHistoryManager`. |
| `src/components/fp/CommunityExplorer.tsx` (modificado) | `registrarConsultaDesdeParams` (líneas 187-211), llamada desde `aplicarParamsUrl` (213-241); registro en `abrirDetalle` (399-409) y `seleccionarEnDetalle` (411-418); aviso de registro obsoleto (455-473) y limpieza del aviso en cambios de filtro/reset. |
| `src/components/search/SearchDialog.tsx` (modificado) | `useRecentHistory` (169), `registrarBusqueda(query)` al seleccionar resultado (171-178), lógica de recencia/error/carga (191-208), grupos «Consultas recientes» y «Búsquedas recientes» dentro de `CommandList` (389-419), «Prueba con» solo sin historial (318-322), estado sr-only y error en línea adaptados. |
| `src/app/page.tsx` (modificado) | Monta `<RecentConsultations />` entre `HomeHero` y el observador de URL (línea 63). |
| `src/components/layout/Footer.tsx` (modificado) | Enlace «Consultas recientes» → `/recientes` en «Explorar» (líneas 62-70). |
| `tests/recent-history.test.ts` (nuevo, 33 tests) | Pruebas de normalización, límites, deduplicación, creación de entradas, enlaces, detección desde URL, persistencia y descarte de campos ajenos. |

**No modificados:** `AppProviders.tsx`, `GlobalSearch.tsx`, `CompareProvider.tsx`, `DetailSheet.tsx`, `CatalogoCiclos.tsx`, `HomeExplorer.tsx`, `ResultsTable.tsx`, `repository.ts`, `next.config.ts`, `package.json`, datos y scripts. No se añadió ninguna dependencia.

### 4.3. Persistencia, versionado y validación

- Clave `cortefp-recent-v1` y `v: 1` (`recent-history.ts:11-12`).
- **Lectura** (`leerHistorial`, 392-403): `getItem` + `JSON.parse` en `try/catch`; si falta, está corrupto o `v !== 1`, devuelve `crearHistorialVacio()` sin lanzar. No borra una versión futura desconocida.
- **Normalización** (`normalizarHistorial`, 367-384): exige objeto, `v === 1`; si `activo` es `false`, devuelve colecciones vacías; filtra entradas con `validarEntrada`; deduplica por `id`; aplica topes por tipo y totales; valida y deduplica búsquedas. Cualquier campo extra o manipulado se descarta.
- **Escritura** (`guardarHistorial`, 406-416): normaliza y serializa; `false` si no hay almacén o falla la cuota; el store mantiene el estado en memoria aunque falle la persistencia.
- **Reducers puros** (`agregarEntrada` 419-429, `agregarBusqueda` 431-447, `quitar…` 449-459, `vaciarConsultas` 461-464, `cambiarActivo` 466-473): devuelven la misma referencia si no hay cambio; el store no emite ni escribe en ese caso.
- Sin Zod en cliente: los únicos imports de runtime son `GRADO_LABEL` (constantes) y `COMUNIDAD_IDS`/`GRADOS` de `fp-base.ts`, que ya usa el cliente y no arrastra esquemas.

### 4.4. URL como estado y enlaces directos

- El historial **no sustituye** la URL: sigue siendo la fuente de verdad de filtros, orden, página y registro. El historial solo guarda descriptores mínimos y reconstruye enlaces.
- `construirHrefCiclo` (`recent-history.ts:475-479`): `/comunidades/<id>?q=<codigoCiclo>&grado=<grado>`.
- `construirHrefCentro` (`recent-history.ts:481-496`): con registro → `/comunidades/<id>?registro=<registroId>&q=<codigoCiclo>&grado=<grado>`; sin registro → `/comunidades/<id>?q=<nombreCentro>`.
- Al llegar a la comunidad, `CommunityExplorer` aplica los parámetros tras hidratar igual que cualquier enlace compartido; el `q` y `grado` de respaldo hacen que un registro desaparecido siga mostrando el ciclo filtrado. El aviso de registro obsoleto se añade en la zona superior de resultados y se limpia al interactuar.
- **Mismo origen, sin navegación al registrar:** los eventos de URL se procesan solo en la hidratación inicial y en `cortefp:urlparams` (cambios del router); los cambios locales de filtros usan `replaceState` y no disparan el evento. `registrarConsultaDesdeParams` no se llama desde `onChangeFiltros` ni desde el efecto de sincronización de URL.
- **Ida y vuelta:** abrir un enlace del historial vuelve a registrar esa misma consulta (move-to-front), sin duplicar; un enlace de centro con registro válido no reordena además el ciclo.

### 4.5. Hidratación SSR sin parpadeo

- `useRecentHistory` usa `useSyncExternalStore` con `getServerSnapshot` constante (`HISTORIAL_SERVIDOR`, activo y vacío) y `hidratado` con snapshot servidor `false`. En SSR y en la primera pasada de hidratación el HTML coincide; React actualiza después con el estado real. No hay avisos de hidratación (comprobado en E2E con consola limpia).
- **Inicio:** `RecentConsultations` devuelve `null` mientras `!hidratado` o si no hay entradas; no hay flash de estado vacío ni HTML distinto en servidor.
- **Buscador:** `SearchDialog` se carga con `ssr: false`; al montarse en cliente ya lee el snapshot real. Mientras no está hidratado no muestra recientes y mantiene la experiencia curada.
- **`/recientes`:** mientras `!hidratado` pinta un esqueleto (`aria-busy`) en vez del estado vacío; después muestra el contenido real. No hay parpadeo de «Aún no hay consultas» en quien sí tiene historial.
- El estado vacío de la página es honesto y solo aparece cuando `hidratado === true` y no hay elementos.

### 4.6. Rendimiento y presupuesto JS

- **Sin provider global:** `AppProviders` no cambia; las páginas que no muestran historial (`/fuentes`, `/comunidades`, `/comparar`, fichas de comunidad que no registran) no descargan el hook ni la UI de historial. El pie solo añade un `<a>` estático.
- **Registro mínimo:** `CommunityExplorer` (ya cliente) importa `detectarConsultaDesdeUrl` y tres funciones de registro; `SearchDialog` (chunk diferido con `ssr: false`, ya carga `cmdk`/Radix) importa el hook y `registrarBusqueda`. Nada de Zod, Motion, Glisse nuevo ni librerías de fechas.
- **Inicio:** `RecentConsultations` añade un componente cliente pequeño; no importa `DetailSheet`, `SearchDialog` ni datos de comunidad. La franja no se renderiza si no hay historial.
- **`/recientes`:** nueva página estática; su JS es el del manager + hook + store; no usa Motion ni Glisse. Se prerrenderiza (27 páginas estáticas/SSG en el build, antes 26).
- **Caché del buscador intacta:** `resultadosRef` sigue siendo memoria de 60 consultas; las búsquedas recientes se reejecutan con `openSearch(consulta)` y se benefician de la caché de CDN (`s-maxage` de `/api/busqueda`) y de la caché en memoria si la consulta sigue viva.
- **Presupuesto:** no se ha ejecutado un analizador de bundles ni Lighthouse en este entorno; el build de Next no imprime tamaños por ruta con la configuración actual. Queda como verificación de integración medir el delta con el `build-manifest`/analizador y confirmar que el chunk de historial es de pocos KB (estimación de diseño: ~2–4 KB gzip; **no medida**, no debe citarse como cifra real).
- La carga síncrona en `localStorage` al abrir el buscador o al registrar un clic es de un JSON de pocos KB; no se usa en el camino crítico de render de tablas ni en el filtrado.

### 4.7. Privacidad y borrado

- **Solo local:** no hay `fetch`, ni cookies, ni sincronización, ni cuentas. Los términos de búsqueda ya viajan a `/api/busqueda` al buscar (comportamiento previo); el historial no añade tráfico ni almacenamiento servidor.
- **Minimización:** sin fechas, sin notas, sin datos de cuenta, sin URL arbitrarias; solo descriptores visibles de ciclos/centros y términos de búsqueda abiertos.
- **Control:** borrado por elemento, borrado total con «Deshacer» de 5 s, interruptor para desactivar (borra y deja de guardar) y texto explicativo en `/recientes`.
- **Límite honesto:** si se comparte dispositivo o navegador, otra persona con acceso al perfil puede ver el historial local; se indica en la entradilla de `/recientes` («si compartes el dispositivo, cualquiera que use este navegador podrá verlos») y se recomienda borrar en equipos compartidos. No se pretende que sea una caja fuerte cifrada.
- **Términos de búsqueda:** al ser texto libre, podrían contener datos que la persona escriba (p. ej. un nombre); por eso solo se guardan al abrir un resultado, se limitan a 80 caracteres y se pueden borrar o desactivar.

---

## 5. Datos y fuentes necesarios

- **No se requieren datos externos nuevos** para esta mejora. Todo sale de los datos ya validados (`data/ccaa/*.json`, `data/catalogo-ciclos.json`) y de `src/data/repository.ts`.
- Cifras de contexto del repositorio (`README.md:5`, `:192-212`, `:338-353`): 23.974 registros de 16 comunidades, 224 ciclos oficiales (190 con notas, 34 sin notas), 19 territorios, índice de búsqueda de 5.880 destinos.
- **Datos que no existen y no se inventan:** no hay página de detalle de ciclo ni de centro, no hay identificadores de usuario ni fechas de consulta; el historial no muestra «hace X días» ni datos de demanda. La frescura depende de los JSON y del `prebuild`; si un registro desaparece, se aplica el fallback descrito.
- **Fuentes consultadas:** únicamente código, datos y documentación del worktree (`README.md`, `DESIGN.md`, `src/`, `tests/`, `data/`). No se navegó a fuentes oficiales externas porque la mejora no introduce cifras ni normativa nueva. Fecha de consulta local: **2026-12-15**.
- **Reproducir la cobertura de enlaces** (solo lectura, sin escribir archivos): ejecutar con `npx tsx -e` un script que recorra `getSearchIndex()`, `getCatalogoCiclos()` y `getRegistrosComunidad()`, parsee `href` y llame a `detectarConsultaDesdeUrl`. Resultados el 2026-12-15: 190/190 catálogo; 1.978 ciclos de búsqueda resueltos, 2 ambiguos y 34 sin notas; 2.561 centros resueltos y 133 ambiguos por homonimia.

---

## 6. Riesgos y mitigaciones

| Riesgo | Impacto | Mitigación implementada / pendiente |
| --- | --- | --- |
| **Precisión orientativa y cambios de datos** | Un enlace guardado puede quedar obsoleto si cambia el curso, la adjudicación o el código; las notas son orientativas | Enlaces con `q`+`grado` de respaldo y aviso de registro obsoleto; el historial no muestra notas ni comparaciones, por lo que no puede presentar una cifra vieja como vigente. Los textos de la app siguen recordando que la información vinculante es la oficial. |
| **Registros que desaparecen** | `?registro=` antiguo no abre la ficha | `construirHrefCentro` incluye `q` y `grado`; si el registro falta, `detectarConsultaDesdeUrl` registra el ciclo y `CommunityExplorer` muestra aviso con `role="status"`; se limpia al interactuar. |
| **Colisiones de código o nombres** | Duplicados o entidad equivocada | El id de ciclo incluye grado; si el código es ambiguo sin grado no se registra. Para centros por nombre se exige un único `codigoCentro`; si hay homónimos no se adivina (133 ítems de búsqueda; se puede abrir una ficha para registrar el centro correcto). |
| **Privacidad en dispositivo compartido** | Otra persona ve ciclos, centros o búsquedas | Solo local, sin fechas ni notas, texto de privacidad, borrado individual/total con confirmación implícita y «Deshacer» 5 s, interruptor para desactivar y borrar. Riesgo residual documentado; no hay cifrado ni PIN (fuera de alcance). |
| **Términos de búsqueda con datos personales** | La persona escribe algo sensible y lo guarda sin querer | Solo se guarda al abrir un resultado (no al teclear), 2–80 caracteres, sin campos adicionales; se puede quitar o desactivar. Alternativa opt-in descartada por fricción; decisión abierta si producto lo prefiere. |
| **Escalas autonómicas** | Mezclar notas de 10 y 28/70 en un enlace o comparación | El historial no almacena notas ni normaliza escalas; el enlace del ciclo conserva `grado` y comunidad, y la ficha del centro abre el registro con su escala original. Así no se cruzan baremos. |
| **Hidratación / parpadeo** | Saltos visuales o avisos de hidratación | `useSyncExternalStore` con snapshot servidor constante, `hidratado` para esqueleto en `/recientes`, `null` en inicio sin historial y `ssr: false` en el diálogo. Verificado en E2E sin errores de consola. |
| **CLS en Inicio** | La franja aparece tras hidratar y empuja el mapa | Se acepta un posible desplazamiento mínimo una sola vez; el contenido inferior suele quedar fuera del primer viewport en móvil. **Pendiente medir CLS** en Lighthouse/PerformanceObserver; si supera 0,02, mover la franja al aside derecho del mapa en escritorio o mostrarla solo en el buscador. |
| **Presupuesto JS** | Más JS en páginas estáticas | Sin provider global, sin Zod, sin nuevas dependencias; UI en chunk propio y buscador ya diferido. **Pendiente medir** el delta real con analizador de bundles. |
| **Accesibilidad** | Controles pequeños, foco perdido o anuncios mudos | Roles y etiquetas ARIA, foco visible, tamaños táctiles 44 px en móvil, `aria-live` en avisos, navegación `cmdk` con teclado. **Pendiente** auditoría axe-core automatizada y prueba con lector de pantalla real; no se ha ejecutado en este entorno. |
| **Almacenamiento no disponible o cuota** | Pérdida de persistencia | `try/catch` en lectura/escritura; estado en memoria durante la sesión; si falla la escritura no se rompe la UI ni se bloquea la navegación. |
| **Dos pestañas a la vez** | Última escritura gana y puede pisar la otra | El store escucha `storage` y recarga el snapshot; no hay bloqueo entre pestañas. El riesgo es bajo por el tamaño y la naturaleza del dato; se documenta como limitación. |
| **Versión futura / downgrade** | Un almacén v2 leído por v1 se ignoraría y se sobrescribiría al escribir | Lectura segura sin borrar; al escribir se normaliza a v1. Aceptado; si en el futuro hay migraciones, se versionará la clave o se añadirá migrador explícito. |

---

## 7. Plan de implantación por fases y esfuerzo

Estimación en jornadas de desarrollo (incluye pruebas y revisión; no es un registro horario real).

| Fase | Trabajo | Estado | Esfuerzo orientativo |
| --- | --- | --- | --- |
| **0. Análisis** | Revisión de rutas, estado URL, caché de búsqueda, patrón de `CompareProvider`, datos y colisiones | Hecho | 0,5 j |
| **1. Núcleo y pruebas** | `recent-history.ts`, `recent-history-store.ts`, hook, tests Vitest (33) | Hecho | 0,75 j |
| **2. Integración de registro y superficies** | `CommunityExplorer` (eventos URL, ficha, aviso obsoleto), `SearchDialog` (registro y grupos recientes), franja de inicio, `/recientes`, pie | Hecho | 1,0 j |
| **3. Verificación** | `typecheck`, `lint`, `test`, `build`, E2E con navegador headless (Edge vía CDP) sobre flujos reales | Hecho | 0,25 j |
| **4. Integración final (recomendada)** | Medir bundle y CLS; auditoría axe-core de las nuevas superficies; actualizar `README.md` (sigue diciendo 26 páginas y no lista `/recientes`); revisar posible enlace en navbar si producto lo decide | Pendiente | 0,25–0,5 j |
| **5. Ampliaciones opcionales** | Historial de comunidades/localidades/familias, «hace X» con fechas, exportar/importar, búsquedas guardadas con nombre, sincronización | No planificado | ≥ 0,5 j cada una |

**Total realizado:** ~2,25–2,5 jornadas estimadas. El núcleo funcional está completo; no quedan TODO en el flujo principal.

**Cableado con otras mejoras:** esta mejora no depende de rutas de otros agentes ni las enlaza. No se han añadido enlaces a `/mi-lista`, `/calendario`, `/donde-me-da-la-nota` ni perfiles compartidos. Si en la integración final se añaden entradas de navegación (por ejemplo «Recientes» en la navbar), el destino `/recientes` ya existe y es estático. Los puntos de posible conflicto de fusión son `src/app/page.tsx`, `src/components/layout/Footer.tsx`, `src/components/search/SearchDialog.tsx` y `src/components/fp/CommunityExplorer.tsx`.

---

## 8. Criterios de aceptación y pruebas

### 8.1. Criterios funcionales

- [x] Al abrir un ciclo desde catálogo, inicio, buscador o enlace directo con `?q=<código>` se registra **una** entrada de ciclo; repetirla la sube al principio sin duplicar.
- [x] Abrir una fila de resultados registra **un** centro con `registroId`, código de ciclo y grado; cambiar de vía/ciclo dentro de la ficha actualiza la misma entrada de centro.
- [x] Los enlaces del historial llevan al filtro exacto del ciclo o abren la ficha del centro; si el registro ya no existe, se muestra un aviso y se mantiene el filtro de respaldo del ciclo.
- [x] Seleccionar un resultado del buscador global guarda el término; teclear sin abrir resultado no lo guarda; el buscador vacío muestra «Consultas recientes» y «Búsquedas recientes» y respeta teclado.
- [x] Inicio muestra hasta 4 consultas y «Ver todo» solo si hay historial activo; sin historial no muestra nada.
- [x] `/recientes` lista ciclos/centros y búsquedas, permite quitar uno, borrar todo con «Deshacer» (5 s), desactivar (borra y persiste `activo: false`) y reactivar.
- [x] Límites: 20 entradas (10 por tipo) y 8 búsquedas; sin duplicados; sin fechas; sin `nota` ni campos ajenos en el JSON.
- [x] Datos corruptos, versión desconocida, entradas manipuladas o `localStorage` no disponible no rompen la app.
- [x] Sin avisos de hidratación ni errores de consola en los flujos comprobados.

### 8.2. Pruebas automatizadas

- **Vitest:** `tests/recent-history.test.ts` añade **33 pruebas** (total del proyecto: **69** en 2 archivos, antes 36). Cubren:
  - normalización/lectura: versiones, JSON roto, `activo: false`, entradas inválidas, campos extra/`nota`/`href`, contexto parcial de centro, dedup y topes 10/10/20 y 8;
  - altas/bajas: move-to-front, colisión de código entre grados, no-op desactivado, límites, búsquedas (espacios, mayúsculas, 2–80, 8), quitar/vaciar/activar;
  - creación de entradas y enlaces: ids de ciclo/centro, misma identidad de centro para ciclos distintos, `href` con codificación y sin `nota`, subtítulos;
  - detección desde URL: prioridad de `registro`, fallback obsoleto a ciclo, código exacto con/sin grado, ambigüedad de grado, centro único vs homónimo, búsquedas libres descartadas, grado inválido;
  - persistencia: ida y vuelta, fallos de lectura/escritura, versión futura no pisada, normalización al guardar sin `nota`/`href`, estado desactivado persistido.
- **Comandos ejecutados (resultados exactos):**
  - `npm run typecheck` → OK, sin errores.
  - `npm run lint` → OK, sin errores ni avisos.
  - `npm test` → `Test Files  2 passed (2)`, `Tests  69 passed (69)`.
  - `npm run build` → OK; `prebuild` generó índice de 5.880 destinos y 15 sugerencias; build Turbopack correcto; 27 páginas estáticas/SSG, incluida `○ /recientes`; `/api/busqueda` sigue siendo la única ruta dinámica.
- **Nota sobre `node_modules`:** el worktree se creó sin dependencias. El primer intento con una unión (`mklink /J`) al `node_modules` del checkout principal hizo fallar `next build` con «Could not find the Next.js package / files outside the workspace root are not compiled» (Turbopack no resuelve el paquete fuera de la raíz del workspace). Se resolvió eliminando la unión y ejecutando `npm ci --no-audit --no-fund` dentro del worktree (476 paquetes; sin tocar el checkout principal). No es un fallo del código.

### 8.3. Verificación E2E manual (navegador headless)

Se ejecutó un script temporal (no versionado, en el directorio temporal del entorno) con Edge headless vía CDP sobre `next start -p 3178` y el build de producción. Comprobó, sin errores de consola ni de hidratación:

1. Inicio vacío no muestra la franja.
2. Catálogo → primer «Ver notas en…» → URL `/comunidades/madrid?q=EDU-7A4AA58&grado=basico` → 1 ciclo guardado sin `nota`.
3. Clic en la primera fila → se abre `role="dialog"` → centro guardado con `registroId`.
4. `/recientes` muestra ambos, contador correcto y enlaces `/comunidades/...`.
5. Inicio con historial muestra la franja y «Ver todo».
6. Buscador vacío muestra «Consultas recientes»; al escribir «enfermería» y abrir un resultado se guarda la búsqueda y se registra el ciclo de destino.
7. Reabrir el buscador muestra ambos grupos; clic en la búsqueda reciente rellena el input con «enfermería»; Escape cierra.
8. En `/recientes`: quitar → aviso + «Deshacer» restaura; «Borrar historial» vacía `localStorage` → «Deshacer» restaura; desactivar guarda `activo:false` y borra; recarga mantiene desactivado; reactivar guarda `activo:true`.
9. Registro obsoleto (`r-obsoleto` + `q` de respaldo) → aviso «ya no está disponible» y se registra el ciclo de respaldo.
10. URL con `&nota=9.4` → el JSON guardado no contiene `nota` ni `9.4`.

### 8.4. Pendiente de verificar antes de dar por cerrado en integración

- Medición real de bundles (delta de JS en `/`, `/ciclos`, `/comunidades/[slug]`, `/recientes`) y de CLS en Inicio con Lighthouse/PerformanceObserver.
- Auditoría axe-core de `/recientes`, franja de inicio, buscador con grupos recientes y aviso de registro obsoleto (el proyecto declara 0 violaciones en el resto; no se ha ejecutado axe aquí).
- Prueba en dispositivo móvil real y con lector de pantalla (VoiceOver/TalkBack/NVDA).
- Actualizar `README.md` (rutas y cifras de páginas) si el equipo lo considera parte de la integración.

---

## 9. Decisiones abiertas y alternativas descartadas

1. **Persistir la caché de `GlobalSearch`:** descartado. Es un `Map` de 60 consultas con resultados completos, FIFO, en memoria y sin API de lectura; serializarlo multiplicaría el tamaño y acoplaría la UI al detalle del índice. Se guardan términos y se reejecuta la búsqueda.
2. **Guardar cada término tecleado (debounce) o al cerrar el buscador:** descartado por ruido y privacidad; solo se guarda al abrir un resultado. **Decisión abierta:** si producto prefiere guardar también búsquedas sin clic, puede hacerse en `SearchDialog` sin cambiar el modelo.
3. **Provider global de historial en `AppProviders`:** descartado por coste JS en todas las páginas; el store externo + `useSyncExternalStore` cubre la reactividad y sincronización entre pestañas.
4. **Validación con Zod en cliente:** descartado por el presupuesto JS (~120 KB según `CompareProvider.tsx:29-33`); se sigue el patrón de validación manual y comprobaciones de tipo.
5. **Fechas y etiquetas «hace X días»:** descartadas por minimización de datos y porque exigen temporizadores/hidratación adicional; el orden del array ya comunica recencia.
6. **Guardar el registro completo (como el comparador) o solo el id:** descartado guardar el registro completo (peso y datos que cambian); se guardan descriptores mínimos y un `registroId` que se valida al llegar.
7. **Un único tipo «consulta» con URL opaca:** descartado; el modelo discriminado (`ciclo` / `centro` + `busquedas`) permite enlaces seguros derivados y subtítulos correctos.
8. **Historial de comunidades, localidades y familias:** fuera del alcance de esta mejora (el encargo pedía ciclos y centros). Se puede añadir un tipo nuevo en una versión v2 manteniendo la clave o migrando; hoy no se registran.
9. **Nombre y ruta:** se eligió «Consultas recientes» como nombre visible y `/recientes` como ruta; «historial» se reserva para las acciones de gestión («Borrar historial») y el texto legal. Alternativa `/historial` descartada por más larga y con más connotación de registro.
10. **Ubicación en Inicio:** se eligió franja bajo el héroe. **Decisión abierta:** si la medición de CLS no convence, moverla al aside derecho del mapa en escritorio (`HomeExplorer.tsx:125-183`) o dejarla solo en el buscador y `/recientes`. No se añadió enlace en la navbar (se mantiene Inicio/Comparar); el acceso está en la franja, el pie y la propia página.
11. **Mostrar historial dentro de la ficha de comunidad o `DetailSheet`:** descartado para no ensuciar la consulta de datos ni cargar más JS; el histórico se consume en inicio, buscador y `/recientes`.
12. **«Deshacer» con ventana de 5 s frente a diálogo de confirmación:** se siguió el patrón del comparador (`CompareProvider`/`CompareDock`), inmediato y accesible; el borrado se persiste al instante y la foto para deshacer solo vive en memoria 5 s (si se recarga la página, ya no está).
13. **Interruptor de guardado activado por defecto:** elegido para que la mejora sea útil sin configuración; el interruptor de `/recientes` permite desactivar y borrar. **Decisión abierta:** si producto prefiere opt-in (por defecto desactivado hasta activar), basta cambiar `crearHistorialVacio()` y el estado inicial; afecta a la descubribilidad.
14. **Registrar centros homónimos por nombre:** descartado porque el `href` `?q=<nombre>` no identifica un código único; se prefirió no adivinar. El usuario puede abrir una ficha concreta para que el centro quede registrado con su código.
15. **Historial en el servidor o en `sessionStorage`:** descartado por privacidad y porque la gracia es recuperar entre visitas; `sessionStorage` se perdería al cerrar pestaña.
