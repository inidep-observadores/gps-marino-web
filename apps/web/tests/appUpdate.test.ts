import { describe, expect, it } from 'vitest'
import { canApplyUpdate } from '@/logic/appUpdate'

describe('actualización de la app', () => {
  it('se aplica solo si no se graba ni hay una hoja abierta o cambios sin guardar', () => {
    expect(canApplyUpdate({ recording: false, sheetOpen: false })).toBe(true)
    expect(canApplyUpdate({ recording: true, sheetOpen: false })).toBe(false)
    expect(canApplyUpdate({ recording: false, sheetOpen: true })).toBe(false)
    expect(canApplyUpdate({ recording: false, sheetOpen: false, unsaved: true })).toBe(false)
  })
})
