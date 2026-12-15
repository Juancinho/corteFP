# «Mi nota global»: recordar la nota y la vía entre consultas compatibles

> Estado: **propuesta implementada en este worktree** (fase 1 y 2). Este documento recoge el análisis previo, las decisiones tomadas y el cableado pendiente para «¿Dónde me da la nota?» y la calculadora.
> Fecha: 2026-12-15. Todo lo referido a baremos y escalas procede del repositorio (`README.md`, `src/data/ccaa-metadata.ts` y `data/ccaa/*.json`); no se han inventado coeficientes ni normativa externa.

---

## 1. Resumen ejecutivo y recomendación

Hoy «Mi nota» es un estado local de `CommunityExplorer`: vive en la URL (`?nota=`), se pierde al cambiar de comunidad y se rellena por defecto al 70 % de la escala (`filtrosIniciales`, `FilterBar.tsx:54-59`), de modo que activar el interruptor sin tocar nada compara con una nota que la persona no ha escrito. Además, `compararNotaConUsuario` convertía linealmente entre escalas (`notaUsuario * escalaMaxima / escalaUsuario`), algo engañoso con baremos aditivos o multiplicativos (Madrid /28, Cataluña /17, Castilla y León /26 y /16, La Rioja /70, /80 y /90, Ceuta y Melilla /22, Castilla-La Mancha Especialización /22).

La mejora implementada crea un **perfil local de nota** (`cortefp-nota-v1` en `localStorage`) con `valor`, `escala`, `grado`, `viaAcceso`, `comunidadId`, `reglaId` (baremo) y `actualizadoEn`, gestionado por `NotaProvider` (`src/components/providers/NotaProvider.tsx`). La compatibilidad se resuelve con una tabla explícita de reglas por comunidad y grado (`src/data/escalas.ts`): **solo se reutiliza automáticamente si coinciden grado, escala y `reglaId`**, y la vía literal solo se aplica si existe en la comunidad destino. Cuando no es compatible se abre un panel que explica el motivo (otra escala, otro grado, baremo distinto, perfil obsoleto) y pide introducir la nota o, si solo coincide el número, confirma explícitamente su uso solo en esa consulta. **Nunca se convierte automáticamente entre baremos**: además, `compararNotaConUsuario` devuelve `no_comparable` si el registro usa otra escala (`fp-utils.ts:205-212`).

Recomendación: mantener esta arquitectura de **un único perfil activo + reglas declarativas + compatibilidad explícita** como base compartida para «¿Dónde me da la nota?» y la calculadora. No usar el número de escala como única identidad de baremo (22 de Castilla-La Mancha Especialización ≠ 22 de Ceuta/Melilla).

---

## 2. Estado actual relevante

### 2.1 Situación previa (análisis)

- **`CommunityExplorer.tsx`**: la URL se aplicaba tras hidratar leyendo `window.location.search`; `inicialesDesdeParams` interpretaba `nota` en la escala derivada de `grado` (o de la escala predominante si no había grado) y la recortaba a ese rango. Al cambiar de grado se reseteaba la nota al 70 % de la nueva escala (antes `CommunityExplorer.tsx`, lógica hoy sustituida en `onChangeFiltros`). No había estado de origen ni distinción entre nota de enlace y nota propia.
- **`FilterBar.tsx`**: `Switch` y `Slider` con paso 0,1; el valor se redondeaba a un decimal; el bloque `BloqueMiNota` del panel de filtros (`modo="sheet"`) no tenía control de edición ni borrado; el número del toolbar no era interactivo. En móvil el slider solo aparecía con el interruptor activo.
- **`fp-utils.ts`**: `getEscalaParaGrado` usa la escala más frecuente por grado (`escalaPredominante` si no hay grado). `compararNotaConUsuario` convertía linealmente cualquier escala a la del registro. `getOpcionesFiltro` devolvía todas las vías de la comunidad, sin separarlas por grado.
- **URL como estado**: `nota`, `grado`, `via`, etc. se escriben con `history.replaceState`; `UrlParamsObserver` avisa de navegaciones del router con el evento `cortefp:urlparams`. La URL no guarda la escala ni la comunidad de origen del perfil.
- **Persistencia**: `CompareProvider.tsx` es el patrón existente: clave versionada (`cortefp-compare-v1`), hidratación en `useEffect` para evitar desajustes SSR, validación ligera sin Zod y tolerancia a `localStorage` bloqueado. `ThemeProvider` usa `cortefp-theme`. No existía evento `storage` para sincronizar pestañas.
- **Escalas reales de los datos** (verificadas en `data/ccaa/*.json` y resumidas en `README.md:176-188`):
  - `general-10`: GM/GS de Andalucía, Aragón, Illes Balears, Canarias, Cantabria, Castilla-La Mancha (GM/GS), Cataluña GM, Comunidad Valenciana, Galicia, Murcia y Navarra; y Grado Básico de Aragón (/10).
  - Madrid: GM y GS /28 (baremo con méritos), Grado Básico /16.
  - Cataluña: GS /17, GM /10. Castilla y León: GS /26, GM /16. La Rioja: GS /70, GM /80, GB /90.
  - Castilla-La Mancha: Especialización /22 (baremo propio). Ceuta y Melilla: GM y GS /22 (baremo del Ministerio, compartido).
  - Sin datos: Asturias, Extremadura y País Vasco (`nota: null` en `motivoSinNotas` de `ccaa-metadata.ts`).
