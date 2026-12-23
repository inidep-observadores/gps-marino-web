import { describe, expect, it } from 'vitest'
import { addMonths, maskDate, maskTime, monthGrid, readDate, readTime, writeDate } from '../src/dateTimeInput'

describe('campos de fecha y hora', () => {
  it('pone solas las barras y los dos puntos', () => {
    expect(maskDate('2')).toBe('2')
    expect(maskDate('231')).toBe('23/1')
    expect(maskDate('23122026999')).toBe('23/12/2026')
    expect(maskTime('0930')).toBe('09:30')
    expect(maskTime('09:30:459')).toBe('09:30:45')
  })

  it('lee solo fechas que existen', () => {
    expect(readDate('28/02/2027')).toBe('2027-02-28')
    expect(readDate('29/02/2027')).toBeNull()
    expect(readDate('1/2/2027')).toBeNull()
    expect(writeDate('2027-02-28')).toBe('28/02/2027')
    expect(writeDate('28/0')).toBe('28/0')
  })

  it('lee la hora con o sin segundos', () => {
    expect(readTime('09:30')).toBe('09:30:00')
    expect(readTime('23:59:59')).toBe('23:59:59')
    expect(readTime('24:00')).toBeNull()
    expect(readTime('9:30')).toBeNull()
  })

  it('cambia de mes sin pasarse y arma seis semanas desde el lunes', () => {
    expect(addMonths('2027-01-31', 1)).toBe('2027-02-28')
    expect(addMonths('2028-02-29', 12)).toBe('2029-02-28')
    const grid = monthGrid('2026-12-23')
    expect(grid).toHaveLength(42)
    expect(grid[0]).toEqual({ day: '2026-11-30', number: 30, outside: true })
    expect(grid.filter((d) => !d.outside)).toHaveLength(31)
  })
})
