/**
 * Archivos del Cubicador que se importan o exportan desde el módulo. Importa Three.js (migraciones y volúmenes): solo
 * desde los componentes del Cubicador. SQLite se carga recién al usarlo, en memoria.
 */
import { GEOMETRY_TYPES, initTables, nombreRespaldo, openFromBytes, prepararRespaldo, firmar, setSchemaVersion, sqlJsCompat } from '@gpsm/cubicador'
import { CUBICADOR_FILE_NAME, parseCubicadorJson, readCubiData, writeCubiData, type CubicadorData } from '@gpsm/cubicador/data'
import { readZipEntry } from './files'

async function loadSqlite() {
  const { default: init } = await import('@sqlite.org/sqlite-wasm')
  return init()
}

/**
 * Lee un `.cubi` de la app Cubicador (aplicando sus migraciones en memoria), una copia ZIP de GPS Marino o su
 * `Cubicador.json`. Se decide por el contenido: en el teléfono la extensión a veces cambia.
 */
export async function readCubicadorFile(file: File): Promise<CubicadorData> {
  const bytes = new Uint8Array(await file.arrayBuffer())
  const head = String.fromCharCode(...bytes.subarray(0, 15))
  if (head === 'SQLite format 3') {
    const sqlite3 = await loadSqlite()
    const prepared = await prepararRespaldo(sqlite3, bytes, { exigirFirma: true })
    const db = sqlJsCompat(sqlite3, openFromBytes(sqlite3, prepared.bytes))
    try {
      return readCubiData(db)
    } finally {
      db.close()
    }
  }
  if (head.startsWith('PK')) {
    const json = await readZipEntry(file, CUBICADOR_FILE_NAME)
    return parseCubicadorJson(json ?? '')
  }
  return parseCubicadorJson(new TextDecoder().decode(bytes))
}

/** Un `.cubi` que la app Cubicador puede restaurar. */
export async function makeCubiFile(data: CubicadorData): Promise<File> {
  const sqlite3 = await loadSqlite()
  const db = sqlJsCompat(sqlite3, new sqlite3.oo1.DB(':memory:'))
  try {
    initTables(db)
    writeCubiData(db, data, (b) => GEOMETRY_TYPES[b.tipo_figura].calculateVolume(b))
    setSchemaVersion(db)
    firmar(db)
    // Tipo genérico: así ningún navegador le cambia la extensión
    return new File([db.export() as BlobPart], nombreRespaldo(), { type: 'application/octet-stream' })
  } finally {
    db.close()
  }
}