- **Vías/cupos**: etiquetas literales de la fuente; no hay tabla de equivalencias entre `Cupo A`, `Cupo 1A`, `Bachillerato`, etc. (ver `README.md:241`). Por eso no se presupone equivalencia entre cupos de comunidades distintas.
- **Funcionalidades futuras**: «¿Dónde me da la nota?» y la calculadora **no existen todavía como rutas/componentes en este worktree**. El perfil y las funciones puras quedan preparados para consumo futuro.

### 2.2 Lo implementado en este worktree

- Tabla declarativa de escalas/baremos (`src/data/escalas.ts`).
- Módulo puro de perfil, validación y almacenamiento (`src/lib/nota-perfil.ts`).
- Módulo puro de compatibilidad (`src/lib/nota-compatibilidad.ts`) y resolución URL/perfil (`src/lib/nota-explorer.ts`).
- `NotaProvider` con hidratación, persistencia, pausa por pestaña y evento `storage` (`NotaProvider.tsx`), montado en `AppProviders.tsx:42-49`.
- `MiNotaDialog` (hoja lateral en escritorio, inferior en móvil) con edición, grado, vía, grado de origen, borrado con confirmación, avisos de incompatibilidad/privacidad y acciones «Guardar y comparar» / «Usar solo en esta consulta» (`src/components/fp/MiNotaDialog.tsx`).
- Integración en `CommunityExplorer` (resolución, sincronización, avisos, guardado, borrado, pausa) y en `FilterBar` (valor clicable/«Editar», origen de la nota, formato hasta 2 decimales).
- Comparación sin conversión lineal: `no_comparable` en `types/fp.ts:316-323`, `fp-utils.ts:205-212`, `score-styles.ts`, `ResultsTable`, `DetailSheet`.
- Pruebas nuevas en `tests/nota.test.ts` y actualización de la prueba de conversión en `tests/fp.test.ts`.

---

## 3. Propuesta funcional

### 3.1 Modelo mental para la persona

- **Mi nota guardada** es una sola nota asociada a un contexto: grado, escala/baremo de una comunidad concreta, vía/cupo (opcional) y comunidad donde se introdujo. Se guarda **solo en este dispositivo**.
- Si la persona entra en una comunidad/grado **compatible** (mismo grado, misma escala y mismo baremo; p. ej. cualquier Grado Superior de escala general /10, o Ceuta↔Melilla en el mismo grado), la comparación se activa sola con su valor guardado y se muestra claramente «Comparando con tu nota guardada…». Si la etiqueta de su vía existe en la comunidad destino, se filtra también por ella; si no existe, no se inventa equivalencia y se avisa.
- Si no es compatible (p. ej. Galicia GS /10 → Madrid GS /28; Cataluña GS /17 → GM /10; Castilla y León GS /26 → GM /16; La Rioja GS /70 → GM /80; Madrid GM ↔ GS aunque ambos sean /28; Castilla-La Mancha Especialización /22 frente a Ceuta/Melilla /22), **no se aplica nada automáticamente** y nunca se convierte el número. Al pulsar «Mi nota» se explica el motivo y se pide introducir la nota en el contexto actual; si solo coincide la escala numérica pero el baremo es distinto, se avisa y se permite confirmar «Usar solo en esta consulta».

### 3.2 Flujos

1. **Primera vez sin perfil**: activar el interruptor abre `MiNotaDialog` con el campo vacío (no se usa el 70 % de relleno). La persona elige grado (por defecto el filtro activo; si no hay, `superior` si existe) y vía opcional, escribe la nota (coma o punto, hasta 2 decimales) o usa el deslizador, y pulsa «Guardar y comparar». También puede «Usar solo en esta consulta» (no guarda perfil).
2. **Volver a una consulta compatible**: al entrar sin `grado` ni otros filtros en la URL, se adopta el grado del perfil (y su vía literal si existe) y se activa la comparación. La URL se actualiza con `grado`, `via` y `nota` (compartible). Si la URL trae `grado` explícito compatible, se respeta y se aplica la nota. Si trae `q`, `familia`, `provincia`, `localidad`, `via`, `modalidad` o `turno` sin `grado` (p. ej. resultados del buscador global), **no se adopta el grado del perfil** para no ocultar resultados; la comparación queda desactivada hasta que la persona la active.
3. **Consulta incompatible**: el interruptor permanece apagado; al pulsarlo se abre el panel con el motivo, la explicación del baremo oficial enlazada al portal de la comunidad y el campo vacío para introducir la nota correcta. Guardar sustituye el perfil (avisando de qué perfil se sustituye); «Usar solo en esta consulta» no modifica el perfil guardado.
4. **Editar**: el número de nota del toolbar/móvil y el botón «Editar» del panel de filtros abren `MiNotaDialog`. Al arrastrar el deslizador en un contexto compatible con el perfil se actualiza el valor guardado automáticamente (con `actualizadoEn`).
5. **Cambiar de grado en la misma comunidad**: si la comparación estaba activa, se desactiva y la nota no se arrastra a la nueva escala (Cataluña, Castilla y León, La Rioja, Madrid, Castilla-La Mancha cambian de baremo; en el resto cambia el grado/nota de acceso). Si estaba apagada, solo se recoloca el valor de relleno del slider, que nunca se guarda.
6. **Limpiar filtros**: desactiva la comparación y limpia filtros; el perfil guardado se conserva.
7. **Borrar**: dentro de `MiNotaDialog`, «Borrar mi nota guardada» pide confirmación en línea («Sí, borrar» / «Cancelar»). Si la comparación actual dependía del perfil, se desactiva y se quita `nota` de la URL; si la nota venía de un enlace, esta sigue activa y se avisa.
8. **Apagar el interruptor**: no borra el perfil; lo **pausa en esa pestaña** (`sessionStorage`, `cortefp-nota-pausada`) para que no se reactive sola al navegar. Se reanuda al volver a activarlo, guardar o editar la nota, o en una pestaña nueva. Borrar el perfil elimina también la pausa.

