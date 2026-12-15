# 07 · Compartir comparativa / Comparativas compartibles

**Estado:** implementado en la rama `t3/shareable-comparisons` (worktree de trabajo) el 15/12/2026.
**Alcance:** enlace versionado en `/comparar?c=…`, botones «Copiar enlace» y «Compartir», resolución contra los datos actuales y metadatos estáticos para compartir. Sin dependencias nuevas.

---

## 1. Resumen ejecutivo y recomendación

El comparador guarda hasta 4 opciones en `localStorage` y no permitía sacarlas del dispositivo. Se ha implementado un **enlace vivo** que codifica la clave funcional de cada fila (no una instantánea de las notas):

- `GET /comparar?c=1.<base64url(JSON)>` — versión `1` + array de tuplas con los 8 campos que identifican una fila: `comunidadId`, `codigoCentro`, `codigoCiclo`, `modalidad`, `turno`, `curso`, `adjudicacion`, `viaAcceso`.
- Al abrir el enlace, un componente cliente pide solo las filas necesarias a `GET /api/comparativa?c=…`. La ruta resuelve contra `data/ccaa/*.json` en servidor y devuelve hasta 4 registros completos (unos pocos KB), no los payloads de comunidades enteras.
- Si la fila exacta ya no existe pero la misma oferta/vía/adjudicación está en otro curso, se resuelve al curso más reciente y se avisa («1 opción se ha actualizado al curso 2026-2027»). Si no hay equivalencia, se marca como no disponible sin sustituirla por otra fila.
- La selección local se sustituye solo si hay al menos una opción resoluble; si había una selección local distinta se ofrece «Recuperar mi selección anterior». Si todas las opciones fallan, el comparador local no se toca.
- Al modificar la comparativa compartida se limpia `?c=` de la URL para que recargar conserve los cambios del usuario; el enlace original sigue funcionando si se vuelve a abrir.
- `Copiar enlace` usa `navigator.clipboard.writeText` con alternativa manual seleccionable; `Compartir` usa `navigator.share` solo si el navegador lo soporta (detección tras montar).
- `/comparar` añade metadatos `openGraph` y `twitter` estáticos con título y descripción genéricos. La vista previa por selección no es viable sin backend/SSR dinámico porque los rastreadores no ejecutan JavaScript.

**Recomendación:** mantener este enfoque (clave funcional + endpoint de resolución + estático en el resto) y no añadir dependencias. Queda QA manual en navegador real y verificación de integración con mejoras paralelas (ver §9).

---

## 2. Estado actual relevante

### 2.1 Comparador y persistencia

- `src/components/providers/CompareProvider.tsx`
  - `MAX_COMPARE = 4` y clave `cortefp-compare-v1` (líneas 22-23).
  - `leerGuardado()` valida con comprobaciones ligeras (sin Zod en cliente), corta a 4, descarta duplicados por `id` (líneas 106-146) y se hidrata tras montar (líneas 161-172). El primer render es vacío para evitar desajustes de hidratación.
  - Persiste la lista completa `CompareItem[]` en `localStorage` (líneas 174-181). `CompareItem = { id, comunidadId, comunidadNombre, registro }` (`src/types/fp.ts:456-462`).
  - `toggleItem`, `removeItem`, `clear` y `undo` con aviso de 5 s (líneas 190-299); la importación compartida se añadió en `importarCompartida` (241-258) y `restaurarSeleccionAnterior` (260-269). No había listener de `storage` entre pestañas.
- `src/components/fp/CompareDock.tsx`: dock inferior en páginas distintas de `/comparar` (líneas 20-23, 53-175), con chips, «Deshacer», vaciar y CTA a `/comparar`. No se ha tocado para no saturarlo.
- `src/components/fp/CompareView.tsx`: esqueleto hasta hidratar; estado vacío; barra de acciones; rejilla comparativa con scroll horizontal y columna de etiquetas fija; avisos de datos de ejemplo; «corte más bajo» normalizado a base 10; enlaces «Abrir ficha» a `/comunidades/<slug>?registro=<id>`.
- `src/app/comparar/page.tsx`: página estática/SSG con `metadata` propio (`title`, `description`, `canonical`) y texto «Se guardan en este dispositivo». No existía `openGraph`/`twitter` a nivel de página; se heredaba el genérico del layout raíz (`src/app/layout.tsx:61-74`).
- `src/components/providers/AppProviders.tsx:11-32`: el dock se importa dinámicamente solo cuando hay elementos o aviso de vaciado.

### 2.2 Identificación de registros y URLs

