/** Motivos por los que no se puede usar un archivo `.cubi`; la web los traduce. */
export type CubiErrorCode =
  | 'notSqlite'
  | 'notBackup'
  | 'damaged'
  | 'missingTable'
  | 'missingColumns'
  | 'newerVersion'

export class CubiError extends Error {
  constructor(
    readonly code: CubiErrorCode,
    /** Tabla, columnas o versión, según el código. */
    readonly detail: { table?: string; columns?: string[]; version?: number } = {}
  ) {
    super([code, detail.table, detail.columns?.join(', '), detail.version].filter((v) => v !== undefined).join(': '))
    this.name = 'CubiError'
  }
}