### 3.3 Conflicto entre URL explícita y valor recordado

- **Precedencia**: `nota` explícita en la URL > perfil guardado compatible (si no está en pausa) > sin comparación (`resolverNotaInicial`, `src/lib/nota-explorer.ts:88-165`).
- Cargar un enlace con `?nota=…` **no sobrescribe** el perfil guardado ni aplica la vía del perfil. Se muestra una franja honesta: «Esta consulta usa una nota de X sobre Y, sin guardar. Tu nota guardada es Z…» con acciones «Guardar como mi nota» (abre el panel con el valor del enlace) y, si el perfil es compatible con el contexto actual, «Usar mi nota guardada».
- Una nota de URL fuera de rango para la escala actual (`?nota=21,44` en Galicia /10) o no numérica **no se recorta en silencio**: se rechaza y se avisa. El mensaje distingue nota fuera de rango y nota inválida.
- Si la URL fija `via`, prevalece sobre la vía del perfil. Si no la fija y el perfil es compatible, se aplica la vía literal del perfil solo si existe para ese grado en la comunidad destino; si no, se muestra aviso («Tu vía guardada es “Bachillerato”, pero en Andalucía no existe con ese nombre…») y no se filtra.
- Editar una nota de enlace en un contexto incompatible con el perfil no pisa el perfil; queda como nota de la consulta/URL.

### 3.4 Sincronización entre pestañas

- `NotaProvider` escucha el evento `storage` (`NotaProvider.tsx:85-100`): solo reacciona a `cortefp-nota-v1` o a `key === null` (`localStorage.clear()`), valida con `parsearAlmacenNota` y evita reescribir lo recibido (referencia `ultimoJsonRef`).
- En la pestaña que está usando el perfil (`notaFuente` `"perfil"` o `"manual"`):
  - Si el perfil cambia de valor y sigue siendo compatible, se actualiza la nota y la URL.
  - Si se borra o pasa a ser incompatible, se desactiva la comparación, se quita `nota` de la URL y se muestra un aviso `role="status"`.
  - Si la pestaña muestra una nota explícita de URL (`"url"`), no se pisa.
- La pausa (`sessionStorage`) es deliberadamente por pestaña y no se sincroniza.

### 3.5 Casos límite

- `localStorage` bloqueado, en modo privado estricto o con cuota agotada: el perfil funciona en memoria; `persistenciaDisponible` pasa a `false` y el panel avisa de que no se guardará al recargar. Si falla la lectura, se ignora el almacén sin romper la página.
- JSON corrupto, versión desconocida, comunidad/grado inexistente, valor fuera de `[0, escala]`, `viaAcceso` no textual: se descarta el perfil (se sobrescribirá al guardar).
- Perfil con un grado que la comunidad no ofrece (p. ej. Especialización en Galicia): no se aplica; el panel lo explica («Ese grado no está en esta comunidad»).
- Cambio futuro del baremo en la tabla: el `reglaId` guardado deja de coincidir con el actual → `perfil_obsoleto`; se pide reintroducir la nota en vez de reutilizarla. Si se cambia la semántica de una regla, hay que **cambiar también su `reglaId`**.
- Cambio de grado con comparación activa: se desactiva; no se convierte ni se recorta.
- Registros de otra escala en la misma tabla (p. ej. sin filtro de grado en comunidad con escalas mixtas): `no_comparable`, color neutro y recuento «N en otra escala (sin comparar)».
- Vías con el mismo nombre pero distinta semántica en el futuro: el emparejamiento es por etiqueta literal; si se quiere equivalencia semántica habrá que añadir un mapa explícito y documentado.

### 3.6 Móvil y escritorio