- `src/lib/fp-utils.ts:51-69`: `getClaveUnicaRegistro` normaliza (minúsculas, sin acentos, espacios colapsados) y une con `|`: `comunidadId`, `centro.codigoCentro`, `ciclo.codigoCiclo`, `modalidad`, `turno`, `curso`, `adjudicacion`, `viaAcceso`. `buildRegistroId` devuelve `r-${fnv1a(clave)}` (hash FNV-1a de 32 bits en base 36).
- `src/lib/payload.ts`: payload columnar v2 servidor→cliente (`PayloadComunidad`, `comprimirRegistros`, `descomprimirRegistros`), que recalcula el `id` al descomprimir (`payload.ts:274-278`).
- `src/data/repository.ts`: cachés por proceso para datasets, resúmenes, cargas y payloads (líneas 75-83); `getRegistrosComunidad` devuelve registros ya preparados con `id` e `isSampleData` (líneas 130-158).
- `src/app/comunidades/[slug]/page.tsx` y `src/components/fp/CommunityExplorer.tsx`: la ficha de comunidad es SSG; tras hidratar lee `window.location.search` (líneas 194-210) y sincroniza filtros/orden/página/`registro` con `window.history.replaceState` (líneas 266-287). La ficha de detalle se abre con `?registro=<id>`. `UrlParamsObserver` reenvía cambios de query del router como evento `cortefp:urlparams`.
- `src/app/api/busqueda/route.ts`: único endpoint dinámico previo (`force-dynamic`, cabeceras CDN, respuesta JSON). Sirvió de patrón para la nueva ruta.
- No existía ningún lector/escritor de enlaces de comparativa ni soporte Web Share/Clipboard.

### 2.3 Comprobaciones de solo lectura sobre los datos (15/12/2026)

Ejecutadas con Node sobre `data/ccaa/*.json` (16 comunidades, 23.974 registros; sin modificar datos):

- `getClaveUnicaRegistro`/`buildRegistroId`: **0 colisiones** de `id` dentro de cada comunidad y **0** entre las 16 comunidades. Aun así, un hash de 32 bits tiene una probabilidad de cumpleaños apreciable al crecer el catálogo, y el `id` cambia si cambia el curso (el curso forma parte de la clave); por eso el enlace no usa solo `id`.
- Longitudes de la clave funcional: `codigoCentro` 8-11 caracteres (la mayoría `EDU-XXXXXXX`; 145 filas con códigos oficiales de 8 dígitos en Madrid y Castilla-La Mancha), `codigoCiclo` 11, `adjudicacion` 22-23 (solo 2 valores: «Adjudicación publicada»/«Adjudicación definitiva»), `viaAcceso` 3-20 (18 valores distintos).
- Tupla JSON de 8 campos: mínimo 98, mediana 110, P90 121, máximo 135 bytes; token base64url de 4 tuplas en el peor caso actual ≈ **716 caracteres** (el límite duro fijado es 2048).
- Payload v2 estimado replicando `comprimirRegistros`: total 934,1 KB raw / 204,0 KB gzip; Andalucía 197,0 KB raw / 38,1 KB gzip; Cataluña 136,0/27,2; Madrid 93,8/21,2; Castilla-La Mancha 77,0/14,2. Cargar payloads de 4 comunidades grandes en cliente costaría cientos de KB y reconstruir miles de filas; devolver solo 4 registros resueltos evita ese coste.
- Instantánea completa de 4 registros de ejemplo en JSON: 708 bytes de media por registro; en base64url serían ~3.783 caracteres, además de quedar obsoleta al cambiar el curso.
- Solo Castilla-La Mancha mezcla dos cursos (`2025-2026` y `2026-2027`); Castilla-La Mancha y La Rioja mezclan dos adjudicaciones. 5.407 ofertas tienen más de una fila (hasta 8 vías/adjudicaciones), por lo que no basta con centro+ciclo.
- No existe «Mi lista» ni favoritos en el repositorio: la única persistencia de usuario es `cortefp-compare-v1` (y el tema). «Mi nota» vive en la URL, no en `localStorage`.

### 2.4 Limitaciones detectadas

- Sin enlace compartible ni forma de reproducir una selección en otro dispositivo.
- Metadatos de `/comparar` sin `openGraph`/`twitter` propios.
- Los `id` son hashes de la clave completa (incluido curso): un cambio de curso rompería cualquier enlace basado solo en `id`.
- Los códigos `EDU-` son claves internas estables de la fuente compilada (README.md:240), no códigos oficiales; si la fuente cambia su generación de claves, el enlace puede quedar no disponible (se avisa, no se inventa equivalencia).

---

## 3. Propuesta funcional

### 3.1 Flujos

1. **Compartir desde `/comparar`:** con 1-4 opciones, en la barra de acciones aparecen «Copiar enlace» (siempre) y «Compartir» (solo si `navigator.share` está disponible). Ambos generan el token síncronamente a partir de la selección actual y la URL absoluta `${origin}/comparar?c=…`.
   - Copiar correcto: el botón pasa a «Enlace copiado» con icono de check durante 3 s y un `role="status" aria-live="polite"` anuncia «Enlace de la comparativa copiado al portapapeles.».
   - Copiar falla (contexto no seguro, permiso denegado, API ausente): se muestra un aviso con un `<input readOnly>` enfocado y seleccionado con la URL y botón «Cerrar»; el texto es seleccionable y de 16 px en móvil para evitar zoom de iOS.
   - Compartir: llama a `navigator.share({ title: "Comparativa de FP · CorteFP", text: "<n> opción/opciones de Formación Profesional para comparar en CorteFP", url })` dentro del gesto de clic. Si el usuario cancela (`AbortError`), no se muestra error. Si falla de otro modo, se muestra el mismo fallback manual con mensaje específico.
