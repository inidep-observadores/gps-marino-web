# CLAUDE.md — Kit a Bordo (Onboard Tools)

Réplica web de **Marine Onboard GPS** (Flutter, en `D:\Desarrollo\Flutter\Movil\Proyectos\marine_onboard_gps`) con el stack y el sistema de diseño de **Drone Forecast** (`D:\Desarrollo\_PROYECTOS\Drones\Drone Forecast`). Plan, decisiones y fases en `PLAN.md`: leerlo antes de agregar funciones. Para replicar una función, mirar primero cómo la resuelve la app Flutter (`lib/src/modules/...`) y cómo resuelve Drone Forecast la parte web equivalente.

**Nombre:** la app se llama **Kit a Bordo** en español (también al instalar y en el manual) y **Onboard Tools** en inglés (antes "GPS Marino"). Los identificadores internos siguen con `gpsm` / `gps-marino` (paquetes, claves de localStorage, base de datos, formatos de copia): **no renombrarlos**, se perderían datos o compatibilidad.

## Contexto de uso (condiciona todo el diseño)
Se usa **sobre todo en el teléfono, a bordo de buques de pesca y sin Internet** (funciona también en computadora). Por eso:
- **Nada puede depender de la red**: todo se genera y se guarda en el dispositivo (exportar, copias, ZIP, íconos, fuentes). Ninguna librería por CDN.
- **Los datos solo existen en el teléfono** hasta la etapa 2: copias de seguridad fáciles y visibles (aviso tras 7 días sin copia).
- **Táctil, una mano, barco en movimiento, guantes**: objetivos grandes, acciones abajo al alcance del pulgar, nada que dependa solo de gestos finos o de hover; la pulsación larga es un atajo, siempre hay botón equivalente.
- **Teléfonos modestos y listas largas** (miles de lances): dibujo incremental, `content-visibility`, `shallowRef` en listas grandes.
- Lectura a pleno sol y de noche (tema nocturno), teclados numéricos (`inputmode`) en coordenadas, velocidad y rumbo.

## Comandos (raíz, pnpm)
- `pnpm install` — dependencias del monorepo.
- `pnpm dev` — servidor de desarrollo de la web (Vite). En el navegador integrado: config `web` de `.claude/launch.json` (puerto 5180); `web-preview` sirve `dist/` en 4180 (service worker y modo sin conexión).
- `pnpm typecheck` / `pnpm test` / `pnpm build` — en todos los paquetes.
- `pnpm db:generate` — tras cambiar `apps/web/src/db/schema.ts`, genera la migración SQL (drizzle-kit). Nunca editar a mano una migración ya publicada: crear otra.

Antes de dar algo por terminado: `pnpm build && pnpm test`.

## Versiones y novedades
Cada push a `main` publica la app. **Sube la versión y suma su entrada todo cambio que le importe al usuario**: una función nueva, un cambio en cómo se usa algo, o un error que le impedía o dificultaba usar la app.
1. `apps/web/package.json` → `version` (SemVer; en `0.x`: MINOR = función nueva o cambio apreciable, PATCH = corrección. El paso a `1.0.0` lo decide el usuario).
2. `CHANGELOG.md` (raíz) → entrada nueva arriba, `## [x.y.z] - AAAA-MM-DD` con `### Agregado / Cambiado / Corregido`, en lenguaje de usuario (sin nombres de archivos ni de librerías). Se muestra en la app (Ajustes → Novedades).
3. `pnpm manual:pdf` (la portada lleva la versión).

**No llevan versión ni entrada** (se publican igual, sin aviso):
- los cambios solo internos (pruebas, documentación, refactorizaciones);
- los retoques menores: un detalle visual (quitar un adorno, un color, un margen), cambiar la redacción de un texto, ordenar algo de lugar sin cambiar cómo se usa.

Ante la duda: si el usuario no lo extrañaría ni lo notaría al leer Novedades, no va. Varias pequeñeces juntas pueden ir en una sola línea de la entrada de la próxima versión con cambios de verdad, si en conjunto se notan. No subir la versión solo para eso.

`tests/changelog.test.ts` falla si la entrada de arriba no coincide con `package.json`. El commit y la fecha de compilación se inyectan solos (`vite.config.ts`).