- **Escritorio**: toolbar con `Switch`, `Slider` y número clicable con lápiz que abre `MiNotaDialog` como hoja lateral; «Más filtros» incluye el bloque `BloqueMiNota` con «Editar».
- **Móvil/tablet**: barra fija con slider y número clicable cuando la comparación está activa; con el interruptor apagado se accede desde «Filtros» (bloque `Comparar con mi nota` con «Editar»). `MiNotaDialog` se presenta como hoja inferior (`Sheet side="bottom"`), con pie fijo y `safe-area-inset-bottom`. Controles táctiles de 40–44 px y campo de nota a 16 px en móvil para evitar el zoom de iOS. Al abrir el panel desde la hoja de filtros, esta se cierra para no apilar dos hojas de Radix.
- **Escritorio y móvil**: la franja de avisos (conflicto de URL, vía no disponible, cambios entre pestañas) se muestra encima de los resultados, con botones de acción y «Cerrar».

### 3.7 Accesibilidad

- `Sheet` de Radix con `SheetTitle`/`SheetDescription`; foco inicial en el campo de nota; trampa de foco, `Esc` y retorno de foco gestionados por Radix.
- Campo de nota con `<label>`, `inputMode="decimal"`, `autoComplete="off"`, `aria-invalid`, `aria-describedby` (ayuda y error) y error con `role="alert"`/`aria-live="polite"`.
- Interruptor con `aria-label="Comparar los cortes con mi nota"`; botones de edición con `aria-label` descriptivo («Editar mi nota», «Editar o borrar mi nota»); `ToggleGroup` de grado con `aria-labelledby`; `Select` de vía con `aria-label`.
- Estado nunca solo por color: «Entras / Al límite / Por encima / Otra escala» llevan texto; la procedencia de la nota («Guardada», «Del enlace», «Sin guardar») es texto.
- Avisos con `role="status"`/`aria-live="polite"`; al auto-aplicar el perfil se anuncia en una región `sr-only` («Se ha aplicado tu nota guardada: 8,50 sobre 10»).
- Eliminación con confirmación explícita dentro del panel (no depende de un color ni de un icono).

### 3.8 Textos principales

- Panel: «Mi nota»; «{Comunidad} · {Grado} · sobre {escala}. Se guarda solo en este dispositivo.»
- Campo: «Tu nota sobre {escala}»; ayuda: «Escribe la nota con la que compites en {Grado} o ajusta con el deslizador. Puedes usar coma o punto y hasta dos decimales.»; error: «Escribe una nota entre 0 y {escala}.»
- Incompatibilidad por escala: «Esta comunidad usa otra escala» + explicación del baremo (`meta.sistemaBaremo`) + «No la convertimos automáticamente para no darte una comparación engañosa.» + enlace «Consultar el baremo oficial».
- Incompatibilidad por grado: «Tu nota guardada es de otro grado» + explicación de que cambia el grado/baremo.
- Mismo número, distinto baremo: «Misma escala, baremo distinto» + «Puedes usar X sobre Y solo en esta consulta si estás seguro, o introducir tu nota para este baremo.»
- Botones: «Guardar y comparar» / «Guardar cambios», «Usar solo en esta consulta», «Guardar como mi nota», «Usar mi nota guardada (X/Y)», «Borrar mi nota guardada», «Sí, borrar», «Cancelar».
- Privacidad: «Tu nota y tu vía se guardan solo en este dispositivo (almacenamiento local). No se envían a ningún servidor. Si compartes el enlace de una consulta con la comparación activa, la URL incluirá la nota y los filtros activos.»
- Resumen de resultados: «Comparando con tu nota guardada 8,50 sobre 10 · Grado Superior.» o «Comparando con la nota de este enlace…».

---

## 4. Propuesta técnica (implementada)

### 4.1 Modelo de datos

`PerfilNota` (`src/lib/nota-perfil.ts:10-24`):

```ts
interface PerfilNota {
  valor: number;          // 0..escala, 2 decimales
  escala: number;         // 10, 16, 17, 22, 26, 28, 70, 80, 90…
  grado: Grado;           // basico | medio | superior | especializacion
  viaAcceso: string | null; // etiqueta literal de la comunidad de origen
  comunidadId: ComunidadId; // comunidad donde se introdujo
  reglaId: string;        // identidad del baremo (tabla de escalas)
  actualizadoEn: string;  // ISO 8601
}
```

- Almacenamiento: `localStorage["cortefp-nota-v1"] = { version: 1, perfil }`. Validación manual sin Zod (presupuesto JS), como `CompareProvider`. Se acepta coma o punto en la UI; internamente número redondeado a 2 decimales.
- Pausa: `sessionStorage["cortefp-nota-pausada"] = "1"`.
- `ReglaEscala` (`src/data/escalas.ts:19-26`): `{ comunidadId, grado, escala, reglaId, tipo: "simple" | "baremo", nombre }`. La tabla `REGLAS_ESCALA` (`escalas.ts:31-71`) está sincronizada con los datos mediante prueba. `getReglaEscala`, `getReglasComunidad`, `getReglasPorId`, `getContextosCompatibles` (`escalas.ts:94-123`).

### 4.2 API de store propuesta e implementada

**Contexto React** (`src/components/providers/NotaProvider.tsx:28-45`, `useNota()` en `:175`):