2. **Abrir un enlace (`/comparar?c=…`):**
   - Con el comparador vacío: se muestra esqueleto y «Cargando comparativa compartida…»; al resolver se cargan las columnas en el mismo orden que el enlace.
   - Con selección local distinta: se carga la compartida y un aviso persistente indica «Comparativa compartida cargada. Se ha sustituido tu selección anterior.» con «Recuperar mi selección anterior» (restaura la selección previa y quita `?c=`). La copia anterior se guarda en memoria, no en `localStorage` (igual que el «Deshacer» existente); recargar tras sustituir ya no la conserva.
   - Con la misma selección: no se toca nada y se indica «Ya tienes esta comparativa en tu comparador.».
   - Resultado parcial: se cargan las opciones válidas y el aviso informa de cuántas se actualizaron de curso, cuántas ya no están disponibles y cuántas se ignoraron por repetidas/inválidas. Se añade un botón para ocultar el aviso.
   - Cero opciones resolubles: no se modifica la selección local; se muestra un aviso de error y el comparador local (o el estado vacío) sigue visible.
   - Error de red/5xx: aviso con «Reintentar» y «Cerrar aviso».
   - Enlace inválido, versión no soportada o demasiado largo: aviso específico, sin romper la página.
3. **Editar una comparativa compartida:** al quitar, vaciar o añadir opciones después de cargarla, se elimina `c` de la URL (conservando otros parámetros y el hash) y desaparece el aviso; recargar mantiene la selección modificada.

### 3.2 Casos límite y reglas

| Caso | Comportamiento |
| --- | --- |
| Token ausente/vacío | Se ignora; `/comparar` funciona como siempre. |
| Versión distinta de `1` (p. ej. `2.`) | 400 `version_no_soportada`; mensaje «esta web todavía no admite». |
| Base64/JSON rotos, forma incorrecta | 400 `invalido`; mensaje de enlace no válido o incompleto. |
| `c` > 2048 caracteres | 400 `demasiado_largo`; mensaje específico. |
| Más de 4 tuplas, duplicadas o inválidas | Se conservan las 4 primeras válidas y únicas en orden; las demás se cuentan como `descartadas` y se informan. La URL se canonicaliza con `history.replaceState`. |
| Fila exacta ausente, misma oferta/vía/adjudicación en otro curso | Se devuelve el curso más reciente (`AAAA-AAAA` descendente) con estado `actualizado` y aviso. |
| Fila retirada, otra vía/cupo, comunidad sin datos | `no_disponible`; nunca se sustituye por otro centro/ciclo/vía. |
| Notas modificadas del mismo registro/curso | Se muestran las notas actuales (el enlace es un selector vivo, no una foto). |
| Todas las opciones no disponibles | No se reemplaza la selección local; aviso claro. |
| Fallo de red | No se toca la selección local; «Reintentar». |
| Selección local idéntica | No se marca reemplazo; aviso «Ya tienes esta comparativa». |
| Datos de ejemplo | Se resuelven con `isSampleData` del dataset actual; `CompareView` mantiene su aviso de ejemplo. |
| Atrás/adelante del navegador | `popstate` vuelve a leer `?c=` y recarga o limpia el aviso. |
| Cambio de pestaña con el mismo comparador abierto | Sin sincronización `storage` (fuera de alcance, comportamiento previo). |

### 3.3 Móvil y escritorio

- Escritorio: los botones se integran en la barra de acciones existente (`Copiar enlace` con acento, `Compartir` con borde y superficie suave), antes de «Añadir otra» y «Vaciar comparador». Alturas de 40 px y `flex-wrap` para no desbordar.
- Móvil: la barra ya usaba `flex-wrap`; los botones se envuelven sin scroll horizontal. En pantallas con `navigator.share` (iOS/Android y algunos escritorio) aparece «Compartir»; si no, solo «Copiar enlace».
- El fallback manual ocupa una fila propia a ancho completo y el input es de 16 px en móvil.
- El aviso de comparativa compartida y el de error usan `flex-wrap` para que los botones queden accesibles a 320-390 px sin solaparse.

### 3.4 Accesibilidad y textos

- Botones nativos con texto visible, foco visible (`focus-visible` del proyecto) y área táctil de 40-44 px; iconos `aria-hidden="true"`.
- Estados anunciados con `role="status"`/`aria-live="polite"` (carga, copiado, resumen) y `role="alert"` para errores. El cambio de etiqueta del botón «Enlace copiado» no depende solo del color e incluye icono check.
- El fallback recibe foco en el input seleccionado; los avisos no son modales ni atrapan el foco.
- Español, segunda persona y verbos concretos según `DESIGN.md:31`: «Copiar enlace», «Compartir», «Recuperar mi selección anterior», «Cerrar aviso», «Reintentar».

---

## 4. Propuesta técnica

### 4.1 Formato del enlace

```
https://<origin>/comparar?c=1.<base64url(JSON)>
```

