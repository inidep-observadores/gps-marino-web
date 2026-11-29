import type { Database, Sqlite3Static, BindingSpec } from '@sqlite.org/sqlite-wasm'

import { CubiError } from './errors'

export interface SqlJsDb {
  exec(sql: string): { columns: string[]; values: unknown[][] }[]
  run(sql: string, params?: unknown[]): SqlJsDb
  prepare(sql: string): SqlJsStatement
  export(): Uint8Array
  close(): void
}

export interface SqlJsStatement {
  bind(params: unknown[]): boolean
  step(): boolean
  getAsObject(): Record<string, unknown>
  run(params?: unknown[]): void
  free(): void
}

/**
 * Adaptador: expone una base `oo1.DB` de @sqlite.org/sqlite-wasm con la API
 * mínima de sql.js que usan schema.js y migrations.js (exec, run, prepare).
 * Así el esquema y las migraciones funcionan igual en el worker de la app y en
 * las pruebas, sin depender del motor.
 */
export function sqlJsCompat(sqlite3: Sqlite3Static, db: Database): SqlJsDb {
  const compat: SqlJsDb = {
    /** Como sql.js: [{ columns, values }] por resultado, o [] si no hay filas. */
    exec(sql) {
      const columnNames: string[] = []
      const values = db.exec({ sql, rowMode: 'array', returnValue: 'resultRows', columnNames }) as unknown[][]
      return values.length ? [{ columns: columnNames, values }] : []
    },

    run(sql, params) {
      if (params && params.length) db.exec({ sql, bind: params as BindingSpec })
      else db.exec(sql)
      return compat
    },

    prepare(sql) {
      const stmt = db.prepare(sql)
      return {
        bind(params) {
          stmt.bind(params as BindingSpec)
          return true
        },
        step() {
          return stmt.step()
        },
        getAsObject() {
          return stmt.get({}) as Record<string, unknown>
        },
        run(params) {
          if (params) stmt.bind(params as BindingSpec)
          stmt.step()
          stmt.reset(true)
        },
        free() {
          stmt.finalize()
        }
      }
    },

    export() {
      return sqlite3.capi.sqlite3_js_db_export(db.pointer!)
    },

    close() {
      db.close()
    }
  }
  return compat
}

/**
 * Abre en memoria una base a partir de sus bytes (archivo SQLite completo).
 */
export function openFromBytes(sqlite3: Sqlite3Static, bytes: Uint8Array | ArrayBuffer): Database {
  const data = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes)
  const db = new sqlite3.oo1.DB(':memory:')
  const { capi, wasm } = sqlite3
  const ptr = wasm.allocFromTypedArray(data)
  const rc = capi.sqlite3_deserialize(
    db.pointer!, 'main', ptr, data.byteLength, data.byteLength,
    capi.SQLITE_DESERIALIZE_FREEONCLOSE | capi.SQLITE_DESERIALIZE_RESIZEABLE
  )
  if (rc) {
    db.close()
    throw new CubiError('notSqlite')
  }
  return db
}