## Estructura
```
packages/shared/      TS puro (sin Vue ni Nest), con tests: dominio + esquemas zod (domain.ts), íconos/colores de marca
                      compatibles con Flutter (marks.ts), uuidv7 (ids.ts), búsqueda sin acentos (text.ts),
                      geometría esférica en Nm (geo.ts), formatos náuticos (format.ts), velocidad promedio y COG
                      derivados de posiciones (motion.ts), ruta/ETA/avance automático/avisos de arribo (navigation.ts),
                      orden/búsqueda/agrupado por día (waypointList.ts), copias MogData compatibles con Flutter
                      (backup.ts), exportadores GPX/KML/CSV (exporters.ts), geometrías del mapa: anillos, COG, ruta,
                      medición (mapGeometry.ts), capas GeoJSON/GPX con simplestyle, colores Garmin, etiquetas de
                      áreas con polylabel y elementos ocultos (layers.ts; el GPX recibe el parser XML inyectado),
                      teselas XYZ y estimación de descargas (tiles.ts), campo de viento: grilla, interpolación,
                      bandas en nudos, Beaufort y pedido a Open-Meteo (wind.ts), pronóstico de un punto con olas
                      (pointForecast.ts), derrota: cuándo grabar un punto, distancia, estadísticas y GPX (track.ts)
packages/cubicador/   TS puro (three + three-csg-ts), con tests: cubicación de pozos portada de la app Cubicador: figuras,
                      motor CSG, nivel de carga, calibración, factor de captura, espejo, estirar, cotas y lectura/migración
                      de archivos .cubi (ver PLAN.md §9)
apps/web/
  src/db/             schema.ts (Drizzle), migrations/ (generadas), migrations.ts (glob de Vite),
                      engine.ts (motor SQL síncrono sobre sqlite-wasm: lo usan el worker y los tests),
                      worker.ts (SQLite + OPFS opfs-sahpool, expuesto con Comlink), client.ts (Drizzle sqlite-proxy),
                      protocol.ts (API del worker, nombre de archivo por usuario)
  src/repositories/   waypoints, layers, settings (+ ruta activa), tracks, cubicador (buques, pozos, piezas y cotas): interfaz +
                      implementación Drizzle; reloj inyectable
  src/services/       geolocation (watchPosition → PositionSample; fuente intercambiable), simulatedGeo (solo desarrollo),
                      notify (notificaciones del sistema vía service worker + vibración),
                      files (ZIP con fflate, compartir con Web Share o descargar, leer copias .json/.zip)
  src/logic/          lógica pura de la web, con tests: waypointForm (grados-minutos-hemisferio, validaciones de Flutter)
  src/stores/         prefs (idioma y tema, localStorage), ui (vista por hash + hoja abierta + posición capturada),
                      database (base abierta + repos), gps (estado, muestras, velocidad/COG, Wake Lock),
                      navigation (ruta persistida, tramos, ETA, avance y avisos), waypoints, toast
  src/composables/    useTheme, useConfirm, useOnline, useMediaQuery, usePwaInstall, useNavItems, useFormat (formatos de
                      pantalla por idioma), useWakeLock, usePositionLog (registro rápido / registrar posición), storage
  src/components/     ui/ (BaseSheet, ConfirmDialog, CardSection, ReadoutTile, SegmentedControl, StatusPill),
                      ToggleRow; layout/ (AppHeader, AppNav, AppFooter, AppSheets, ConfirmHost, ToastHost, ConnectionBanner,
                      AppLogo); gps/ (PositionCard, NavigationCard, DestinationPicker);
                      waypoints/ (WaypointForm: alta y edición, WaypointRow, SelectionBar, ExportPanel, RestorePanel);
                      marks/ (MarkGlyph, MarkIconPicker, MarkColorPicker, markIcons: SVG de Font Awesome sin su librería);
                      panels/ (SettingsPanel, RouteSettings);
                      map/ (MapCanvas: MapLibre, siempre vía lazyMap; mapStyles: tipos de mapa y tokenColor;
                      mapImages: íconos y buque dibujados en canvas; offlineTiles: caché propio de teselas;
                      mapLayers: capas vectoriales en MapLibre; windParticles (canvas de viento), WindTimeControl,
                      OfflineMapsSection (descarga de zona); MapInfoPanel, MapFeatureCard, MapSettingsPanel, LayersPanel)
  src/layers/         baseLayers (grupos base empaquetados en public/layers, con su token de color)
  src/views/          GpsView, WaypointsView, MapView (por hash en App.vue, con KeepAlive)
  src/i18n/           es.ts (fuente de las claves) y en.ts (tipado contra es)
  tests/              Vitest en Node con SQLite real en memoria (tests/helpers/testDb.ts)
```