- **Versión:** prefijo `1.` al inicio del valor de `c`. Un prefijo numérico distinto devuelve `version_no_soportada`; un prefijo no numérico o sin punto es `invalido`.
- **Contenido:** array JSON sin espacios de tuplas de 8 cadenas en orden fijo:
  `[comunidadId, codigoCentro, codigoCiclo, modalidad, turno, curso, adjudicacion, viaAcceso]`.
  Se validan contra `COMUNIDAD_IDS`, `MODALIDADES`, `TURNOS`, `CURSO_REGEX` (`src/types/fp-base.ts`) y longitudes de los esquemas (`codigoCentro` 3-24, `codigoCiclo` 2-24, `adjudicacion` 2-80, `viaAcceso` 2-100), sin espacios al inicio/fin.
- **Codificación:** JSON UTF-8 → base64url sin `=` (`A-Z a-z 0-9 - _`). Así `URLSearchParams` no tiene ambigüedad de delimitadores ni de acentos; `TextEncoder`/`TextDecoder` + `btoa`/`atob` son nativos en navegador y Node, sin dependencias.
- **Límite de longitud:** `MAX_SHARE_TOKEN_LENGTH = 2048` caracteres para el valor de `c`, comprobado antes de decodificar. Máximo real actual ≈ 716 con 4 tuplas; el margen cubre tuplas más largas dentro de los límites del esquema. Si en el futuro se supera, la UI mostrará error/queda pendiente acortar con códigos de enum.
- **Canonicalización:** `serializarClaves` elimina duplicados por clave normalizada (`normalizarTexto` de los 8 campos unidos por `|`, igual que `getClaveUnicaRegistro`), conserva el orden, corta a 4, serializa el JSON mínimo y base64url sin relleno. La API devuelve `canonical`; si difiere del token recibido (duplicados, sobrantes, formato no canónico), el cliente sustituye `c` por el canónico con `history.replaceState` conservando otros parámetros.
- **Por qué no solo `id`:** `r-xxxxx` es un hash de 32 bits de la clave completa (incluido curso). Un enlace solo con `id` se rompe al cambiar de curso, no permite distinguir colisiones futuras y necesita conocer la comunidad. La clave funcional permite resolver por curso y es la identidad real que ya usa el repositorio para rechazar duplicados.
- **Query vs hash:** se usa query (`?c=`) por coherencia con el resto de estado de la app, porque `useSearchParams`/lectura de URL y servidores/CDN la manejan estándar, y porque la resolución va a una API que de todos modos recibe el token. El hash no aporta privacidad real (el token no tiene datos personales) y complica el enlace.

### 4.2 Resolución y API

Nuevo archivo `src/lib/comparativa-resolver.ts` (`resolverComparativaCompartida`):

1. Agrupa/almacena en caché local las comunidades presentes en la selección; llama a `cargarRegistros` una sola vez por comunidad (máximo 4 lecturas, normalmente ya memorizadas por `repository.ts`).
2. Busca coincidencia exacta de la clave normalizada completa → `exacto`.
3. Si no, busca filas con la misma clave normalizada ignorando `curso` (`claveSinCursoNormalizada`) y elige la de `admision.curso` mayor → `actualizado` con `cursoSolicitado` y `cursoActual`.
4. Si no hay → `no_disponible`.
5. Construye `CompareItem` con `id`, `comunidadId`, `comunidadNombre` (de `getCcaaMeta`) y `registro` actuales.

Nueva ruta `src/app/api/comparativa/route.ts` (patrón de `/api/busqueda`):

- `GET /api/comparativa?c=<token>`, `dynamic = "force-dynamic"`.
- 400 con `{ error }` y `Cache-Control: no-store` para `demasiado_largo`, `invalido`, `version_no_soportada`.
- 200 con `{ v: 1, resultados: [{ estado, cursoSolicitado, cursoActual?, item? }], descartadas, canonical }`.
- Cabeceras CDN cacheables: `public, max-age=30, s-maxage=3600, stale-while-revalidate=86400` y equivalentes `CDN-Cache-Control`/`Vercel-CDN-Cache-Control` (mismo patrón que `api/busqueda/route.ts:13-23`).
- `next.config.ts:9-15` ya incluye `./data/ccaa/**/*.json` en `outputFileTracingIncludes` para `/*`, por lo que la nueva ruta tiene los datos en despliegues serverless.
- **Rendimiento:** el cliente recibe solo los registros resueltos (≤4 filas), no payloads completos; el servidor no envía el dataset. Se evita descargar cientos de KB gzip y descomprimir miles de filas en móvil. La respuesta es cacheable por CDN por enlace.

### 4.3 Archivos y módulos

