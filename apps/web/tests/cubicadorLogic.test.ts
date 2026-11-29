import { describe, expect, it } from 'vitest'
import { computeCompositeData, GEOMETRY_TYPES, type FigureType } from '@gpsm/cubicador'
import { duplicate, newBlock } from '@/logic/cubicadorBlocks'
import { canRedo, canUndo, newHistory, pushSnapshot, stepHistory } from '@/logic/cubicadorHistory'
import { createCsgClient, type CsgWorker } from '@/services/csgClient'

describe('historial del Cubicador', () => {
  it('deshace, rehace y descarta lo que había para rehacer', () => {
    let h = pushSnapshot(pushSnapshot(newHistory('a'), 'b'), 'c')
    h = stepHistory(h, -1)!
    expect(h.entries[h.index]).toBe('b')
    expect([canUndo(h), canRedo(h)]).toEqual([true, true])
    h = pushSnapshot(h, 'd')
    expect(h.entries).toEqual(['a', 'b', 'd'])
    expect(stepHistory(h, 1)).toBeNull()
    expect(pushSnapshot(h, 'd')).toBe(h)
  })

  it('guarda como máximo 50 pasos', () => {
    let h = newHistory('0')
    for (let i = 1; i <= 60; i++) h = pushSnapshot(h, `${i}`)
    expect(h.entries).toHaveLength(50)
    expect(h.entries[0]).toBe('11')
    expect(h.index).toBe(49)
  })
})

describe('piezas del Cubicador', () => {
  it('una pieza nueva usa las medidas y el giro inicial de su figura', () => {
    for (const figure of Object.keys(GEOMETRY_TYPES) as FigureType[]) {
      const piece = newBlock(figure, 'UNION', 5, 'x')
      for (const p of GEOMETRY_TYPES[figure].params) expect(piece[p.key], `${figure}.${p.key}`).toBe(p.default)
      expect(piece.pos_x).toBe(1.5)
    }
    expect(newBlock('cuna_regular', 'SUBSTRACCION', 0, 'x').rot_y).toBe(Math.PI)
  })

  it('duplicar da otro id, libera la copia y la corre 1 m', () => {
    const original = { ...newBlock('caja', 'UNION', 0, 'Caja 1'), fijada: true }
    const copy = duplicate(original, 'Caja 1 (Copia)')
    expect(copy.id).not.toBe(original.id)
    expect(copy).toMatchObject({ fijada: false, pos_x: 1, nombre: 'Caja 1 (Copia)' })
  })
})

describe('cliente de cálculo 3D', () => {
  const box = newBlock('caja', 'UNION', 0, 'a')

  it('piezas de la misma forma comparten el resultado', async () => {
    const compute = createCsgClient(() => null)
    const a = compute([box])
    expect(compute([{ ...box, nombre: 'otro' }])).toBe(a)
    expect((await a).volume).toBeCloseTo(72, 3)
  })

  it('con el worker ocupado, solo calcula el último pedido', async () => {
    const sent: { id: number; length: number }[] = []
    const worker: CsgWorker = {
      postMessage({ id, blocks }) {
        sent.push({ id, length: blocks.length })
        queueMicrotask(() => this.onmessage?.({ data: { id, data: computeCompositeData(blocks) } }))
      },
      terminate() {},
      onmessage: null,
      onerror: null,
    }
    const compute = createCsgClient(() => worker)
    const wider = (largo: number) => [{ ...box, largo }]
    const [first, middle, last] = [compute(wider(1)), compute(wider(2)), compute(wider(3))]
    expect((await middle).superseded).toBe(true)
    expect((await first).volume).toBeCloseTo(12, 3)
    expect((await last).volume).toBeCloseTo(36, 3)
    expect(sent).toHaveLength(2)
    // El pedido descartado no queda guardado
    expect(compute(wider(2))).not.toBe(middle)
  })

  it('si el worker falla, calcula en el hilo principal', async () => {
    const worker: CsgWorker = {
      postMessage() {
        queueMicrotask(() => this.onerror?.({ message: 'no carga' }))
      },
      terminate() {},
      onmessage: null,
      onerror: null,
    }
    expect((await createCsgClient(() => worker)([box])).volume).toBeCloseTo(72, 3)
  })
})