## Convenciones
- **Unidades internas:** velocidad en **nudos**, rumbo en grados 0–360, coordenadas en grados decimales WGS84, instantes en ms (UTC). Distancias de navegación en **millas náuticas** (1 Nm = 1852 m). Convertir solo al mostrar.
- **Formatos de la app original** (replicarlos): lat/lon `GG° MM,mmm' N/S/E/O` (grados con ceros a la izquierda como en un GPS: 2 cifras en latitud y 3 en longitud, `08° 15,008' S` / `057° 32,548' O`, así las dos líneas alinean al centrarlas), rumbo `000°`, velocidad `x.x kn`, distancia `x.xx Mn`.
- **Unidades por idioma:** siempre desde `units.*` de i18n, nunca literales. Milla náutica: `Mn` (es) / `Nm` (en); nudo: `kn` en ambos (símbolo ISO/OHI, no tiene abreviatura propia en español; el texto largo dice "nudos"/"knots"); oeste `O`/`W`; metros `m`, segundos `s`, minutos `min` (iguales). Los números salen con `useFormat` (o `formatNumber` en `i18n/numbers.ts` fuera de componentes): coma decimal en español y punto en inglés, también los minutos de las coordenadas. En el mapa, la escala es propia (`nauticalScale.ts`, porque la de MapLibre fija "nm") y los rótulos de los anillos usan `number-format` con el idioma; ambos se actualizan al cambiar de idioma. `tests/units.test.ts` falla si una cadena fija la unidad del otro idioma.
- **Datos locales:** toda entidad sincronizable lleva `id` UUID v7 (cliente), `created_at`, `updated_at`, `deleted_at` (borrado lógico) y `dirty`. Los repositorios marcan `dirty` y nunca borran filas físicamente (salvo la ruta activa y ajustes). Ver `PLAN.md` §3.3 y §3.7.
- **Íconos/colores de marca:** se guardan como clave (`'fishFins'`), no índice. El orden de `MARK_ICONS`/`MARK_COLORS` es el del enum de Flutter: no reordenar, agregar al final (las copias `MogData.json` usan índices). Los íconos posteriores a los 35 de Flutter (fauna marina, dibujos propios en `marks/faunaIcons.ts`) van en la copia con `markIcon` = pez (Flutter falla con un índice desconocido) y su clave en `iconKey`. El selector los muestra junto al pez, aunque en la lista estén al final.
- **Preferencias del dispositivo** (tema, idioma) en localStorage `gpsm.prefs.v1` (el script de `index.html` lo lee: si cambia la clave, actualizar ambos). **Ajustes que viajan con la cuenta** (mapa, rutas, capas base) en la tabla `settings` vía `SettingsRepository`.
- **Lógica nueva = test nuevo.** La lógica pura (navegación, formatos, parsers) va en `packages/shared` o en módulos sin Vue; no tocar la red ni el DOM desde ahí.
- **i18n:** toda cadena visible en `es.ts` y `en.ts`. No usar `|`, `@`, `{`, `$` literales salvo pluralización/interpolación intencional. Español neutro (tuteo, sin voseo ni regionalismos).
- Confirmaciones con `useConfirm()` + `ConfirmHost`, nunca `window.confirm`/`alert`.
- Fechas y horas con `ui/DateField.vue` y `ui/TimeField.vue` (máscara al escribir + calendario o selector propio en una hoja; lógica en `shared/dateTimeInput.ts`), nunca `<input type="date|time">`: el panel del navegador no respeta el tema nocturno.
- Sin secretos ni claves de API en el cliente.

## Diseño y estilos (heredado de Drone Forecast)
- Tailwind v4 sin config: todo en `src/style.css`. Tokens `--ds-*` por tema: `:root` (claro), `[data-theme='dark']`, `[data-theme='night']` (rojo tenue para el puente de noche). La variante `dark:` cubre oscuro y nocturno. **No usar colores de la paleta de Tailwind ni hex sueltos en componentes.**
- Clases semánticas (`card`, `readout`, `btn-*`, `chip`, `segmented`, `list`/`list-row`, `sheet`, `status-pill`, `bottom-bar`, `map-chip`...). Estado con `data-status="green|yellow|red|none"` y siempre con texto.
- Colores de grupos de capas: tokens `--ds-layer-*` (utilidades `bg-layer-*`, etc.), definidos en los tres temas. MapLibre no entiende `oklch`: convertir con `tokenColor` como en Drone Forecast (`components/spots/mapStyle.ts`).
- `useTheme().isDark` es verdadero en oscuro y nocturno (para elegir el estilo del mapa).
- Mobile-first; barra inferior en móvil y pestañas en el encabezado desde `md`.

