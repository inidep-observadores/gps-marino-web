import * as THREE from 'three'
import { GEOMETRY_TYPES } from '@gpsm/cubicador'
import { tokenColor } from '@/components/map/mapStyles'
import type { HoldBlock } from '@/repositories/cubicador'
import type { CsgResult } from '@/services/csgClient'
import type { ViewMode } from '@/stores/cubicador'

/** Colores del visor, tomados de los tokens del tema (`--ds-cube-*` en style.css). */
export function cubePalette() {
  const c = (name: string) => tokenColor(`--ds-cube-${name}`)
  return {
    background: c('bg'),
    grid: c('grid'),
    gridCenter: c('grid-center'),
    axisX: c('axis-x'),
    axisY: c('axis-y'),
    axisZ: c('axis-z'),
    solid: c('solid'),
    selected: c('selected'),
    subtract: c('subtract'),
    edge: c('edge'),
    edgeSelected: c('edge-selected'),
    handle: c('handle'),
    handleActive: c('edge-selected'),
    vertex: c('vertex'),
    level: c('level'),
    levelCap: c('level-cap'),
    levelLine: c('level-line'),
  }
}
export type CubePalette = ReturnType<typeof cubePalette>

/**
 * Materiales y geometrías compartidos del visor. Un material por combinación de estilo y una geometría por forma (tipo +
 * medidas): mover o girar una pieza no regenera su malla.
 */
export function createViewerCache(initial: CubePalette) {
  let palette = initial
  const materials = new Map<string, THREE.Material>()
  const geometries = new Map<string, { geometry: THREE.BufferGeometry; edges: THREE.EdgesGeometry }>()

  function shared<T extends THREE.Material>(key: string, create: () => T): T {
    let material = materials.get(key) as T | undefined
    if (!material) {
      material = create()
      materials.set(key, material)
    }
    return material
  }

  return {
    shared,

    block(view: ViewMode, selected: boolean, subtract: boolean): THREE.Material {
      return shared(`block|${view}|${selected}|${subtract}`, () => {
        const color = subtract ? palette.subtract : selected ? palette.selected : palette.solid
        if (view === 'alambrico') return new THREE.MeshBasicMaterial({ color, wireframe: true })
        if (view === 'rayosX') {
          return new THREE.MeshStandardMaterial({ color, transparent: true, opacity: subtract ? 0.35 : 0.3, roughness: 0.2, metalness: 0.1, depthWrite: false })
        }
        return new THREE.MeshStandardMaterial({ color, transparent: subtract, opacity: subtract ? 0.55 : 0.95, roughness: 0.35, metalness: 0.15 })
      })
    },

    blockEdges(selected: boolean, subtract: boolean): THREE.Material {
      return shared(`edges|${selected}|${subtract}`, () => new THREE.LineBasicMaterial({
        color: selected ? palette.edgeSelected : subtract ? palette.subtract : palette.edge,
        transparent: true,
        opacity: selected ? 0.95 : 0.4,
      }))
    },

    composite(view: ViewMode): THREE.Material {
      return shared(`solid|${view}`, () => {
        const color = palette.solid
        if (view === 'alambrico') return new THREE.MeshBasicMaterial({ color: palette.selected, wireframe: true })
        if (view === 'rayosX') {
          return new THREE.MeshStandardMaterial({ color, transparent: true, opacity: 0.35, roughness: 0.25, metalness: 0.15, side: THREE.DoubleSide, depthWrite: false })
        }
        return new THREE.MeshStandardMaterial({ color, roughness: 0.35, metalness: 0.2, side: THREE.DoubleSide })
      })
    },

    compositeEdges: () => shared('edges|solid', () => new THREE.LineBasicMaterial({ color: palette.edge, transparent: true, opacity: 0.8 })),

    geometry(block: HoldBlock, used: Set<string>) {
      const def = GEOMETRY_TYPES[block.tipo_figura]
      const key = `${block.tipo_figura}|${def.params.map((p) => block[p.key]).join('|')}`
      used.add(key)
      let entry = geometries.get(key)
      if (!entry) {
        const geometry = def.createGeometry(block)
        entry = { geometry, edges: new THREE.EdgesGeometry(geometry, 25) }
        geometries.set(key, entry)
      }
      return entry
    },

    prune(used: Set<string>) {
      for (const [key, entry] of geometries) {
        if (used.has(key)) continue
        entry.geometry.dispose()
        entry.edges.dispose()
        geometries.delete(key)
      }
    },

    /** Al cambiar de tema: los materiales se vuelven a crear con los colores nuevos. */
    recolor(next: CubePalette) {
      palette = next
      for (const material of materials.values()) material.dispose()
      materials.clear()
    },

    dispose() {
      this.prune(new Set())
      this.recolor(palette)
    },
  }
}

export function compositeGeometry(result: CsgResult): THREE.BufferGeometry | null {
  if (!result.positions) return null
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(result.positions, 3))
  if (result.normals) geometry.setAttribute('normal', new THREE.BufferAttribute(result.normals, 3))
  else geometry.computeVertexNormals()
  if (result.index) geometry.setIndex(new THREE.BufferAttribute(result.index, 1))
  return geometry
}

/** Piso (cuadrícula) y ejes. Hijos: [0] la cuadrícula; [1] las líneas por el origen y las flechas de color. */
export function floorDecor(palette: CubePalette): THREE.Group {
  const centerLines = new THREE.LineSegments(
    new THREE.BufferGeometry().setFromPoints(([[-20, 0, 0], [20, 0, 0], [0, 0, -20], [0, 0, 20]] as const).map((p) => new THREE.Vector3(...p))),
    new THREE.LineBasicMaterial({ color: palette.gridCenter }),
  )
  // Un pelo por encima de la cuadrícula, que si no las tapa
  centerLines.position.y = 0.003
  centerLines.renderOrder = 1
  const arrows = new THREE.AxesHelper(3)
  arrows.position.set(0, 0.01, 0)
  arrows.setColors(new THREE.Color(palette.axisX), new THREE.Color(palette.axisY), new THREE.Color(palette.axisZ))

  const axes = new THREE.Group()
  axes.add(centerLines, arrows)
  const group = new THREE.Group()
  group.add(new THREE.GridHelper(40, 80, palette.grid, palette.grid), axes)
  return group
}

export function disposeObject(root: THREE.Object3D) {
  root.traverse((o) => {
    const mesh = o as THREE.Mesh
    mesh.geometry?.dispose()
    const material = mesh.material
    if (Array.isArray(material)) material.forEach((m) => m.dispose())
    else material?.dispose()
  })
}