| Archivo | Cambio |
| --- | --- |
| `src/lib/comparativa-compartida.ts` | **Nuevo.** Códec puro sin Zod/Node: `claveDesdeRegistro`, `claveNormalizada`, `claveSinCursoNormalizada`, `serializarClaves`, `codificarComparativa`, `decodificarComparativa`, `crearUrlComparativa`, `leerTokenCompartido`, constantes. |
| `src/lib/comparativa-resolver.ts` | **Nuevo.** Resolución exacta/actualizada/no disponible y tipos de respuesta. |
| `src/app/api/comparativa/route.ts` | **Nuevo.** Endpoint GET con validación, cabeceras CDN y respuesta JSON. |
| `src/hooks/use-comparativa-compartida.ts` | **Nuevo.** Lee `?c=` tras hidratar, hace fetch con `AbortController`, aplica al comparador, gestiona reintento/cierre/restauración, canonicaliza URL y limpia `?c=` al editar. |
| `src/hooks/use-compartir-comparativa.ts` | **Nuevo.** `copiar`, `compartir`, detección de `navigator.share`, fallback manual, feedback temporal y limpieza de timers. |
| `src/components/providers/CompareProvider.tsx` | Añade `haySeleccionAnterior`, `importarCompartida(items)` (devuelve `{ cambio, reemplazo }`, guarda la selección previa en memoria, corta a 4, limpia aviso) y `restaurarSeleccionAnterior()`. Mantiene `cortefp-compare-v1` y el formato de `CompareItem` sin cambios. |
| `src/components/fp/CompareView.tsx` | Botones «Copiar enlace»/«Compartir», aviso de fallback con input, carga de comparativa compartida con esqueleto/aviso/error, aviso de resumen con actualizadas/no disponibles/descartadas y «Recuperar mi selección anterior». |
| `src/app/comparar/page.tsx` | `metadata` con `openGraph` y `twitter` estáticos; texto de descripción y estado vacío mencionando el enlace. |
| `tests/comparativa-compartida.test.ts` | **Nuevo.** 12 pruebas Vitest de códec, resolución y ruta API (detalle en §8). |

No se toca `package.json`: cero dependencias nuevas. `Comparativa-compartida.ts` solo importa `normalizarTexto` (cliente-seguro) y constantes de `fp-base.ts`; no arrastra Zod ni `node:fs` al bundle cliente (coherente con el presupuesto JS de README.md:352).

### 4.4 Estado de URL y `localStorage`

- `localStorage` conserva la clave `cortefp-compare-v1` y la forma `CompareItem[]`; la comparativa compartida se guarda como una selección local más al aplicarse.
- La URL `/comparar?c=…` es la fuente del enlace entrante. El hook lee `window.location.search` tras `hydrated` (sin `useSearchParams`, para no forzar bailout CSR en una página SSG; mismo patrón que `CommunityExplorer`), y escucha `popstate`.
- Al editar la selección cargada desde enlace se elimina `c` mediante `history.replaceState`; no se navega ni se recarga.
- La selección anterior a una importación compartida se guarda solo en memoria (`seleccionAnteriorRef`), consistente con el «Deshacer» actual; no se duplica en `localStorage`.
- No se añaden cookies, analítica ni peticiones a terceros.

### 4.5 Metadatos al compartir y Open Graph

- `Comparar` y `Compartir` pasan `title`, `text` y `url` al menú nativo; los metadatos OG de la página son los que usan las apps de mensajería al previsualizar el enlace.
- `/comparar/page.tsx` define ahora `openGraph` y `twitter` estáticos con título «Comparar ciclos y centros · CorteFP» y descripción del comparador. `alternates.canonical` sigue siendo `/comparar`.
- **OG dinámicas:** no son viables en un sitio estático sin backend: el enlace solo cambia la query, el HTML se prerrenderiza en build y los rastreadores no ejecutan JS ni llaman a `/api/comparativa`. Hacer una imagen/título por selección exigiría render dinámico por petición (romper SSG) o un servicio externo; no compensa para esta mejora. La vista previa genérica es aceptable.

### 4.6 Privacidad

- El token solo contiene claves de catálogo público (comunidad, códigos de centro/ciclo, modalidad, turno, curso, adjudicación, vía). No incluye «Mi nota», filtros personales, nombre, dispositivo ni identificadores.
- Sin tracking, cookies ni terceros. `navigator.share` solo se invoca por acción explícita del usuario; el contenido lo gestiona el sistema operativo.
- Como cualquier URL, la página `/comparar?c=…` y la petición API pueden aparecer en logs de acceso del servidor/CDN; se documenta como riesgo residual (no se registra nada adicional desde la app).
- El endpoint responde con cabeceras públicas cacheables porque los datos son públicos y la respuesta no depende de usuario.

### 4.7 Relación con «Mi lista»

No existe «Mi lista» en este worktree (búsqueda en `src/` sin resultados de favoritos/listas guardadas). No se crea una ruta ficticia ni un enlace roto. Si otra mejora añade «Mi lista»:
- Puede reutilizar `src/lib/comparativa-compartida.ts` (códec versionado, claves funcionales, límite de longitud) y el patrón de `api/comparativa` cambiando el tipo de elemento o añadiendo un prefijo de tipo al token; hoy el token es específico de filas de admisión.
- Conviene mantener `c` como parámetro propio de `/comparar` y no reutilizarlo para listas: los gestores de URL deben conservar otros parámetros (el hook solo borra/sustituye `c`).

---

## 5. Datos y fuentes necesarios