## Cosas que hay que saber
- **Herramientas y Cubicador:** la barra principal tiene la pestaña "Herramientas" (`#/herramientas`, `views/ToolsView.vue`) que agrupa Brújula, Conversor, Beaufort y Cubicador (`TOOL_VIEWS` en `useNavItems.ts`; esas vistas dejan marcada la pestaña). El Cubicador se integra por fases (PLAN.md §9). `packages/cubicador` conserva los nombres en español de las tablas de la app original (`largo`, `tipo_figura`, `operacion`...) y no lleva textos de pantalla: los errores salen como códigos (`CsgIssue`, `CubiError`) y la web los traduce. Sus pruebas son las del original (`.js`) pasadas a Vitest. El estado está en `stores/cubicador.ts` (las confirmaciones y formularios son de la interfaz) y el cálculo 3D pasa siempre por `services/csgClient.ts`. El store importa Three.js: no importarlo desde módulos que se cargan al arrancar (`CubicadorView` carga `CubicadorWorkspace` aparte). El visor es `components/cubicador/viewer/engine.ts` (clase sin reactividad propia; `Viewer3D.vue` observa el store y llama a `refresh()`), dibuja bajo demanda y toma sus colores de `--ds-cube-*`. Verificar con el panel del navegador VISIBLE (usa `requestAnimationFrame`). Los paneles están en `components/cubicador/` (`CubicadorWorkspace` decide la disposición; buques y pozos en `RecordsSheet`/`RecordForm`; `DecimalInput` para todo número editable). La tabla de calibración se imprime con una copia en `body > .print-sheet` (CSS en `style.css`). La imagen PNG usa colores fijos (`IMAGE_THEMES` del paquete), no los del tema. El gizmo de Three.js trae colores puros: `recolorGizmo` en `engine.ts` los cambia por los del tema.
- **Carga inclinada (nivel de carga):** `level.ts` del paquete (`tiltPlane`, `shearLevel`, `cargoVolume`, `cargoOutline`; ±30° a lo largo, proa = +X, negativo = alta en popa). La altura es la del punto más alto y ahí pivota la superficie. La tabla de calibración es SIEMPRE horizontal y lo advierte. Ni altura ni inclinación se guardan. Portado del commit `cfa6d4f` de Cubicador; `fixtures/paridad-inclinada.json` son sus resultados.
- **Paridad con Cubicador:** `tests/paridad.test.js` del paquete compara volumen, nivel y calibración de `fixtures/paridad.cubi` con lo que calculó la app original. Si falla, se corrige el cálculo; los archivos de `fixtures/` no se regeneran desde este paquete.
- **Bolso de marea (`#/bolso`, en Herramientas):** lista base en `shared/seaBagCatalog.ts` (ids estables: las marcas se guardan por id, no renombrarlos; el texto va en es y en ahí mismo, con las palabras de la planilla original; `consult` = se consulta en cada marea) y lógica pura en `shared/seaBag.ts`. El estado es un JSON en `settings` (`tools.seaBag`, `stores/seaBag.ts`), así entra en la copia completa. Vista `views/SeaBagView.vue` y `components/seabag/`. «Para pedir» (`seaBagOrders`, se comparte como texto), «Último vistazo» y vencimientos (`seaBagExpiry`; las fechas son texto `AAAA-MM-DD`, sin zona). El ictiómetro y sus tornillos están ocultos porque el INIDEP todavía no tiene (entrega regla metálica y cinta métrica): se reactivan con `MEASURING_BOARD_AVAILABLE` en el catálogo (y ajustar las cuentas de `seaBag.test.ts`).
- **Copia completa (Ajustes):** ZIP con `gps-marino.json` (`shared/fullBackup.ts`, esquema zod), `MogData.json` (para Flutter) y `Cubicador.json`. `repositories/backup.ts` exporta e importa toda la base en una transacción; `services/fullBackup.ts` suma las claves de `localStorage` de `DEVICE_KEYS` y, al restaurar, la app se recarga. **Todo dato nuevo que se guarde debe entrar en la copia** (tabla → `repositories/backup.ts` y esquema; clave de localStorage → `DEVICE_KEYS`) con su caso en `tests/fullBackup.test.ts`; si una versión vieja no pudiera leerla, subir `FULL_BACKUP_VERSION`. No incluye las teselas de mapas.
- **Copias del Cubicador:** la forma portable es `CubicadorData` (`@gpsm/cubicador/data`, sin Three.js: se puede usar desde módulos de arranque). Sirve para `Cubicador.json` (dentro del ZIP de `MogData.json`), las copias automáticas (`services/cubicadorBackup.ts`, antes de borrar o reemplazar) y los `.cubi` (`services/cubiFiles.ts`, solo desde el módulo). `repo.importData` combina (no duplica por id ni por contenido, no pisa lo existente) o reemplaza en una transacción; después se avisa con `cubicadorImported`.
- **PDF del manual (portado de Cubicador):** `components/manual/manual.es.pdf` se genera desde el mismo `manual.es.md` con `pnpm manual:pdf` (`apps/web/scripts/manual-pdf/`: `generate.mjs` usa Chrome o Edge instalados con `puppeteer-core`; `styles.css` es el maquetado A4 con portada, encabezado, pie y un capítulo por página). **Al cambiar el texto, las imágenes, el maquetado o la versión hay que regenerarlo y subir el PDF con su `.json`** (huella de las fuentes): `tests/manualPdf.test.js` falla si no, y además revisa cada página (`review.mjs`: páginas casi vacías, títulos sueltos, márgenes, índice, marcadores). Si una regla falla, ajustar los saltos de página al final de `styles.css` y mirar las páginas; para probar sin tocar el publicado: `node scripts/manual-pdf/generate.mjs salida.pdf`. La línea "> **Dónde leer este manual:**" no sale en la app ni en el PDF. En la app se descarga con el botón PDF del manual (precacheado, funciona sin conexión).
- **Manual de uso (toda la app):** `components/manual/manual.es.md` (solo español), imágenes en `img/` (se precachean, incluidos los `.jpg`). Se abre con el "?" del encabezado o F1 (hoja `manual` en `AppSheets`, cargada aparte) en el capítulo de la vista actual (`chapters.ts`). **Toda función nueva o cambio de interfaz actualiza su capítulo y sus capturas**; `tests/manual.test.ts` falla con anclas o imágenes rotas o sobrantes y con vistas sin capítulo. Las capturas se hacen en `http://manual.localhost:5180` (base propia vacía, no toca los datos de desarrollo). Buscador en `logic/manualSearch.ts`.
- **SQLite en el navegador:** `@sqlite.org/sqlite-wasm` en un worker con el VFS `opfs-sahpool` (no requiere COOP/COEP). Un solo contexto puede abrir el pool: con la app abierta en dos pestañas del mismo origen, la segunda cae a una base **en memoria** y Ajustes lo informa (`DbInfo.fallbackReason`). Pendiente: coordinar pestañas (Web Locks) si molesta.
- `@sqlite.org/sqlite-wasm` está excluido de `optimizeDeps` (localiza su `.wasm` relativo al módulo). El `.wasm` se precachea para abrir sin conexión; los workers `sqlite3-worker1` y `sqlite3-opfs-async-proxy` que emite el paquete no se usan y se excluyen del precache.
- Las migraciones se aplican en el worker al abrir la base (`engine.migrate`, tabla `__migrations`), no con el migrador de Drizzle (lee del sistema de archivos).
- En desarrollo, `window.__gpsm` da acceso a `database`, `gps`, `navigation` y `waypoints` desde la consola.
  **El navegador integrado no tiene GPS:** `const sim = __gpsm.simulate({ lat: -38.05, lon: -57.5, speedKn: 8, courseDeg: 135, reportMotion: false })`
  pone un buque simulado (con `reportMotion: false` llegan sin velocidad ni rumbo, como en iOS, y se prueban los derivados);
  `sim.set({ speedKn: 120 })` acelera para probar el avance de ruta. Con el panel del navegador oculto las capturas llegan
  desfasadas (animaciones en pausa): verificar estado por DOM/JS.
