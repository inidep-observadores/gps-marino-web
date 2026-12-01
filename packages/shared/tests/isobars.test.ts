import { describe, expect, it } from 'vitest'
import { HOUR_MS, buildIsobars, buildWindGridUrl, gridPoints, isobarInterval, parseWindGrid, pressureAt, samplePressure, type GridSpec } from '../src'

const spec: GridSpec = { west: -64, east: -56, south: -44, north: -36, cols: 5, rows: 5 }
const field = (f: (lat: number, lon: number) => number) => gridPoints(spec).map((p) => f(p.lat, p.lon))

describe('isobaras', () => {
  it('separación según cuánto varía la presión', () => {
    expect([1, 6, 20, 40].map(isobarInterval)).toEqual([0.5, 1, 2, 4])
  })

  it('un gradiente de oeste a este da líneas de norte a sur, en su longitud', () => {
    // 1 hPa por grado: 1000 en 64° O y 1008 en 56° O
    const set = buildIsobars(spec, field((_, lon) => 1000 + (lon + 64)))
    expect(set.interval).toBe(1)
    const line = set.lines.find((l) => l.hpa === 1004)!
    for (const [lon] of line.coords) expect(lon).toBeCloseTo(-60, 6)
    const lats = line.coords.map((c) => c[1])
    expect(Math.min(...lats)).toBeCloseTo(-44, 6)
    expect(Math.max(...lats)).toBeCloseTo(-36, 6)
    expect(set.lines.filter((l) => l.hpa === 1004)).toHaveLength(1)
  })

  it('alrededor de un centro de baja las líneas se cierran', () => {
    const set = buildIsobars(spec, field((lat, lon) => 990 + Math.hypot(lat + 40, lon + 60) * 2))
    const ring = set.lines.find((l) => l.hpa === 994)!
    expect(ring.coords.at(-1)).toEqual(ring.coords[0])
    // Radio de 2° alrededor del centro
    for (const [lon, lat] of ring.coords) expect(Math.hypot(lat + 40, lon + 60)).toBeCloseTo(2, 0)
  })

  it('con presión pareja no hay líneas', () => {
    expect(buildIsobars(spec, field(() => 1013.2)).lines).toEqual([])
  })
})

describe('presión en la grilla del viento', () => {
  const small: GridSpec = { west: 0, east: 2, south: 0, north: 2, cols: 3, rows: 3 }
  const point = (i: number, pressure?: Array<number | null>) => ({
    hourly: { time: ['2026-11-19T00:00', '2026-11-19T01:00'], wind_speed_10m: [1, 2], wind_direction_10m: [0, 0], pressure_msl: pressure },
  })

  it('se pide junto con el viento', () => {
    expect(new URL(buildWindGridUrl(small, 3)).searchParams.get('hourly')).toContain('pressure_msl')
  })

  it('se lee por hora y se interpola', () => {
    const grid = parseWindGrid(Array.from({ length: 9 }, (_, i) => point(i, [1000 + (i % 3), 1010])), small)
    const first = pressureAt(grid, grid.startUtcMs)!
    expect(samplePressure(small, first, 0.5, 1)).toBeCloseTo(1000.5, 3)
    expect(samplePressure(small, first, 5, 1)).toBeNull()
    expect(pressureAt(grid, grid.startUtcMs + HOUR_MS)![4]).toBe(1010)
    expect(pressureAt(grid, grid.startUtcMs + 2 * HOUR_MS)).toBeNull()
  })

  it('sin datos de presión (respuesta guardada antes) no hay isobaras, pero sí viento', () => {
    const grid = parseWindGrid(Array.from({ length: 9 }, (_, i) => point(i)), small)
    expect(pressureAt(grid, grid.startUtcMs)).toBeNull()
    expect(grid.speed[0]![1]).toBe(2)
    const nulls = parseWindGrid(Array.from({ length: 9 }, (_, i) => point(i, [null, null])), small)
    expect(pressureAt(nulls, nulls.startUtcMs)).toBeNull()
  })
})