```ts
interface NotaContextValue {
  perfil: PerfilNota | null;
  hydrated: boolean;
  pausada: boolean;
  persistenciaDisponible: boolean;
  guardarPerfil(datos: DatosPerfilNota): PerfilNota | null;
  actualizarValor(valor: number): void;
  actualizarVia(viaAcceso: string | null): void;
  borrarPerfil(): void;
  pausar(): void;
  reanudar(): void;
}
```

**Funciones puras reutilizables** (sin React, aptas para «¿Dónde me da la nota?» y la calculadora):

- `src/lib/nota-perfil.ts`: `crearPerfilNota`, `normalizarNota`, `redondearNota`, `parsearNumeroNota`, `parsearPerfilNota`, `parsearAlmacenNota`, `serializarAlmacenNota`, `leerPerfilNota(storage?)`, `escribirPerfilNota(perfil, storage?)`, `leerPausaNota`, `escribirPausaNota`.
- `src/data/escalas.ts`: `getReglaEscala(comunidadId, grado)`, `getReglasComunidad`, `getReglasPorId`, `getContextosCompatibles(perfil)`.
- `src/lib/nota-compatibilidad.ts`: `crearContextoCompatibilidad`, `evaluarCompatibilidad(perfil, contexto)`, `perfilCompatible`. Resultado: `sin_perfil` | `compatible { perfil, viaAplicable }` | `incompatible { perfil, motivo, permiteMismoNumero }`, con motivos `grado_distinto`, `grado_no_disponible`, `escala_distinta`, `baremo_distinto`, `perfil_obsoleto`.
- `src/lib/nota-explorer.ts`: `obtenerContextoNota(comunidadId, opciones, grado)`, `evaluarPerfilEnContexto(perfil, contexto)`, `resolverNotaInicial({ comunidadId, opciones, gradoUrl, viaUrl, notaRaw, perfil, pausada, puedeAdoptarGrado })`. Tipos `NotaFuente = "url" | "perfil" | "manual" | null` y `AvisoNota`.

### 4.3 Matriz de compatibilidad

| Situación | Ejemplo | Resultado |
| --- | --- | --- |
| Mismo grado, escala y `reglaId` | Galicia GS 8,5/10 → Andalucía/Illes Balears/… GS 10 | **Compatible**: se aplica 8,5; vía literal solo si existe (en Baleares «Bachillerato» sí; en Andalucía no) |
| Mismo `reglaId` y grado en Ceuta↔Melilla | Ceuta GS 18,5/22 → Melilla GS /22 | **Compatible**; vía «Bachillerato» se aplica |
| Distinto grado aunque coincida escala | Galicia GS 10 → Galicia GM 10; Madrid GM 28 → Madrid GS 28; Cataluña GS 17 → GM 10; CyL GS 26 → GM 16; La Rioja GS 70 → GM 80 | **Incompatible** (`grado_distinto`): no se reutiliza; se pide nota del nuevo grado |
| Distinta escala | Galicia GS 8,5/10 → Madrid GS /28; CLM GM 10 → CLM Especialización 22 | **Incompatible** (`escala_distinta`): sin conversión; explicación y campo nuevo |
| Mismo número, distinto baremo | Ceuta/Melilla 22 frente a Castilla-La Mancha Especialización 22 (además cambia grado); caso futuro mismo grado/escala con otro `reglaId` | **Incompatible** (`baremo_distinto`): solo se puede confirmar «Usar solo en esta consulta» con el mismo número |
| Regla antigua | `reglaId` guardado ≠ regla actual de la misma comunidad y grado | **Incompatible** (`perfil_obsoleto`): reintroducir |

### 4.4 Estado URL y `localStorage`

- Se mantienen los parámetros existentes (`q`, `grado`, `familia`, `provincia`, `localidad`, `via`, `modalidad`, `turno`, `nota`, `sort`, `dir`, `pagina`, `registro`). No se añade ningún parámetro nuevo: la escala se deriva de comunidad + grado; `nota` se escribe con hasta 2 decimales.
- `notaFuente` es estado en memoria de `CommunityExplorer` (`"url" | "perfil" | "manual" | null`). No se serializa en la URL.
- La URL se escribe con `history.replaceState` (`CommunityExplorer.tsx:362-383`) y se actualiza `ultimoSearchRef` para evitar ecos con `cortefp:urlparams`.
- Al cambiar de pestaña/o recibir `cortefp:urlparams`, se vuelve a resolver la nota con `resolverNotaInicial` (salvo que la URL sea la que acabamos de escribir).
- La hidratación espera a `notaHydrated`; hasta entonces se renderiza el estado por defecto (sin perfil) y después se aplican URL/perfil, evitando desajustes de SSR.

### 4.5 Archivos creados/modificados

**Nuevos**

- `src/data/escalas.ts` — reglas de escala/baremo por comunidad y grado.
- `src/lib/nota-perfil.ts` — perfil, validación, lectura/escritura y pausa.
- `src/lib/nota-compatibilidad.ts` — compatibilidad y motivos.
- `src/lib/nota-explorer.ts` — contexto de nota, resolución URL/perfil y avisos.
- `src/components/providers/NotaProvider.tsx` — store React, persistencia y `storage`.
- `src/components/fp/MiNotaDialog.tsx` — panel de edición/borrado.
- `tests/nota.test.ts` — pruebas de escalas, perfil, compatibilidad, resolución y comparación.