- **Datos de aplicación:** `data/ccaa/*.json` (16 datasets validados con Zod, 23.974 registros), `src/types/fp-base.ts` (enums y regex), `src/data/ccaa-metadata.ts` (nombres de comunidad) y `src/data/repository.ts` (carga y caché). No se ha necesitado ningún dato externo nuevo ni se han inventado cifras.
- **Verificación de datos:** cifras de §2.3 obtenidas con script de solo lectura en Node sobre los JSON del worktree el 15/12/2026; la prueba `tests/comparativa-compartida.test.ts` recorre todos los registros actuales para comprobar que se codifican dentro del límite.
- **Documentación de APIs web (consultada el 15/12/2026):**
  - MDN, `Navigator.share()`: https://developer.mozilla.org/en-US/docs/Web/API/Navigator/share — contexto seguro (HTTPS), requiere activación transitoria del usuario (gesto), acepta `title`/`text`/`url`, rechaza con `AbortError` si se cancela o no hay destinos; soporte no universal (feature detection).
  - MDN, `Clipboard.writeText()`: https://developer.mozilla.org/en-US/docs/Web/API/Clipboard/writeText — solo contexto seguro; `NotAllowedError` si no se permite; de ahí el fallback con input seleccionable.
- **Datos que quedan por obtener/verificar si se quisiera vista previa por selección:** no aplica sin backend/OG dinámica; si se aborda, requeriría decidir dominio y despliegue con render dinámico. Para QA manual: navegador real con `navigator.share` (iOS Safari/Android Chrome) y sin él (Firefox escritorio), y datos de una actualización de curso futura.

---

## 6. Riesgos y mitigaciones

| Riesgo | Mitigación |
| --- | --- |
| **Precisión orientativa / enlaces obsoletos:** los datos cambian cada curso; los códigos `EDU-` son claves internas y pueden cambiar si cambia el scraping; una fila puede retirarse o cambiar de vía/adjudicación. | El enlace guarda la clave funcional, no solo `id`; resolución exacta → misma oferta/vía/adjudicación en curso más reciente → `no_disponible`. Nunca se sustituye por otra vía, centro o ciclo. Se avisa de actualizaciones y descartes. El enlace es vivo: muestra notas actuales, no una foto. |
| **Colisiones del `id` hash** (32 bits): probabilidad de cumpleaños creciente al crecer el catálogo. | El enlace no resuelve por `id` sino por tupla funcional normalizada; los duplicados exactos ya se rechazan al validar datasets (`repository.ts:58-73`). Comprobado 0 colisiones actuales. |
| **Enlaces largos o manipulados:** token gigante, JSON malformado, versión futura, >4 tuplas, campos inválidos. | Límite de 2048 antes de decodificar; validación estricta por campo; base64url con regex; rechazo 400 con mensaje; descarte de tuplas inválidas/duplicadas; máximo 4; nunca se evalúa ni se inyecta HTML (se renderizan datos validados/resueltos desde servidor). |
| **Privacidad:** logs de acceso con la URL; compartir por apps de terceros. | Sin datos personales en el token; sin cookies/tracking/analítica; solo se comparte por gesto explícito; si en el futuro se incluyera «Mi nota» en `/comparar`, excluirla del token (hoy no existe en el enlace). |
| **Escalas autonómicas:** comparar centros de comunidades con escalas 10/16/17/22/26/28/70/80/90 podría dar una falsa impresión de equivalencia. | El enlace no guarda notas ni escala: resuelve el registro actual con su `escalaMaxima` y `CompareView` sigue mostrando la escala original y normalizando solo para «corte más bajo» (como antes). No se añade ninguna comparación nueva. |
| **Accesibilidad:** feedback solo visual, foco perdido en errores, botones inaccesibles en móvil. | `aria-live`/`role=status`/`alert`, etiqueta textual «Enlace copiado» + icono, foco en fallback, botones nativos con texto y foco visible, `flex-wrap`. Queda auditoría axe/manual en navegador real. |
| **Rendimiento / presupuesto JS:** cargar payloads de varias comunidades o meter dependencias grandes. | Resolución en servidor devolviendo ≤4 registros; códec propio sin librerías; sin Zod en cliente; hooks pequeños; `navigator.share` detectado tras montar; la página `/comparar` sigue SSG. |
| **Conflicto con selección local:** abrir un enlace podría borrar el comparador sin querer. | Solo se reemplaza si hay ≥1 opción válida; se guarda la anterior y se ofrece recuperarla; si todas fallan no se toca; si ya es idéntica no se marca reemplazo. |
| **Carrera/StrictMode:** doble efecto o respuesta tardía tras desmontar/navegar. | `AbortController` por petición, comprobación de `aborted`, `itemsRef` en el provider para capturar la selección previa real, URL limpiada solo cuando cambia la firma de la selección aplicada. |
| **Integración con otras mejoras:** parámetros nuevos en `/comparar`, rutas `/mi-lista`, etc. | El hook solo lee/borra/sustituye `c` y conserva otros parámetros; no se depende de rutas inexistentes. Si otra rama modifica `CompareView` o `/comparar/page.tsx`, fusionar manteniendo ambos bloques (avisos compartidos + cambios propios). |

---

## 7. Plan de implantación por fases y esfuerzo

Implementación realizada en una sola iteración; estimación desglosada (≈10-15 h, 1,5-2 días de trabajo de una persona):