- **GPS (fase 1):** velocidad = promedio de las últimas 10 muestras (como Flutter); si el dispositivo no informa velocidad o rumbo
  se derivan de posiciones más alejadas que el ruido (`2 × precisión`, mín. 15 m), no de la anterior (a 1 Hz el avance es menor que
  la precisión). `stale` tras 15 s sin fix. Arranque automático solo si el permiso ya estaba concedido. Wake Lock mientras el GPS está activo.
- **Ruta:** `stepRoute` (shared) decide aviso y avance en cada fix: llegada a 0,1 Nm o "línea de través" (≤ 0,27 Nm, > 1 kn, diferencia
  rumbo/marcación > 110°); el último punto nunca se quita solo. ETA = distancia total / velocidad promedio. Ajustes de aviso en `settings`
  (`route.arrival`). Notificación del sistema si hay permiso + aviso en pantalla siempre.
- **Ubicaciones (fase 2):** formulario único `WaypointForm` para alta ("Registrar posición"), alta desde cero ("Nueva ubicación": `ui.openBlankWaypoint()`, coordenadas vacías con hemisferios S/O, botón flotante `.fab` en el teléfono y botón en la tarjeta desde `md`) y edición; las hojas pueden
  pedir confirmación antes de cerrarse con `useCloseGuard` (X, fondo, Escape). Selección múltiple con botón o pulsación
  larga (`useLongPress`); al salir de la pestaña se limpia. Orden y sentido se guardan en `settings` (`waypoints.list`).
- **Copias:** formato `MogData.json` de Flutter (fecha en µs como texto, íconos/colores por índice, también `icon`/`color`
  de copias viejas) + `uuid`/`updated` propios (Flutter los ignora). Exportar copia = ZIP con `MogData.json` adentro (lo que
  busca Flutter al restaurar). Restaurar: combinar (sin duplicar por `uuid` o por instante+posición) o reemplazar
  (con confirmación), en una sola transacción (`importMany`). Fecha de la última copia en `settings` (`backup.lastAt`).
- **Compartir archivos:** Chrome para Android no comparte GPX/KML/JSON/ZIP con Web Share (solo algunos tipos): `canShareFile`
  se consulta por archivo y si no se puede se descarga. El navegador integrado no tiene Web Share. No hacer clic en
  "Guardar archivo" al verificar (descarga un archivo en la máquina del usuario): verificar armando el archivo por JS.
- **Mapa (fase 3):** `MapView` a pantalla completa (sin márgenes ni pie; `.map-screen` resta encabezado y barra inferior).
  Un solo mapa: `MapCanvas` lee los stores y registra en `stores/map` un `controller` (zoom, centrar). Cursor = centro del
  mapa; la medición marca puntos bajo el cursor. Ajustes en `settings` (`map.settings`), cámara en localStorage
  (`gpsm.map.camera.v1`, propia del dispositivo). Las capas propias se vuelven a agregar en cada `style.load`.
  - **Tipos:** estándar = **Argenmap** (IGN; raster TMS `capabaseargenmap` / `argenmap_oscuro` según el tema; nombres en español, p. ej. "Islas Malvinas (Arg.)"; eje Y invertido → `scheme: 'tms'`; hasta z18; atribución al Instituto Geográfico Nacional obligatoria; sus respuestas traen `no-store` pero el service worker las guarda igual, caché `map-argenmap-tiles`); vectorial = OpenFreeMap (claro/oscuro); satélite e híbrido = Esri World Imagery (+ referencias);
    "Terreno" = batimetría Esri Ocean (datos hasta z10, por eso `maxzoom: 10`). Señales náuticas: OpenSeaMap (opcional).
  - **Descarga por zona:** baja Argenmap (tope 4000 teselas, ~30 KB c/u) o, si el tipo elegido es "Vectorial", OpenFreeMap (8000); ver `SOURCE_LIMITS` en `offlineTiles.ts`.
  - **Sin conexión (vectorial):** las teselas de OpenFreeMap llevan la VERSIÓN del planeta en la URL y cambia seguido: con el caché del
    service worker lo guardado dejaría de encontrarse. Por eso el estilo se reescribe al protocolo `ofm://` y
    `offlineTiles.ts` guarda cada tesela con clave sin versión (caché primero, tope `MAX_TILES`). Estilos, TileJSON,
    fuentes y sprites: service worker (StaleWhileRevalidate); raster Esri/OpenSeaMap: service worker (CacheFirst).
    Sin estilo guardado se usa un estilo local vacío y lo propio (buque, ruta, ubicaciones) se sigue viendo.
  - El código del mapa va en un fragmento aparte pero SE PRECACHEA (al revés que en Drone Forecast).
  - Íconos de ubicaciones: se registran con `ensureMarkImages` al armar las capas (`styleimagemissing` falla al cambiar
    de estilo). Las etiquetas van en otra fuente que los íconos: si faltan glifos sin conexión, MapLibre descarta todos
    los símbolos de la tesela de esa fuente.
  - **Verificar con el panel del navegador VISIBLE** (`mcp__ccd_view__show_pane` preview): oculto, no corre
    `requestAnimationFrame` y MapLibre no termina de cargar el estilo (parece un error y no lo es). En desarrollo
    `window.__map` es la instancia de MapLibre.
