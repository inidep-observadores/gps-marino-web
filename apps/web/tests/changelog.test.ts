import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import pkg from '../package.json'
import { changelogForApp } from '../src/logic/changelogText'

const text = readFileSync(new URL('../../../CHANGELOG.md', import.meta.url), 'utf8').replace(/\r\n/g, '\n')
const headings = text.split('\n').filter((l) => l.startsWith('## '))
const entries = headings.map((h) => /^## \[(\d+)\.(\d+)\.(\d+)\] - (\d{4}-\d{2}-\d{2})$/.exec(h))

describe('versión e historial de cambios', () => {
  it('cada entrada tiene el formato «## [x.y.z] - AAAA-MM-DD»', () => {
    expect(headings.filter((_, i) => !entries[i])).toEqual([])
  })

  it('la entrada más nueva es la versión de la app (package.json)', () => {
    expect(headings[0]).toContain(`[${pkg.version}]`)
  })

  it('las versiones bajan sin repetirse y las fechas no suben', () => {
    const rank = entries.map((e) => Number(e![1]) * 1e6 + Number(e![2]) * 1e3 + Number(e![3]))
    const dates = entries.map((e) => e![4]!)
    rank.slice(1).forEach((r, i) => expect(r).toBeLessThan(rank[i]!))
    dates.slice(1).forEach((d, i) => expect(d <= dates[i]!).toBe(true))
  })
})

describe('Novedades en la app', () => {
  const shown = changelogForApp(text)

  it('no muestra el título ni la nota sobre el versionado', () => {
    expect(shown).not.toMatch(/^# /m)
    expect(shown).not.toMatch(/semver|versionado/i)
    expect(shown).toContain('Cambios de **Kit a Bordo**')
  })

  it('muestra las versiones con la fecha en formato local', () => {
    expect(shown).toMatch(new RegExp(`^## ${pkg.version.replace(/\./g, '\\.')} · \\d{2}/\\d{2}/\\d{4}$`, 'm'))
    expect(shown).not.toMatch(/^## \[/m)
  })
})