| Fase | Trabajo | Esfuerzo estimado | Estado |
| --- | --- | --- | --- |
| 1. Núcleo | Códec versionado, claves normalizadas, límite, canonicalización, resolver con reglas de curso, endpoint `/api/comparativa`, pruebas unitarias y de ruta. | 4-6 h | Hecho |
| 2. Integración y UI | Provider (`importarCompartida`/restaurar), hook de carga con estados/URL/limpieza, avisos, esqueleto, botones copiar/compartir, fallback manual y accesibilidad. | 4-6 h | Hecho |
| 3. Pulido y verificación | Metadatos OG/Twitter estáticos, textos, typecheck/lint/tests/build, prueba de servidor de producción y revisión manual pendiente (axe + navegador real). | 2-3 h | Hecho salvo QA manual en navegador real |

**Verificación ejecutada (15/12/2026):**

- `npm run typecheck`: **OK** (sin errores).
- `npm run lint`: **OK** (sin errores ni avisos).
- `npm test`: **OK** — 2 archivos, **48 pruebas pasadas** (36 previas + 12 nuevas de `tests/comparativa-compartida.test.ts`).
- `npm run build`: el `next build` con Turbopack **falla en este worktree por el `node_modules` en junction** (`Error: Could not find the Next.js package (next/package.json) … Resolved from: …worktrees…; Filesystem root used for resolution…`), un problema de resolución de la herramienta con dependencias fuera del workspace, no del código. Con `npm run build -- --webpack` (mismo Next 16.5.1, sin tocar configuración) el build **completa correctamente**: 26 páginas estáticas/SSG generadas, `/comparar` estática (`○`), `/api/busqueda` y `/api/comparativa` dinámicas (`ƒ`). Arrancado `next start` sobre esa build, `GET /comparar` responde 200 e incluye `og:title`, `og:description` y `twitter:title` con «Comparar ciclos y centros · CorteFP».

---

## 8. Criterios de aceptación y pruebas

### 8.1 Pruebas Vitest añadidas (`tests/comparativa-compartida.test.ts`, entorno Node)

1. Códec: ida y vuelta con registros reales de Madrid, La Rioja y Castilla-La Mancha (incluye escalas y adjudicaciones distintas); token con prefijo `1.`, alfabeto base64url sin `=`, canonicalización estable.
2. URLs: `crearUrlComparativa` y `leerTokenCompartido` con otros parámetros, token vacío, ausencia de `c`.
3. Unicode: tildes en «Adjudicación definitiva» y «Titulación de acceso».
4. Errores: versión `2.`, base64 inválido, JSON no parseable, JSON no array, token vacío, longitud > 2048.
5. Descartes: duplicados, tupla inválida, quinta opción; conserva orden y 4 primeras; `descartadas = 3`; `serializarClaves` deduplica.
6. Límite real: recorre todos los registros actuales (16 comunidades, >20.000 filas) y comprueba que el peor token de 4 tuplas cabe en `MAX_SHARE_TOKEN_LENGTH` y se decodifica igual.
7. Resolución real: muestra de Andalucía, Madrid, Castilla-La Mancha y Ceuta; orden, `estado: exacto`, `id` y `comunidadNombre`; una carga por comunidad.
8. Resolución con cambio de curso: oferta ausente en 2025-2026 y presente en 2026-2027 → `actualizado` con `cursoActual: 2026-2027`; coincidencia exacta → `exacto`; vía solo presente en curso anterior → `actualizado` a ese curso; vía inexistente → `no_disponible` sin sustituir; una sola carga de la comunidad para varias claves.
9. Comunidad sin datos → `no_disponible`.
10. API 200: resuelve 3 comunidades reales, cabecera `s-maxage=3600`, `v: 1`, `canonical` igual al token y nombres de comunidad.
11. API parcial: tupla real + duplicado + inexistente + inválida → 200 con `[exacto, no_disponible]`, `descartadas = 2` y `canonical` canónico.
12. API 400: sin parámetro (`invalido`), versión 2 (`version_no_soportada`), longitud excesiva (`demasiado_largo`), `Cache-Control: no-store`; array vacío devuelve 200 con `resultados: []`.

### 8.2 Criterios de aceptación funcionales (manuales / integración)

- [ ] Con 1-4 opciones en `/comparar`, «Copiar enlace» copia `https://<origin>/comparar?c=1.<token>`; el botón muestra «Enlace copiado» y el lector de pantalla anuncia el mensaje (`role=status`). Sin permiso de portapapeles aparece el input seleccionable.
- [ ] En un navegador con `navigator.share`, «Compartir» abre el menú del sistema con título, texto y URL; cancelar no muestra error. En uno sin soporte, el botón «Compartir» no se renderiza y «Copiar enlace» sigue funcionando.
- [ ] Abrir el enlace en una pestaña/incógnito con comparador vacío reproduce exactamente las mismas columnas y orden; la URL queda canónica si el enlace tenía duplicados/sobrantes.
- [ ] Con selección local distinta, se carga la compartida y «Recuperar mi selección anterior» restaura la previa y limpia `?c=`; con la misma, avisa «Ya tienes esta comparativa».
- [ ] Si una opción ya no existe se informa; si solo cambia de curso se muestra la del curso más reciente con aviso; si ninguna es válida no se destruye la selección local.
- [ ] Quitar/vaciar/añadir tras cargar un enlace elimina `c` de la URL; recargar conserva los cambios; volver a abrir el enlace original reimporta la selección compartida.
- [ ] Fallo de red simulado (offline/bloqueo de `/api/comparativa`) muestra «Reintentar» y no modifica la selección.
- [ ] `/comparar` sigue siendo estática en build (`○` o `●`); el HTML generado contiene `og:title`, `og:description`, `twitter:title` y `canonical` a `/comparar`.
- [ ] Sin errores/warnings en consola; sin peticiones a dominios de terceros ni cookies nuevas; `localStorage` conserva `cortefp-compare-v1`.
- [ ] Auditoría axe/manual (escritorio y móvil, claro/oscuro) sin violaciones nuevas; layout sin desborde horizontal a 320/360/390/768/1280 px; foco visible y operable por teclado.
- [ ] `npm run typecheck`, `npm run lint`, `npm test` pasan; `npm run build` pasa en un entorno con `node_modules` real (en este worktree con junction, usando `--webpack` como se indica en §7).