- **Capas (fase 4):** grupos base en `apps/web/public/layers/` (copiados de `assets/geojson` de Flutter; se PRECACHEAN y
  sirven de mapa de respaldo sin conexión). Visibilidad por grupo en `settings` (`layers.base`, claves de Flutter) y
  etiquetas de áreas en `layers.labels` (encendidas por defecto; letra de 14 px en z4 a 26 px en z10, con halo, centradas con polylabel y sin ocultarse por solapamiento). Importadas: GeoJSON/GPX/ZIP (primer archivo válido), contenido en SQLite,
  nombre repetido → confirmar sobrescribir. El nombre se puede cambiar tocándolo en la lista de Capas (edición en la propia fila; `layers.rename` + `logic/layerName.ts`: no vacío y distinto de las demás capas, sin distinguir mayúsculas). Estilos de Flutter: áreas generales sin relleno, demás grupos base al 15 %,
  importadas lo de simplestyle o 25 %; veda punteada. Se parsea con color por defecto VACÍO y cada elemento lleva `_tok`
  (token de color): MapLibre resuelve el color con el tema actual (`colorExpr` en `mapLayers.ts`).
  Tocables: líneas y puntos (las áreas no, como en Flutter). Ocultar un elemento de una capa importada lo atenúa; si es
  una línea, también los puntos de sus extremos (`relatedFeatureIds`). Ids de elementos: `<capa>|<n>[|<parte>]`.
- **Nombres de las capas base:** cada elemento de `public/layers/**.geojson` debe llevar `name` (título de la ficha) y, si aplica, `description`; si falta, la ficha dice "Elemento seleccionado". Al agregar o reemplazar un archivo, sumar su regla en `apps/web/scripts/normalize-layers.mjs` y ejecutarlo (`node apps/web/scripts/normalize-layers.mjs`, idempotente); `tests/baseLayerNames.test.ts` falla si queda un elemento sin nombre. Vieira guarda la letra de la unidad en `label` (la usa `areaLabel`).
- **No usar `map.isStyleLoaded()` para decidir si actualizar capas:** da falso mientras se bajan teselas. `MapCanvas`
  usa su propia marca `overlayReady` (verdadera tras `style.load` + `addOverlay`).
- **Viento (fase 5):** capa más del diálogo de Capas (`stores/wind.ts`, `settings` clave `layers.wind`). Una grilla de ~48
  puntos de Open-Meteo con TODAS las horas en un solo pedido (`buildWindGridUrl`): cambiar de hora no usa la red; solo se
  vuelve a pedir si el mapa sale de la grilla o se acerca mucho. Animación en un canvas encima del mapa
  (`windParticles.ts`, portado de Drone Forecast; colores por nudos: <10 / 10–21 / 21–33 / >33). Con la capa encendida y sin cursor, un aro con punto (`.map-wind-marker`) marca el punto del que salen los datos del encabezado (el centro del mapa); con el cursor visible lo marca la mira. `WindTimeControl` (días,
  deslizador, reproducir, "Ahora") solo aparece con la capa encendida. Horas elegibles: desde la hora actual (`logic/windTime.ts`).
  Sin conexión: service worker NetworkFirst para `api.open-meteo.com` (4 días) + se conserva la última grilla en memoria; la
  fecha de la respuesta (`Date`) indica de cuándo es el pronóstico. Atribución obligatoria: "Datos: Open-Meteo.com"; uso gratuito
  solo NO comercial. El canvas está `hidden` con la capa apagada: al encender hay que `resize()` antes de sembrar partículas.