**Modificados**

- `src/components/providers/AppProviders.tsx` — envuelve con `NotaProvider`.
- `src/components/fp/CommunityExplorer.tsx` — integración completa (resolución, fuentes, avisos, guardado, borrado, pausa, sincronización, `MiNotaDialog`, franjas de conflicto).
- `src/components/fp/FilterBar.tsx` — props `notaOrigen`/`onOpenMiNota`, número clicable con lupa/lápiz, «Editar» en hoja, texto de origen, formato compacto de 2 decimales.
- `src/lib/fp-utils.ts` — `getViasParaGrado`, `viasPorGrado` en `getOpcionesFiltro`, `compararNotaConUsuario` sin conversión lineal (`no_comparable`).
- `src/types/fp.ts` — `EstadoComparacionNota` con `no_comparable`, `OpcionesFiltro.viasPorGrado`.
- `src/lib/score-styles.ts`, `src/components/fp/ResultsTable.tsx`, `src/components/fp/DetailSheet.tsx` — estado neutro `no_comparable`, recuento «en otra escala (sin comparar)», sin diferencia inventada.
- `tests/fp.test.ts` — la prueba de conversión lineal pasa a exigir `no_comparable`.
- `README.md` — se actualiza el recuento de pruebas si aplica.

### 4.6 Rendimiento y presupuesto JS

- Sin dependencias nuevas. Todo usa React, Radix (`Sheet`, `Select`, `ToggleGroup`), Glisse (`Slider`, `Switch`) y utilidades existentes.
- No se importa Zod en cliente: la validación del perfil es manual (~40 líneas). `escalas.ts` es una tabla de 36 entradas sin dependencias.
- `MiNotaDialog` es un componente cliente pequeño que se renderiza junto a `CommunityExplorer` (solo en páginas de comunidad, que ya cargan FilterBar/Glisse); no usa Motion. El coste añadido es bajo (varios KB sin comprimir) y no afecta a Home/Catálogo/Comparador.
- El oyente `storage` es único en el provider; las escrituras se hacen por cambio de perfil (el deslizador actualiza el valor en cada evento, como ya hacía la URL). Si en el futuro se observa coste en arrastres, se puede estrangular la escritura con `requestIdleCallback`/temporizador sin cambiar la API.
- `getOpcionesFiltro` añade un `Set` por grado (4 como máximo) y un array ordenado; coste despreciable frente al recorrido de registros existente.

### 4.7 Dependencias nuevas

Ninguna. Se descarta añadir librería de estado global (Redux/Zustand/Jotai) o de validación en cliente: el patrón de providers de la casa (`ThemeProvider`, `CompareProvider`) cubre el caso y evita JS extra.

---

## 5. Datos y fuentes necesarias

- **Escalas y baremos actuales**: ya están en `data/ccaa/*.json` (campo `admision.escalaMaxima`), documentados en `README.md:176-188` y `src/data/ccaa-metadata.ts:46-59` (`BAREMO_GENERAL`, `BAREMO_MINISTERIO`, `BAREMO_MADRID`, `BAREMO_CLM`, `BAREMO_CYL`, `BAREMO_CATALUNA`, `BAREMO_RIOJA`). La tabla `src/data/escalas.ts` se contrasta automáticamente con los JSON en `tests/nota.test.ts`.
- **Portales oficiales**: `portalAdmision` y `portalOficial` de `ccaa-metadata.ts`; se enlaza el portal de admisión en el panel cuando la escala no es compatible. No se inventan URLs.
- **Pendiente de recopilar/verificar para la calculadora** (no existe en el repo y no se ha inventado):
  - Fórmulas y coeficientes oficiales completos por comunidad, grado, curso y vía (p. ej. desglose exacto de Madrid /28, Cataluña ×1,7, Castilla y León /26 y /16, La Rioja /70-90, Ceuta/Melilla /22, Castilla-La Mancha Especialización /22). Deben extraerse de las convocatorias oficiales enlazadas en `ccaa-metadata.ts`, con fecha de consulta y norma de referencia, y guardarse de forma estructurada y versionada por curso.
  - Significado oficial de los códigos de cupo (`Cupo A`, `Cupo 1A`, `1B`, `2A`…) de Andalucía, Aragón, Castilla-La Mancha, Castilla y León, Cataluña, Comunidad Valenciana, Murcia y Navarra (`README.md:241`). Sin esa fuente no se debe mapear automáticamente `Cupo A` a `Bachillerato` ni entre comunidades.
  - Notas de corte de Asturias, Extremadura y País Vasco: no hay listado público abierto; la UI debe seguir explicando el motivo (`motivoSinNotas`), sin cifras inventadas.
- **Cobertura de pruebas**: los datos actuales tienen una única escala por comunidad y grado; la prueba falla si aparece una mezcla inesperada, obligando a decidir cómo tratarla.

---

## 6. Riesgos y mitigaciones

