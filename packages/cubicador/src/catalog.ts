/**
 * Catálogo de las 10 figuras de la ficha técnica naval (portado de Cubicador, `services/geometryCatalog.js`): fórmulas
 * analíticas, mallas cerradas (manifold) para Three.js y CSG y desglose del cálculo. Los textos de pantalla (nombre,
 * descripción, cotas y diagramas) viven en la web, con i18n.
 */
import * as THREE from 'three'
import type { Block, BlockDims, FigureType } from './types'


const SEGMENTOS_RADIALES = 32

// Radio del polígono regular que tiene la misma área que el círculo de radio R.
// Sin esta corrección la malla facetada de cilindros y conos pierde ~0.6 % de volumen.
function radioEquivalente(R: number): number {
  const angulo = (2 * Math.PI) / SEGMENTOS_RADIALES
  return R * Math.sqrt(angulo / Math.sin(angulo))
}

/**
 * Arma una malla cerrada a partir de caras poligonales (pueden ser alabeadas).
 * Cada cara se triangula en abanico desde su centro, lo que reproduce exactamente
 * el volumen de una superficie reglada bilineal. Las normales se orientan hacia
 * afuera respecto del centro del sólido, y los vértices repetidos (bordes que
 * convergen en un punto) se eliminan para no generar triángulos degenerados.
 */
type Point = [number, number, number]

function solidFromFaces(faces: Point[][]) {
  const same = (a: Point, b: Point) => a[0] === b[0] && a[1] === b[1] && a[2] === b[2]
  const polys = faces
    .map(f => f.filter((v, i) => !same(v, f[(i + 1) % f.length]!)))
    .filter(f => f.length >= 3)

  const all = polys.flat()
  const center = new THREE.Vector3()
  all.forEach(v => center.add(new THREE.Vector3(...v)))
  center.divideScalar(all.length)

  const positions: number[] = []
  for (const poly of polys) {
    const pts = poly.map(v => new THREE.Vector3(...v))
    const c = pts.reduce((acc, p) => acc.add(p), new THREE.Vector3()).divideScalar(pts.length)
    // Normal de Newell para decidir el sentido de giro
    const n = new THREE.Vector3()
    pts.forEach((p, i) => {
      const q = pts[(i + 1) % pts.length]!
      n.x += (p.y - q.y) * (p.z + q.z)
      n.y += (p.z - q.z) * (p.x + q.x)
      n.z += (p.x - q.x) * (p.y + q.y)
    })
    if (n.dot(c.clone().sub(center)) < 0) pts.reverse()

    const triangles = pts.length === 3
      ? [[pts[0]!, pts[1]!, pts[2]!]]
      : pts.map((p, i) => [c, p, pts[(i + 1) % pts.length]!])
    triangles.forEach(t => t.forEach(p => positions.push(p.x, p.y, p.z)))
  }

  const geom = new THREE.BufferGeometry()
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geom.computeVertexNormals()
  geom.setAttribute('uv', new THREE.BufferAttribute(new Float32Array((positions.length / 3) * 2), 2))
  return geom
}

/**
 * Pozo cuya sección transversal es un trapecio de altura H que varía linealmente
 * a lo largo de la eslora: en x = -L/2 mide A arriba y B abajo; en x = +L/2 mide
 * C arriba y D abajo. El área de la sección es lineal en x, así que su volumen es
 * exactamente L·H·(A + B + C + D) / 4.
 */
function prismoideTrapezoidal(L: number, H: number, A: number, B: number, C: number, D: number) {
  const x0 = -L / 2
  const x1 = L / 2
  const b0: [Point, Point] = [[x0, 0, -B / 2], [x0, 0, B / 2]]
  const t0: [Point, Point] = [[x0, H, -A / 2], [x0, H, A / 2]]
  const b1: [Point, Point] = [[x1, 0, -D / 2], [x1, 0, D / 2]]
  const t1: [Point, Point] = [[x1, H, -C / 2], [x1, H, C / 2]]

  return solidFromFaces([
    [b0[0], b1[0], b1[1], b0[1]], // piso
    [t0[0], t0[1], t1[1], t1[0]], // techo
    [b0[0], b0[1], t0[1], t0[0]], // extremo x = -L/2
    [b1[0], t1[0], t1[1], b1[1]], // extremo x = +L/2
    [b0[0], t0[0], t1[0], b1[0]], // costado z-
    [b0[1], b1[1], t1[1], t0[1]]  // costado z+
  ])
}