- **Intensidad del viento en colores** (en el código, `heat`; en pantalla NO llamarlo "mapa de calor": se confunde con temperatura): opción apagada por defecto (`settings` `layers.windHeat`). `shared/windHeat.ts` pinta el campo (filas en Mercator) y `MapCanvas.syncHeat` lo pone como fuente `image` debajo de la cuadrícula; colores en los tokens `--ds-heat-0..8` (el nocturno, solo rojos), uno por cada valor de `WIND_HEAT_STOPS_KN`. Con él encendido, partículas y flechas usan `--ds-heat-flow` y la leyenda es la escala continua.
- **Isobaras:** opción de la capa de viento, apagada por defecto (`settings` `layers.isobars`). La presión (`pressure_msl`) viene en el mismo pedido de la grilla (`WindGrid.pressure`, `NaN` si la respuesta guardada no la trae). `shared/isobars.ts` suaviza la grilla (Catmull-Rom) y traza con marching squares; separación adaptativa 0,5/1/2/4 hPa. `MapCanvas` las dibuja (fuentes `isobars` e `isobars-labels`) y `WindTimeControl` muestra la presión del centro y la separación.
- **Estilo del viento:** en el diálogo de Capas, con la capa encendida, un selector "Partículas / Flechas" (`layers.windStyle` en `settings`, `stores/wind.ts: windStyle`). Las flechas (`windBarbs.ts`, barbas meteorológicas: pluma corta 5 kn, larga 10, triángulo 50; círculo < 2,5 kn; `windBarbParts` en shared) usan el MISMO canvas que las partículas y son estáticas: se redibujan al terminar de mover el mapa o cambiar la hora (`showWind` en `MapCanvas`). El asta apunta hacia donde se origina el viento; las plumas, a la derecha del asta en el hemisferio norte y a la izquierda en el sur (convención OMM, `windBarbSide`).
- **Cuadrícula (graticule):** líneas punteadas suaves de latitud y longitud con la graduación en los bordes izquierdo (paralelos) y superior (meridianos). Se activa y se elige la resolución en el diálogo de Capas (`map.settings.graticule`: `show` y `mode` = adaptativa / 1° / ½°; por defecto encendida y adaptativa). La matemática pura está en `shared/graticule.ts` (`graticuleStep`: adaptativa = el paso más fino que deja las líneas a ≥ 90 px; los modos fijos suben de paso si quedarían líneas a < 28 px; nunca baja de 1′; etiquetas `38°S` o `38°30′S`) y `MapCanvas` la recalcula en cada `move` (fuentes `graticule` y `graticule-labels`, separadas como las demás etiquetas por las fuentes tipográficas sin conexión).
- **Mapas sin conexión por zona:** `OfflineMapsSection` (en Configuración del mapa) baja las teselas de la vista (+15 % de
  margen) hasta z9/11/13 con tope de 8000 teselas; 6 en paralelo, cancelable, se corta si se cae la red.
- **Pronóstico de punto (fase 6):** botón "Pronóstico" del mapa → hoja con lecturas de la hora elegida y dos gráficos SVG a mano
  (`forecast/HourlyChart.vue`: viento y ráfagas en nudos, olas y mar de fondo en metros; tocar el gráfico elige la hora y
  mueve el cursor de ambos). Dos pedidos en paralelo: Open-Meteo Forecast y **Marine** (`marine-api.open-meteo.com`); si el
  punto está en tierra o sin cobertura marina, las olas quedan en `null` y solo se muestra el viento. Ambos dominios van por
  el service worker (NetworkFirst, 4 días): sin conexión se ve el último pronóstico de ESE mismo punto.
- **Derrotas (pestaña "Derrotas", `#/derrotas`):** `views/TracksView.vue` lista las derrotas guardadas (grabadas o importadas): reproducir, mostrar/ocultar en el mapa, renombrar en la fila, exportar GPX o GeoJSON, borrar, importar. El panel de Capas solo trae un acceso a esa pestaña. Importar (`services/trackFiles.ts` + `shared/trackImport.ts`): GeoJSON, GPX o ZIP; en un ZIP se prefiere un `.dbf` (tabla de un shapefile con Fecha, Latitud, Longitud, Velocidad y Rumbo por punto: así viene el ZIP de gestión de mareas, cuyo `.geojson` solo trae la línea y aporta el nombre) y se saltean los `.json` de otra cosa. El GeoJSON lee horas (`coordTimes`, `times`, `coordinateProperties.times`, o puntos sueltos con `fecha`/`hora`/`time`), velocidad (`speeds`, `velocidad`...) y rumbo (`courses`, `rumbo`...); sin horas usa `fechaInicio`/`fechaFin` (reparto por distancia) o 8 kn desde el inicio. Las horas sin zona se toman en la del dispositivo. `trackToGeoJson` exporta en ese mismo formato (ida y vuelta sin pérdida). Reproducción (`stores/trackPlayer.ts` + `shared/trackPlayback.ts` + `map/TrackPlayerBar.vue`): una sola derrota activa (`tracks.playingId`, deja de salir en `drawn`), velocidades ×1 a ×86400 con − / + (inicial: la que la recorre en ~2 min), slider, seguir al buque; el mapa dibuja lo recorrido continuo, lo que falta punteado y el buque con rumbo (fuentes `trackplay*`). Con el reproductor abierto no se muestra el selector de viento. En desarrollo: `__gpsm.player`.
- **Derrotas grabadas:** tablas `tracks` + `track_points` (migración 0001). `stores/tracks.ts` graba mientras el GPS está activo
  (`shouldRecord`: cada 20 m, o 8 m si hay giro de 20°, mín. 3 s, descarta precisión peor que 50 m), guarda de a 10 puntos o
  30 s y al ocultar la app. Si el GPS se apaga, la derrota se cierra; si la app se cierra grabando, al abrir se cierra con su
  último punto. Se dibujan en el mapa (azul; la que se graba, en rojo), se exportan en GPX desde el panel de Capas.
