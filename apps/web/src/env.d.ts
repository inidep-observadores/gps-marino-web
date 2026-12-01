/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/client" />

/** Versión de `package.json`, inyectada por Vite (`define`). */
declare const __APP_VERSION__: string
declare const __APP_COMMIT__: string
/** Instante de la compilación (ISO 8601). */
declare const __BUILD_TIME__: string