export type FigureCategory = 'basic' | 'holds' | 'ducts' | 'special'

export interface FigureParam {
  key: keyof BlockDims
  default: number
  min: number
  step: number
}

export interface FigureDef {
  id: FigureType
  category: FigureCategory
  /** Fórmula en notación de la ficha (igual en todos los idiomas). */
  formula: string
  params: FigureParam[]
  /** Giro con el que se agrega a la escena. */
  rotacionInicial?: { rot_x?: number; rot_y?: number; rot_z?: number }
  calculateVolume(p: Partial<Block>): number
  /** Desglose del cálculo; `num` formatea cada número según el idioma. */
  explainCalculation(p: Partial<Block>, num: (v: number) => string): string
  createGeometry(p: Partial<Block>): THREE.BufferGeometry
}

export const GEOMETRY_TYPES: Record<FigureType, FigureDef> = {
  // 1. CAJA (PRISMA RECTANGULAR)
  caja: {
    id: 'caja',
    category: 'basic',
    formula: 'V = H × L × W',
    params: [
      { key: 'largo', default: 6.0, min: 0.1, step: 0.1 },
      { key: 'ancho', default: 4.0, min: 0.1, step: 0.1 },
      { key: 'alto', default: 3.0, min: 0.1, step: 0.1 }
    ],
    calculateVolume(p) {
      return (p.alto || 0) * (p.largo || 0) * (p.ancho || 0)
    },
    explainCalculation(p, num) {
      const H = num(p.alto || 0)
      const L = num(p.largo || 0)
      const W = num(p.ancho || 0)
      const V = num(this.calculateVolume(p))
      return `${H}m × ${L}m × ${W}m = ${V} m³`
    },
    createGeometry(p) {
      const geom = new THREE.BoxGeometry(p.largo, p.alto, p.ancho)
      geom.translate(0, p.alto! / 2, 0) // sin valores por defecto, como en el original
      return geom
    }
  },

  // 2. CUÑA IRREGULAR (FORMA TÍPICA DEL POZO)
  cuna_irregular: {
    id: 'cuna_irregular',
    category: 'holds',
    formula: 'V = [ H × L × (A + 2B) ] / 6',
    params: [
      { key: 'largo', default: 5.0, min: 0.1, step: 0.1 },
      { key: 'alto', default: 2.5, min: 0.1, step: 0.1 },
      { key: 'base_a', default: 4.5, min: 0.1, step: 0.1 },
      { key: 'base_b', default: 2.5, min: 0.1, step: 0.1 }
    ],
    calculateVolume(p) {
      const H = p.alto || 0
      const L = p.largo || 0
      const A = p.base_a || 0
      const B = p.base_b || 0
      return (H * L * (A + 2 * B)) / 6
    },
    explainCalculation(p, num) {
      const H = num(p.alto || 0)
      const L = num(p.largo || 0)
      const A = num(p.base_a || 0)
      const B = num(p.base_b || 0)
      const V = num(this.calculateVolume(p))
      return `[ ${H}m × ${L}m × (${A} + 2×${B}) ] / 6 = ${V} m³`
    },
    createGeometry(p) {
      const L = Math.max(0.01, p.largo || 1)
      const H = Math.max(0.01, p.alto || 1)
      const A = Math.max(0.01, p.base_a || 1)
      const B = Math.max(0.01, p.base_b || 1)

      const v = [
        [-L/2, 0, -A/2],
        [-L/2, 0,  A/2],
        [ L/2, 0,  B/2],
        [ L/2, 0, -B/2],
        [ L/2, H, -B/2],
        [ L/2, H,  B/2]
      ]

      const indices = [
        0, 3, 2,   0, 2, 1, // Base inferior (normal hacia -Y)
        3, 5, 2,   3, 4, 5, // Cara vertical (normal hacia +X)
        0, 1, 5,   0, 5, 4, // Rampa inclinada (normal hacia el exterior)
        0, 4, 3,            // Lateral Z- (normal hacia -Z)
        1, 2, 5             // Lateral Z+ (normal hacia +Z)
      ]

      const positions = []
      for (const idx of indices) {
        positions.push(...v[idx]!)
      }

      const geom = new THREE.BufferGeometry()
      geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
      geom.computeVertexNormals()
      geom.setAttribute('uv', new THREE.BufferAttribute(new Float32Array((positions.length / 3) * 2), 2))
      return geom
    }
  },

  // 3. CUÑA REGULAR (RAMPA RECTA)
  cuna_regular: {
    id: 'cuna_regular',
    category: 'basic',
    // Giro con el que se agrega a la escena: borde fino hacia proa (+X)
    rotacionInicial: { rot_y: Math.PI },
    formula: 'V = ½ × (H × L × W)',
    params: [
      { key: 'largo', default: 5.0, min: 0.1, step: 0.1 },
      { key: 'ancho', default: 4.0, min: 0.1, step: 0.1 },
      { key: 'alto', default: 2.0, min: 0.1, step: 0.1 }
    ],
    calculateVolume(p) {
      return 0.5 * (p.alto || 0) * (p.largo || 0) * (p.ancho || 0)
    },
    explainCalculation(p, num) {
      const H = num(p.alto || 0)
      const L = num(p.largo || 0)
      const W = num(p.ancho || 0)
      const V = num(this.calculateVolume(p))
      return `0.5 × (${H}m × ${L}m × ${W}m) = ${V} m³`
    },
    createGeometry(p) {
      const L = Math.max(0.01, p.largo || 1)
      const H = Math.max(0.01, p.alto || 1)
      const W = Math.max(0.01, p.ancho || 1)

      const v = [
        [-L/2, 0, -W/2],
        [-L/2, 0,  W/2],
        [ L/2, 0,  W/2],
        [ L/2, 0, -W/2],
        [ L/2, H, -W/2],
        [ L/2, H,  W/2]
      ]

      const indices = [
        0, 3, 2,   0, 2, 1, // Base inferior (normal hacia -Y)
        3, 5, 2,   3, 4, 5, // Cara vertical (normal hacia +X)
        0, 1, 5,   0, 5, 4, // Rampa inclinada (normal hacia el exterior)
        0, 4, 3,            // Lateral Z- (normal hacia -Z)
        1, 2, 5             // Lateral Z+ (normal hacia +Z)
      ]

      const positions = []
      for (const idx of indices) {
        positions.push(...v[idx]!)
      }

      const geom = new THREE.BufferGeometry()
      geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
      geom.computeVertexNormals()
      geom.setAttribute('uv', new THREE.BufferAttribute(new Float32Array((positions.length / 3) * 2), 2))
      return geom
    }
  },

  // 4. TRAPEZOIDE (PRISMA TRAPEZOIDAL)
  trapezoide: {
    id: 'trapezoide',
    category: 'holds',
    formula: 'V = ½ × (A + B) × H × L',
    params: [
      { key: 'largo', default: 6.0, min: 0.1, step: 0.1 },
      { key: 'alto', default: 3.0, min: 0.1, step: 0.1 },
      { key: 'base_a', default: 5.0, min: 0.1, step: 0.1 },
      { key: 'base_b', default: 3.0, min: 0.1, step: 0.1 }
    ],
    calculateVolume(p) {
      return 0.5 * ((p.base_a || 0) + (p.base_b || 0)) * (p.alto || 0) * (p.largo || 0)
    },
    explainCalculation(p, num) {
      const A = num(p.base_a || 0)
      const B = num(p.base_b || 0)
      const H = num(p.alto || 0)
      const L = num(p.largo || 0)
      const V = num(this.calculateVolume(p))
      return `0.5 × (${A}m + ${B}m) × ${H}m × ${L}m = ${V} m³`
    },
    createGeometry(p) {
      const L = Math.max(0.01, p.largo || 1)
      const H = Math.max(0.01, p.alto || 1)
      const A = Math.max(0.01, p.base_a || 1)
      const B = Math.max(0.01, p.base_b || 1)

      const shape = new THREE.Shape()
      shape.moveTo(-B / 2, 0)
      shape.lineTo(B / 2, 0)
      shape.lineTo(A / 2, H)
      shape.lineTo(-A / 2, H)
      shape.closePath()

      const geom = new THREE.ExtrudeGeometry(shape, {
        steps: 1,
        depth: L,
        bevelEnabled: false
      })
      geom.translate(0, 0, -L / 2)
      geom.rotateY(Math.PI / 2) // el largo corre sobre X (eslora)
      return geom
    }
  },

  // 5. TRAPEZOIDE CÓNICO (1) - 4 LADOS
  trapezoide_conico_1: {
    id: 'trapezoide_conico_1',
    category: 'holds',
    formula: 'V = ¼ × (A + B + C + D) × H × L',
    params: [
      { key: 'largo', default: 5.0, min: 0.1, step: 0.1 },
      { key: 'alto', default: 3.0, min: 0.1, step: 0.1 },
      { key: 'base_a', default: 2.0, min: 0.1, step: 0.1 },
      { key: 'base_b', default: 1.5, min: 0.1, step: 0.1 },
      { key: 'diametro_d', default: 1.8, min: 0.1, step: 0.1 },
      { key: 'diametro_d_menor', default: 1.2, min: 0.1, step: 0.1 }
    ],
    calculateVolume(p) {
      const A = p.base_a || 0
      const B = p.base_b || 0
      const C = p.diametro_d || 0
      const D = p.diametro_d_menor || 0
      const H = p.alto || 0
      const L = p.largo || 0
      return 0.25 * (A + B + C + D) * H * L
    },
    explainCalculation(p, num) {
      const sum = num((p.base_a || 0) + (p.base_b || 0) + (p.diametro_d || 0) + (p.diametro_d_menor || 0))
      const H = num(p.alto || 0)
      const L = num(p.largo || 0)
      const V = num(this.calculateVolume(p))
      return `0.25 × (${sum}m) × ${H}m × ${L}m = ${V} m³`
    },
    createGeometry(p) {
      return prismoideTrapezoidal(
        Math.max(0.01, p.largo || 1),
        Math.max(0.01, p.alto || 1),
        Math.max(0.01, p.base_a || 1),
        Math.max(0.01, p.base_b || 1),
        Math.max(0.01, p.diametro_d || 1),
        Math.max(0.01, p.diametro_d_menor || 1)
      )
    }
  },

  // 6. TRAPEZOIDE CÓNICO (2) - 3 LADOS
  trapezoide_conico_2: {
    id: 'trapezoide_conico_2',
    category: 'holds',
    formula: 'V = ¼ × (A + B + C) × H × L',
    params: [
      { key: 'largo', default: 5.0, min: 0.1, step: 0.1 },
      { key: 'alto', default: 3.0, min: 0.1, step: 0.1 },
      { key: 'base_a', default: 3.0, min: 0.1, step: 0.1 },
      { key: 'base_b', default: 2.0, min: 0.1, step: 0.1 },
      { key: 'diametro_d', default: 2.5, min: 0.1, step: 0.1 }
    ],
    calculateVolume(p) {
      const A = p.base_a || 0
      const B = p.base_b || 0
      const C = p.diametro_d || 0
      const H = p.alto || 0
      const L = p.largo || 0
      return 0.25 * (A + B + C) * H * L
    },
    explainCalculation(p, num) {
      const sum = num((p.base_a || 0) + (p.base_b || 0) + (p.diametro_d || 0))
      const H = num(p.alto || 0)
      const L = num(p.largo || 0)
      const V = num(this.calculateVolume(p))
      return `0.25 × (${sum}m) × ${H}m × ${L}m = ${V} m³`
    },
    createGeometry(p) {
      // Caso particular del trapezoide cónico (1) con D = 0
      return prismoideTrapezoidal(
        Math.max(0.01, p.largo || 1),
        Math.max(0.01, p.alto || 1),
        Math.max(0.01, p.base_a || 1),
        Math.max(0.01, p.base_b || 1),
        Math.max(0.01, p.diametro_d || 1),
        0
      )
    }
  },

  // 7. CILINDRO (COLUMNA / CONDUCTO)
  cilindro: {
    id: 'cilindro',
    category: 'ducts',
    formula: 'V = π × R² × L',
    params: [
      { key: 'diametro_d', default: 1.0, min: 0.05, step: 0.05 },
      { key: 'alto', default: 3.0, min: 0.1, step: 0.1 }
    ],
    calculateVolume(p) {
      const R = (p.diametro_d || 0) / 2
      return Math.PI * Math.pow(R, 2) * (p.alto || 0)
    },
    explainCalculation(p, num) {
      const R = num((p.diametro_d || 0) / 2)
      const L = num(p.alto || 0)
      const V = num(this.calculateVolume(p))
      return `π × (${R}m)² × ${L}m = ${V} m³`
    },
    createGeometry(p) {
      const R = Math.max(0.01, (p.diametro_d || 1) / 2)
      const H = Math.max(0.01, p.alto || 1)
      const geom = new THREE.CylinderGeometry(radioEquivalente(R), radioEquivalente(R), H, SEGMENTOS_RADIALES)
      geom.translate(0, H / 2, 0)
      return geom
    }
  },

  // 8. CILINDRO CÓNICO (TRONCO DE CONO)
  tronco_cono: {
    id: 'tronco_cono',
    category: 'ducts',
    formula: 'V = 0.2618 × H × (d² + D² + d·D)',
    params: [
      { key: 'diametro_d', default: 2.0, min: 0.1, step: 0.1 },
      { key: 'diametro_d_menor', default: 1.0, min: 0.1, step: 0.1 },
      { key: 'alto', default: 2.0, min: 0.1, step: 0.1 }
    ],
    calculateVolume(p) {
      const D = p.diametro_d || 0
      const d = p.diametro_d_menor || 0
      const H = p.alto || 0
      return 0.2618 * H * (Math.pow(d, 2) + Math.pow(D, 2) + d * D)
    },
    explainCalculation(p, num) {
      const D = num(p.diametro_d || 0)
      const d = num(p.diametro_d_menor || 0)
      const H = num(p.alto || 0)
      const V = num(this.calculateVolume(p))
      return `0.2618 × ${H}m × (${d}² + ${D}² + ${d}×${D}) = ${V} m³`
    },
    createGeometry(p) {
      const rTop = Math.max(0.01, (p.diametro_d || 1) / 2)
      const rBottom = Math.max(0.01, (p.diametro_d_menor || 1) / 2)
      const H = Math.max(0.01, p.alto || 1)
      const geom = new THREE.CylinderGeometry(radioEquivalente(rTop), radioEquivalente(rBottom), H, SEGMENTOS_RADIALES)
      geom.translate(0, H / 2, 0)
      return geom
    }
  },

  // 9. CILINDRO ELÍPTICO (BOLSA DE RED)
  // Se conserva el id 'elipsoide' para no romper las bases ya guardadas.
  // La ficha lo llama "Elipsoide", pero lo dibuja y lo calcula como un cilindro de
  // sección elíptica: 0,78545 = π/4 (la ficha usa π ≈ 3,1418).
  elipsoide: {
    id: 'elipsoide',
    category: 'special',
    formula: 'V = π/4 × W × H × L',
    params: [
      { key: 'largo', default: 6.0, min: 0.1, step: 0.1 },
      { key: 'ancho', default: 3.0, min: 0.1, step: 0.1 },
      { key: 'alto', default: 2.5, min: 0.1, step: 0.1 }
    ],
    calculateVolume(p) {
      return (Math.PI / 4) * (p.ancho || 0) * (p.alto || 0) * (p.largo || 0)
    },
    explainCalculation(p, num) {
      const W = num(p.ancho || 0)
      const H = num(p.alto || 0)
      const L = num(p.largo || 0)
      const V = num(this.calculateVolume(p))
      return `0.7854 × ${W}m × ${H}m × ${L}m = ${V} m³`
    },
    createGeometry(p) {
      const L = Math.max(0.01, p.largo || 1)
      // Semiejes ajustados para que el polígono de la sección conserve el área de la elipse
      const ry = radioEquivalente(Math.max(0.01, (p.alto || 1) / 2))
      const rz = radioEquivalente(Math.max(0.01, (p.ancho || 1) / 2))
      const geom = new THREE.CylinderGeometry(1, 1, L, SEGMENTOS_RADIALES)
      geom.rotateZ(Math.PI / 2) // eje del cilindro sobre X (eslora)
      geom.scale(1, ry, rz)
      geom.translate(0, ry, 0)
      return geom
    }
  },


  // 10. PIRAMIDAL / TETRAEDRO
  piramidal: {
    id: 'piramidal',
    category: 'basic',
    formula: 'V = (W × L × H) / 6',
    params: [
      { key: 'largo', default: 2.0, min: 0.1, step: 0.1 },
      { key: 'ancho', default: 2.0, min: 0.1, step: 0.1 },
      { key: 'alto', default: 2.0, min: 0.1, step: 0.1 },
      // Corrimiento del vértice paralelo a la base (puede ser negativo): no cambia el volumen
      { key: 'desvio_largo', default: 0, min: -100, step: 0.1 },
      { key: 'desvio_ancho', default: 0, min: -100, step: 0.1 }
    ],
    calculateVolume(p) {
      return ((p.ancho || 0) * (p.largo || 0) * (p.alto || 0)) / 6
    },
    explainCalculation(p, num) {
      const W = num(p.ancho || 0)
      const L = num(p.largo || 0)
      const H = num(p.alto || 0)
      const V = num(this.calculateVolume(p))
      return `(${W}m × ${L}m × ${H}m) / 6 = ${V} m³`
    },
    createGeometry(p) {
      const L = Math.max(0.01, p.largo || 1)
      const W = Math.max(0.01, p.ancho || 1)
      const H = Math.max(0.01, p.alto || 1)

      const v = [
        [-L/2, 0, -W/2],
        [ L/2, 0, -W/2],
        [-L/2, 0,  W/2],
        // Vértice: sobre la esquina, o corrido en paralelo a la base
        [-L/2 + (p.desvio_largo || 0), H, -W/2 + (p.desvio_ancho || 0)]
      ]

      const indices = [
        0, 1, 2, // Base inferior (normal hacia -Y)
        0, 3, 1, // Cara posterior Z- (normal hacia -Z)
        0, 2, 3, // Cara lateral X- (normal hacia -X)
        1, 3, 2  // Cara inclinada frontal (normal hacia afuera)
      ]

      const positions = []
      for (const idx of indices) {
        positions.push(...v[idx]!)
      }

      const geom = new THREE.BufferGeometry()
      geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
      geom.computeVertexNormals()
      geom.setAttribute('uv', new THREE.BufferAttribute(new Float32Array((positions.length / 3) * 2), 2))
      return geom
    }
  }
}

/**
 * Calcula el volumen analítico total de una lista de bloques
 */
export function calculateAnalyticalTotal(bloques: Block[]): number {
  let total = 0
  for (const b of bloques) {
    const def = GEOMETRY_TYPES[b.tipo_figura]
    if (!def) continue
    const vol = def.calculateVolume(b)
    if (b.operacion === 'SUBSTRACCION') {
      total -= vol
    } else {
      total += vol
    }
  }
  return Math.max(0, total)
}