- **Instalar la app (PWA):** replica Viaja MDP. `startPwaInstall()` (main.ts, antes de montar) captura `beforeinstallprompt`; `layout/InstallPrompt.vue` (en `AppSheets`) sugiere instalar 3 s después. "Ahora no" o cerrar la hoja = silencio de 24 h (`gpsm.install.snoozed`, instante en ms); "No volver a mostrar" = silencio permanente (`gpsm.install.muted`); ambas en localStorage del dispositivo. Ajustes → "Instalar la app" ignora ambos silencios. Ya instalada (display-mode) no se sugiere; iOS muestra los pasos de "Compartir". Reglas puras en `logic/installPrompt.ts`.
- **Instrumentos y halo de estado (diseño de Drone Forecast):** la pestaña GPS lleva un velocímetro en arco (`gps/SpeedGauge.vue`) y una rosa con aguja de rumbo (`gps/CompassDial.vue`, la misma se usa en Navegación para el rumbo al destino); geometría pura en `logic/geometry.ts` (`polar`, `arcPath`, `shortestRotation`: la aguja gira por el camino corto; `niceSpeedMax`: el fondo de escala crece con la velocidad). `CardSection` acepta `status` y dibuja un halo del color del estado arriba; `GpsView` tiñe el fondo de la página con `body[data-status]` según el estado del GPS (`logic/gpsStatus.ts`) solo mientras esa pestaña está activa. Las tarjetas son contenedores (`@container`): `@2xl` pone lecturas e instrumentos lado a lado; Ubicaciones usa `.dashboard` (controles fijos a la izquierda y lista a la derecha desde `lg`).
- **Diálogos y paneles:** las secciones de Ajustes, Capas, Configuración del mapa, formulario de ubicación y pronóstico usan `.panel-section` (tarjeta suave con título `eyebrow` e ícono); `.sheet-header` lleva un halo de acento. `.segmented` es una grilla (con 4 opciones usa `max-sm:grid-flow-row max-sm:grid-cols-2`). En el mapa, los botones de herramientas van en `.chip-strip` (una fila que se desplaza de lado, con difuminado) "Cancelar destino" vive en el panel de información de arriba (`MapInfoPanel`: una ✕ junto a la ruta y un botón con texto al desplegarlo, con confirmación) y no en esta fila, para que los tres botones entren en un teléfono; y la escala está en `bottom-right` (la franja de abajo, junto a la atribución, queda libre de botones).
- **Conversor (pestaña "Conversor", `#/conversor`):** `views/ConverterView.vue` con tarjetas de coordenadas (`CoordinateAxis.vue`: grados decimales ⇄ grados y minutos ⇄ grados, minutos y segundos, latitud y longitud, hemisferio aparte; "Usar mi posición"), profundidad (m ⇄ braza náutica 1,8288 m), distancia en dos grupos (Mn ⇄ km; m ⇄ cable = 185,2 m = 0,1 Mn), velocidad (kn ⇄ km/h ⇄ m/s) y presión (hPa ⇄ mmHg, 1 mmHg = 1,33322387415 hPa; sin milibares: son idénticos a hPa). Se escribe en cualquier campo y los demás se recalculan (`UnitConverter.vue`). Las cuentas están en `shared/units.ts` (`CONVERSION_GROUPS`, `convertAll`, `parseNumber` que acepta coma o punto, y `coordForms`) con tests; para agregar una unidad se suma a `CONVERSION_GROUPS` y a las etiquetas `converter.units.*`.
- **Brújula (`#/brujula`, en Herramientas):** `views/CompassView.vue` + `components/compass/CompassRose.vue` + `composables/useCompass.ts`; las cuentas (rumbo desde alpha/beta/gamma con compensación de inclinación y giro de pantalla, iOS `webkitCompassHeading`, filtro) están en `shared/compass.ts` con tests. Norte **magnético** (sin declinación). Android usa `deviceorientationabsolute` (los ángulos relativos se descartan); iOS pide permiso con un toque. El sensor se escucha solo con la vista a la vista. Para probar sin sensor: `setInterval(() => dispatchEvent(new DeviceOrientationEvent('deviceorientationabsolute', { alpha: 225, beta: 0, gamma: 0, absolute: true })), 50)` (rumbo 135°; la emulación apaisada suma el giro de pantalla).
- **Escala de Beaufort (pestaña "Beaufort", `#/beaufort`):** `views/BeaufortView.vue`: detalle de la fuerza elegida (ilustración del mar, nombre, nudos y km/h, altura de ola probable y máxima, estado del mar), cinta 0–12, búsqueda por nudos y tabla completa; en escritorio el detalle queda fijo a la izquierda. La tabla (OMM) vive en `shared/beaufort.ts` (`BEAUFORT_SCALE`, `beaufortFromKnots`, `beaufortKmh`, `beaufortTone`: verde 0–3, ámbar 4–5, naranja 6–7, rojo 8–12) y `beaufortForce` del mapa la reutiliza; los nombres salen de `wind.beaufort.*` y las descripciones de `beaufort.sea.*` ("corderitos" = espuma sobre las crestas). El dibujo es SVG puro y determinista (`logic/seaWaves.ts` + `beaufort/SeaScene.vue`, espuma con el token `--ds-foam`). `BeaufortBadge` muestra la fuerza junto a los nudos en el Conversor (ranuras `beside`/`below` de `UnitConverter`).
- `typescript` fijado en 5.x por `vue-tsc`. pnpm rechaza versiones publicadas hace poco (`minimumReleaseAge`): fijar una versión con al menos un par de semanas en vez de agregar excepciones.
- Íconos PWA (`public/*.png`) generados desde `public/icon.svg` con Chrome headless (el maskable con la marca al 72 %).
- En la web no hay GPS en segundo plano: con la pantalla apagada o la pestaña oculta el navegador suspende la geolocalización. Decisión: no hace falta (se usa Wake Lock mientras se navega).