- **Precisión orientativa / comparaciones engañosas**: se elimina la conversión lineal entre escalas; solo se compara con la misma escala numérica y contexto compatible. Las notas de corte siguen siendo orientativas y cambian cada curso; la fuente vinculante es el portal oficial (se enlaza en la UI y en el aviso legal del README). El panel muestra el baremo oficial de la comunidad cuando no se puede reutilizar.
- **Escalas autonómicas**: identidad de baremo explícita (`reglaId`) separada del número de escala; pruebas que sincronizan tabla y datos; `perfil_obsoleto` si cambia la regla; no se asume equivalencia de cupos.
- **Privacidad**: todo es local (`localStorage`/`sessionStorage`), sin peticiones de red ni analítica. Se advierte de que un enlace compartido con la comparación activa incluye `nota` (y filtros) en la URL. El botón de borrado elimina el perfil y la pausa. Si el almacenamiento está bloqueado, se avisa y no se finge persistencia.
- **Accesibilidad**: controles nativos/Radix con etiquetas, foco gestionado, `aria-live` en avisos, estados con texto además de color, objetivos táctiles ≥40–44 px, campo a 16 px en móvil, panel con título/descripción. El `viewport` bloquea zoom por decisión de producto existente (README:355); las pruebas manuales deben cubrir teclado, lector de pantalla y contraste.
- **Rendimiento**: sin Zod en cliente, sin dependencias nuevas, tabla pequeña; el `storage` listener es único. Riesgo bajo de hidratación resuelto esperando `hydrated` antes de aplicar URL/perfil.
- **Sincronización entre pestañas**: el evento `storage` no se dispara en la misma pestaña (se maneja por estado React) ni en `sessionStorage`; se documenta que la pausa es por pestaña. Si dos pestañas editan a la vez, gana la última escritura.
- **Búsqueda y filtros**: auto-aplicar el grado del perfil en URLs con `q`/`localidad`/etc. ocultaría resultados; por eso `puedeAdoptarGrado` solo es `true` con URL limpia o con grado explícito. Limitación conocida: activar manualmente el interruptor con grado vacío sí fija el grado del perfil (acción explícita).
- **Dependencia de datos oficiales futuros**: la calculadora no debe publicarse con coeficientes sin fuente; la tabla actual solo describe escalas y nombres de baremo, no calcula puntuaciones.

---

## 7. Plan de implantación por fases con estimación de esfuerzo

| Fase | Contenido | Esfuerzo | Estado |
| --- | --- | --- | --- |
| 0. Análisis y modelo | Revisión de código, datos, escalas y redacción de esta propuesta | 0,5 jornada | Hecho |
| 1. Núcleo puro | `escalas.ts`, `nota-perfil.ts`, `nota-compatibilidad.ts`, `nota-explorer.ts`, pruebas Vitest | 0,5–1 jornada | Hecho |
| 2. Store y UI de comunidad | `NotaProvider`, `MiNotaDialog`, integración en `CommunityExplorer`/`FilterBar`, avisos URL/perfil, `storage`, borrado, pausa, `no_comparable` | 1–1,5 jornadas | Hecho |
| 3. Integración con «¿Dónde me da la nota?» | Ruta/página que lea `useNota()`/`leerPerfilNota`, use `getContextosCompatibles(perfil)` y `evaluarCompatibilidad` por comunidad/grado, separe «compatibles» de «otras escalas» con enlaces a `/comunidades/[slug]?grado=…&nota=…` o aviso de introducir nota; estados vacío/sin perfil | 1–1,5 jornadas | Pendiente (fuera de este worktree; sin ruta todavía) |
| 4. Calculadora de baremo | Formulario por regla (`reglaId`), coeficientes oficiales verificados y versionados por curso, cálculo orientativo con desglose, botón «Guardar como mi nota» / «Usar solo en esta consulta» usando `crearPerfilNota`/`guardarPerfil` | 2–3 jornadas + recopilación oficial | Pendiente |
| 5. Pulido y medición | Auditoría axe, pruebas manuales teclado/móvil, medición de bundle, posible opción de múltiples perfiles por grado | 0,5 jornada | Pendiente recomendado |

Total estimado de lo implementado: ~2–3 jornadas. Cableado futuro (fases 3–4): ~3–4,5 jornadas más la verificación de fuentes oficiales.

---

## 8. Criterios de aceptación y pruebas

### 8.1 Criterios funcionales

- [x] Guardar una nota crea `cortefp-nota-v1` con valor, escala, grado, vía, comunidad, `reglaId` y fecha; recargar la conserva; borrarla la elimina.
- [x] Sin perfil, activar «Mi nota» no compara con el relleno del 70 %; abre el panel para introducir la nota.
- [x] Entrar en comunidad/grado compatible con URL limpia aplica el valor guardado, adopta el grado y aplica la vía literal si existe; si no existe, avisa y no filtra por ella.
- [x] Entrar en Madrid GS /28 con perfil Galicia GS /10 no aplica nada; el panel explica la diferencia de escala/baremo y no convierte. Igual para cambios de grado (Cataluña, Castilla y León, La Rioja, Madrid, Castilla-La Mancha…).
- [x] Una URL explícita `?nota=` prevalece y no modifica el perfil; se ofrecen «Guardar como mi nota» y «Usar mi nota guardada» cuando procede.
- [x] Una URL con `?nota=` fuera de rango o no numérica no se recorta en silencio; se avisa y no se aplica.
- [x] Cambiar de grado con comparación activa la desactiva sin arrastrar el valor.
- [x] Apagar el interruptor pausa la reaplicación automática en la pestaña; borrar el perfil la desactiva donde dependía de él.
- [x] Cambios en otra pestaña se reflejan en pestañas que usan el perfil; borrado o incompatibilidad desactiva la comparación con aviso.
- [x] Registros con escala distinta a la nota activa muestran «Otra escala» / recuento «en otra escala (sin comparar)», sin diferencia numérica.
- [x] Panel operable por teclado, con etiquetas, errores anunciados, foco inicial en el campo y objetivos táctiles adecuados.