---

## 9. Decisiones abiertas y alternativas descartadas

### Decisiones tomadas (razonadas)

1. **Clave funcional de 8 campos en vez de solo `id`:** más robusta ante cambios de curso y colisiones; el coste es un token de ~90-700 caracteres (vs ~90 con solo `id`). Aceptable para copiar/compartir; si se quisiera acortar, se pueden mapear modalidades/turnos/adjudicaciones a códigos cortos en una versión `2` manteniendo el decodificador de la `1`.
2. **Query `?c=` en vez de hash `#c=`:** coherente con la app, estándar para leer con `URLSearchParams`/servidor y cacheable. Descartado hash: no aporta privacidad real y complica el manejo de URL.
3. **Reemplazar la selección local con opción de recuperar, en lugar de fusionar o preguntar antes:** fusionar mezcla comparativas ajenas y puede superar 4; un diálogo modal antes de mostrar frena la apertura de un enlace que suele abrirse para verlo. Se reemplaza solo con ≥1 opción válida y se ofrece «Recuperar mi selección anterior».
4. **Resolución en servidor (`/api/comparativa`) en vez de cargar payloads de comunidades en cliente:** menos datos (≤4 filas), sin descargar/descomprimir payloads de varias comunidades, manejo centralizado de cambios de curso y datos. Descartado cargar payloads en cliente: exigiría publicar JSON estáticos por comunidad (hoy van embebidos en el HTML de cada ficha) y descargar cientos de KB en selecciones multi-comunidad. La app ya tiene un endpoint dinámico (`/api/busqueda`), así que no cambia el modelo de despliegue.
5. **Enlace vivo, no instantánea:** no se codifican notas, escala, nombres ni fuentes; se resuelven actuales. Descartado incrustar el registro completo en la URL (≈3.783 caracteres base64 para 4 registros de ejemplo) porque queda obsoleto al cambiar curso/notas, es más opaco y no aporta.
6. **Fallback a curso más reciente solo con misma comunidad, centro, ciclo, modalidad, turno, adjudicación y vía:** no se hace fallback cambiando de vía, cupo o turno porque alteraría el significado de la comparación.
7. **Metadatos OG estáticos:** suficientes y compatibles con SSG; descartada OG dinámica por selección sin backend/SSR por petición.
8. **Sin añadir compartir al `CompareDock`:** se mantiene el dock compacto; el enlace se genera desde `/comparar`, donde la comparativa completa está a la vista. Se podría añadir un icono más adelante sin cambiar el modelo.
9. **Copia de seguridad de la selección anterior solo en memoria:** coherente con el «Deshacer» actual; no se añade una segunda clave de `localStorage` ni `sessionStorage`.

### Decisiones abiertas / cableado para integración final

- **«Mi lista» u otras listas compartidas:** no existe en este worktree; si otra mejora la añade, decidir si comparte el mismo parámetro `c` (preferible no) o usa un códec y endpoint propios reutilizando `comparativa-compartida.ts`/patrón de resolución. Dejar documentado el formato si se quiere interoperar.
- **Otras mejoras que añadan estado a `/comparar` (nota compartida, calendario, ruta «dónde me da la nota»):** conservar sus parámetros; el hook de comparativa compartida solo modifica `c`. Si se quisiera compartir también la nota del usuario en `/comparar`, hacerlo en un parámetro separado y con consentimiento explícito, nunca dentro de `c` sin revisar privacidad.
- **QA real y axe:** pendiente ejecutar en navegador con dispositivo móvil real y lector de pantalla; la verificación de este worktree se limita a typecheck, lint, Vitest, build webpack, arranque de `next start` y comprobación de HTML/metadatos.
- **Build en CI:** en CI con `npm ci` (node_modules real dentro del proyecto) `npm run build` con Turbopack debería resolver `next/package.json` normalmente; si se mantiene el junction en local, usar `npm run build -- --webpack` o instalar dependencias reales. No se ha cambiado `next.config.ts` para evitar alterar el comportamiento de build por una particularidad del worktree.
- **Datos a futuro:** si una comunidad publica cursos con formatos distintos de `AAAA-AAAA`, habrá que actualizar `CURSO_REGEX` y el orden de curso del resolver; hoy el esquema Zod exige ese formato.