### 8.2 Pruebas automatizadas ejecutadas

- `tests/nota.test.ts` (29 pruebas): sincronización de `REGLAS_ESCALA` con los 16 JSON reales y ausencia de reglas en las 3 comunidades sin datos; agrupación de baremos; contextos compatibles; creación/validación/parseo/almacenamiento/pausa; compatibilidad (misma regla, general-10 entre comunidades, Madrid /28, cambios de grado en Cataluña/CyL/La Rioja/Madrid/Galicia, Ceuta↔Melilla, baremo distinto, perfil obsoleto, grado no disponible); resolución URL vs perfil (URL explícita, auto-aplicación, vía no disponible, vía explícita, grado distinto, Madrid /28, grado inexistente, pausa, búsqueda con filtros sin grado, fuera de rango, inválida); comparación sin conversión lineal.
- `tests/fp.test.ts` (36 pruebas): se actualiza la antigua prueba de conversión lineal para esperar `no_comparable`.
- Total: **65 pruebas en 2 archivos** (verificado con `npm test`).

### 8.3 Pruebas manuales recomendadas (no automatizadas en este worktree)

- Navegador real: guardar en Galicia GS, abrir otra pestaña en Illes Balears GS y comprobar sincronización y cambio de valor; borrar en una y ver la otra desactivar la comparación.
- Recorrido móvil (320–390 px): abrir Filtros → activar Mi nota → panel inferior, teclado, error de rango, guardar, editar desde el número, borrar con confirmación.
- Lector de pantalla/teclado: foco al abrir/cerrar panel, orden de tabulación, anuncio de error y de aplicación automática, `Esc`.
- Compartir URL con `nota` y abrir en ventana limpia (sin perfil): debe mostrar la nota del enlace sin guardarla.

---

## 9. Decisiones abiertas / alternativas descartadas

- **Un único perfil activo** (frente a varios perfiles por grado/comunidad o una lista de perfiles): se elige simplicidad y coherencia con «recordar mi nota»; cambiar de contexto incompatible sustituye el perfil tras avisar. Alternativa futura: mapa de perfiles por `reglaId` con selector; la API `evaluarCompatibilidad` y la tabla lo admiten sin rediseño.
- **Auto-aplicar solo con URL limpia o grado explícito** (no en URLs con búsqueda/localidad/familia sin grado): evita ocultar resultados del buscador global; alternativa descartada: añadir filtro de grado siempre (rompía enlaces del buscador) o comparar sin filtro de grado (mezclaría notas de ESO y Bachillerato).
- **Conversion**: se descarta la conversión lineal entre escalas; no hay conversión automática entre baremos aditivos/multiplicativos. Solo se permite confirmar el mismo número para una consulta si la escala numérica coincide pero el `reglaId` no.
- **Emparejamiento de vías por etiqueta literal**: se descarta inventar equivalencias entre cupos (`Cupo A` ↔ `Bachillerato`) mientras no haya una fuente oficial en el repo. Decisión abierta: elaborar un mapa documentado por comunidad/curso si se recopila de convocatorias.
- **Pausa en `sessionStorage`**: se añade para que apagar el interruptor no se revierta al navegar en la misma pestaña; alternativa descartada: borrar el perfil al apagar (pérdida de dato) o no pausar (reaplicación molesta). La pausa no se comparte entre pestañas; si se quiere un «no comparar» global habría que decidir un flag en `localStorage`.
- **Borrado con confirmación en línea** (sin deshacer): suficiente para un dato local pequeño; alternativa futura: snackbar «Deshacer» de 5 s como el comparador.
- **Precisión de 2 decimales con deslizador de paso 0,1**: se conserva el deslizador cómodo y se permite escribir el valor exacto (hasta 2 decimales, como las notas de corte); alternativa descartada: mantener 1 decimal (perdería precisión de expedientes y de la futura calculadora).
- **Lectura de `localStorage` con validación manual sin Zod**: sigue el patrón de `CompareProvider` y el presupuesto JS del README; alternativa descartada: importar Zod en cliente (~120 KB).
- **Rutas futuras**: «¿Dónde me da la nota?» y la calculadora quedan pendientes de integrar en sus propios worktrees/rutas; este cambio no crea enlaces a rutas inexistentes ni rompe la navegación actual. Consumirán `useNota`, `getContextosCompatibles`, `obtenerContextoNota`, `evaluarCompatibilidad` y `crearPerfilNota`/`guardarPerfil`.
