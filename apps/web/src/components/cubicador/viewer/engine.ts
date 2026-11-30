import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { TransformControls } from 'three/examples/jsm/controls/TransformControls.js'
import {
  autoDimensions,
  boundsOf,
  dragDistance,
  findCorners,
  GEOMETRY_TYPES,
  getHandles,
  IMAGE_THEMES,
  exportScale,
  manualDimension,
  paintDimensions,
  cargoOutline,
  verticalRange,
  resolveStretch,
  singleAxisHandles,
  snapBlockToBounds,
  snapPoint,
  toScreenShapes,
  type Bounds,
  type Dimension,
  type ImageThemeId,
  type LevelMesh,
  tiltPlane,
  type TiltPlane,
  type Project,
  type ScreenShape,
  type SnapFace,
  type StretchHandle,
  type Vec3,
  type WorldHandle,
  type WorldStretchHandle,
  type WorldVertexHandle,
} from '@gpsm/cubicador'
import type { HoldBlock } from '@/repositories/cubicador'
import { computeComposite } from '@/services/csgClient'
import type { useCubicadorStore } from '@/stores/cubicador'
import { compositeGeometry, createViewerCache, cubePalette, disposeObject, floorDecor } from './content'

type Store = ReturnType<typeof useCubicadorStore>

export interface Marker {
  x: number
  y: number
  type: 'esquina' | 'arista' | 'superficie'
}

export interface StretchLabel {
  param: StretchHandle['param']
  value: number
  x: number
  y: number
}

export interface EngineOptions {
  store: Store
  showDimensions: () => boolean
  isTouch: () => boolean
  formatLength: (meters: number) => string
  onOverlay: (shapes: ScreenShape[], markers: Marker[]) => void
  onStretchLabel: (label: StretchLabel | null) => void
  /** Medir: hay un primer punto marcado. */
  onMeasurePending: (pending: boolean) => void
  /** Sólido combinado a la vista ("Vista previa"), o `null`. */
  onSolid: (mesh: LevelMesh | null) => void
}

/** Nivel de carga a la vista: altura sobre el fondo en metros; `null` = lleno. */
export type LevelView = { height: number | null; tilt: number } | null

export type CameraView = 'home' | 'top' | 'front' | 'side'

// Un toque o clic corto selecciona; si el puntero se mueve (orbitar), no
const TAP_MAX_MOVE_PX = 8
const TAP_MAX_MS = 600
const SNAP_RANGE = 0.35

type Drag = {
  start: HoldBlock
  pointerId: number
  vertex: WorldVertexHandle | null
  handle: WorldStretchHandle | null
  x: number
  y: number
  ray: THREE.Ray
  point?: THREE.Vector3
  dir?: THREE.Vector3
  d0?: number
}

/**
 * Visor 3D del Cubicador (portado de `Viewport3D.vue`): escena, cámara, piezas, gizmos de mover y rotar, modo Estirar,
 * cotas y Medir. No usa reactividad propia: el componente observa el store y llama a `refresh()`.
 * Dibuja solo cuando algo cambia.
 */
export function createViewer(container: HTMLElement, canvas: HTMLCanvasElement, options: EngineOptions) {
  const { store } = options
  let palette = cubePalette()
  const cache = createViewerCache(palette)

  // --- Escena ---
  const scene = new THREE.Scene()
  scene.background = new THREE.Color(palette.background)
  const fog = new THREE.FogExp2(palette.background, 0.015)
  scene.fog = fog

  const camera = new THREE.PerspectiveCamera(45, (container.clientWidth || 1) / (container.clientHeight || 1), 0.1, 150)
  // `stencil`: para la tapa del nivel de carga
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, stencil: true, powerPreference: 'high-performance' })
  renderer.localClippingEnabled = true // para mostrar solo lo que queda bajo el nivel de carga
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  renderer.setSize(container.clientWidth || 1, container.clientHeight || 1, false)

  scene.add(new THREE.AmbientLight(0xffffff, 0.9))
  const sun = new THREE.DirectionalLight(0xffffff, 1.4)
  sun.position.set(20, 25, 20)
  const fill = new THREE.DirectionalLight(0xffffff, 0.4)
  fill.position.set(-20, -10, -20)
  scene.add(sun, fill)

  let decor = floorDecor(palette)
  const blocksGroup = new THREE.Group()
  const solidGroup = new THREE.Group()
  const edgesGroup = new THREE.Group()
  const handlesGroup = new THREE.Group()
  const highlightGroup = new THREE.Group()
  const levelGroup = new THREE.Group()
  scene.add(decor, blocksGroup, solidGroup, edgesGroup, handlesGroup, highlightGroup, levelGroup)

  const raycaster = new THREE.Raycaster()
  const handleGeometry = new THREE.SphereGeometry(1, 16, 12)
  const overlayMaterial = (color: string, opacity = 1) =>
    new THREE.MeshBasicMaterial({ color, depthTest: false, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide })
  const handleMaterial = overlayMaterial(palette.handle)
  const vertexMaterial = overlayMaterial(palette.vertex)
  const activeMaterial = overlayMaterial(palette.handleActive)
  const highlightMaterial = overlayMaterial(palette.vertex, 0.3)

  // --- Dibujo bajo demanda ---
  let frame = 0
  let disposed = false
  function requestRender() {
    if (!frame && !disposed) frame = requestAnimationFrame(renderFrame)
  }
  function renderFrame() {
    frame = 0
    // Con amortiguación, la cámara sigue moviéndose unos cuadros después de soltar
    const moved = orbit.update()
    scaleHandles()
    renderer.render(scene, camera)
    updateOverlay()
    if (moved) requestRender()
  }

  // --- Cámara ---
  const orbit = new OrbitControls(camera, canvas)
  orbit.enableDamping = true
  orbit.dampingFactor = 0.05
  orbit.maxPolarAngle = Math.PI / 2 + 0.1
  orbit.addEventListener('change', requestRender)

  const VIEWS: Record<CameraView, { position: Vec3; target: Vec3 }> = {
    // Esquina superior Babor-Proa (+X, +Y, -Z)
    home: { position: [16, 11, -14], target: [0, 1.5, 0] },
    top: { position: [0.001, 22, 0], target: [0, 0, 0] },
    // Desde proa (+X) hacia popa
    front: { position: [20, 1.5, 0], target: [0, 1.5, 0] },
    // Desde babor (-Z) hacia estribor: perfil de eslora
    side: { position: [0, 1.5, -20], target: [0, 1.5, 0] },
  }
  function setView(view: CameraView) {
    camera.position.set(...VIEWS[view].position)
    orbit.target.set(...VIEWS[view].target)
    requestRender()
  }
  setView('home')

  // --- Gizmo de mover y rotar ---
  const gizmo = new TransformControls(camera, canvas)
  gizmo.rotationSnap = THREE.MathUtils.degToRad(15)
  scene.add(gizmo.getHelper())
  // Three.js trae el gizmo en rojo, verde, azul y amarillo puros, que de noche encandilan: se tiñe con los del tema
  function recolorGizmo() {
    const axes: Record<number, string> = { 0xff0000: palette.axisX, 0x00ff00: palette.axisY, 0x0000ff: palette.axisZ, 0xffff00: palette.handle }
    const highlight = new THREE.Color(palette.handle)
    gizmo.getHelper().traverse((object) => {
      for (const material of [(object as THREE.Mesh).material ?? []].flat()) {
        const m = material as THREE.MeshBasicMaterial & { _color?: THREE.Color }
        if (!m.color) continue
        m.userData.gizmoHex ??= m.color.getHex()
        // Siempre con `copy`: `set` puede pasar por `setHex`, que abajo queda reemplazado
        m.color.copy(new THREE.Color(axes[m.userData.gizmoHex as number] ?? palette.edge))
        delete m._color // color de reposo que recuerda el gizmo
        m.color.setHex = () => m.color.copy(highlight) // el gizmo solo lo usa para resaltar el eje elegido
      }
    })
  }
  recolorGizmo()
  let gizmoDragging = false
  let selected: { mesh: THREE.Mesh; edges: THREE.LineSegments } | null = null

  gizmo.addEventListener('dragging-changed', (event) => {
    const dragging = Boolean(event.value)
    orbit.enabled = !dragging
    const block = store.block
    if (dragging) {
      gizmoDragging = true
      store.beginStretch()
      return
    }
    if (!gizmoDragging) return
    gizmoDragging = false
    clearHighlight()
    // Al soltar un giro, la pieza se pega a las caras vecinas
    if (block && store.snapToGrid && store.transformMode === 'rotate') {
      const snapped = snapBlockToBounds(block, visibleBlocks(), SNAP_RANGE)
      if (snapped) store.stretchBlock(block.id, { pos_x: snapped.pos_x, pos_y: snapped.pos_y, pos_z: snapped.pos_z })
    }
    store.endStretch()
    refresh()
  })

  gizmo.addEventListener('change', () => {
    requestRender()
    const object = gizmo.object
    const block = store.block
    // Solo mientras se arrastra: si no, el redondeo pisaría los valores escritos a mano
    if (!gizmoDragging || !object || !block) return
    if (store.snapToGrid) {
      const step = store.gridStep
      const raw = object.position.clone()
      object.position.set(Math.round(raw.x / step) * step, Math.round(raw.y / step) * step, Math.round(raw.z / step) * step)
      if (store.transformMode === 'translate') {
        // Una cara cercana manda sobre la cuadrícula en su eje
        const snapped = snapBlockToBounds({ ...block, pos_x: raw.x, pos_y: raw.y, pos_z: raw.z }, visibleBlocks(), SNAP_RANGE)
        for (const face of snapped?.faces ?? []) object.position[face.axis] = snapped![`pos_${face.axis}`]
        showHighlight(snapped?.faces ?? [])
      }
    }
    const { position: p, rotation: r } = object
    store.stretchBlock(block.id, {
      pos_x: p.x,
      pos_y: p.y,
      pos_z: p.z,
      ...(store.transformMode === 'rotate' ? { rot_x: r.x, rot_y: r.y, rot_z: r.z } : {}),
    })
  })

  // --- Armado de la escena ---
  let token = 0
  let target: { geometry: THREE.BufferGeometry; object: THREE.Object3D } | null = null
  let solid: THREE.BufferGeometry | null = null

  function clearContent() {
    disposeLevel()
    if (solid) options.onSolid(null)
    solidData = null
    blocksGroup.clear()
    solidGroup.clear()
    edgesGroup.children.forEach((line) => {
      if (line.userData.own) (line as THREE.LineSegments).geometry.dispose()
    })
    edgesGroup.clear()
    solid?.dispose()
    solid = null
    selected = null
    target = null
  }

  /** Vuelve a armar la escena a partir del store. */
  function refresh() {
    if (disposed) return
    if (gizmoDragging && store.modelMode === 'edicion') {
      // La malla ya se mueve sola: solo se acompañan sus aristas
      if (selected) {
        selected.edges.position.copy(selected.mesh.position)
        selected.edges.rotation.copy(selected.mesh.rotation)
      }
      requestRender()
      return
    }
    handlesGroup.clear()
    if (store.modelMode === 'solidoFinal') {
      gizmo.detach()
      void renderComposite()
    } else {
      token++ // descarta un sólido que todavía se estuviera calculando
      clearContent()
      renderBlocks()
    }
    requestRender()
  }

  /** "Vista previa": el sólido calculado en segundo plano. La escena anterior queda a la vista hasta que llega. */
  async function renderComposite() {
    const turn = ++token
    const result = await computeComposite(store.blocks)
    if (result.superseded || turn !== token || disposed || store.modelMode !== 'solidoFinal') return
    clearContent()
    const geometry = compositeGeometry(result)
    if (geometry) {
      solid = geometry
      const mesh = new THREE.Mesh(geometry, cache.composite(store.viewMode))
      solidGroup.add(mesh)
      const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geometry, 20), cache.compositeEdges())
      edges.userData.own = true
      edgesGroup.add(edges)
      // Las cotas automáticas son las del pozo completo
      target = { geometry, object: mesh }
      solidData = { positions: result.positions!, index: result.index }
      options.onSolid(solidData)
      renderLevel()
    }
    requestRender()
  }

  function visibleBlocks(): HoldBlock[] {
    return store.blocks.filter((b) => !store.hiddenIds.includes(b.id))
  }

  /** Edición: cada pieza por separado, con el gizmo o los tiradores en la elegida. */
  function renderBlocks() {
    const used = new Set<string>()
    let attach: THREE.Mesh | null = null
    for (const block of store.blocks) {
      if (!GEOMETRY_TYPES[block.tipo_figura] || store.hiddenIds.includes(block.id)) continue
      const { geometry, edges } = cache.geometry(block, used)
      const isSelected = block.id === store.blockId
      const subtract = block.operacion === 'SUBSTRACCION'

      const mesh = new THREE.Mesh(geometry, cache.block(store.viewMode, isSelected, subtract))
      mesh.position.set(block.pos_x, block.pos_y, block.pos_z)
      mesh.rotation.set(block.rot_x, block.rot_y, block.rot_z)
      mesh.userData = { blockId: block.id }
      blocksGroup.add(mesh)

      const lines = new THREE.LineSegments(edges, cache.blockEdges(isSelected, subtract))
      lines.position.copy(mesh.position)
      lines.rotation.copy(mesh.rotation)
      edgesGroup.add(lines)

      if (isSelected) {
        const stretching = store.transformMode === 'stretch'
        const editable = !block.fijada && !store.measureMode
        if (editable && !stretching) attach = mesh
        if (editable && stretching) addHandles(block)
        selected = { mesh, edges: lines }
        target = { geometry, object: mesh }
      }
    }
    cache.prune(used)
    if (store.transformMode !== 'stretch') gizmo.setMode(store.transformMode)
    // Con el dedo, el gizmo más grande
    gizmo.size = options.isTouch() ? 1.6 : 1.1
    if (attach) gizmo.attach(attach)
    else gizmo.detach()
  }

  // --- Nivel de carga ---
  let level: LevelView = null
  let solidData: LevelMesh | null = null
  const levelPlane = new THREE.Plane(new THREE.Vector3(0, -1, 0), 0) // se ve lo que está debajo

  /** Las geometrías del sólido son compartidas: solo se liberan las propias. */
  function disposeLevel() {
    for (const child of [...levelGroup.children] as THREE.Mesh[]) {
      if (child.userData.own) child.geometry.dispose()
      ;(child.material as THREE.Material).dispose()
      levelGroup.remove(child)
    }
  }

  /**
   * Con el nivel a la vista el pozo queda traslúcido y lo ocupado, macizo hasta el nivel: las paredes recortadas, una
   * tapa plana (quizás inclinada) donde termina la carga y el contorno del corte.
   */
  function renderLevel() {
    disposeLevel()
    const mesh = solidGroup.children[0] as THREE.Mesh | undefined
    if (!mesh) return requestRender()
    const active = level !== null && solidData !== null
    mesh.material = active
      ? cache.shared('level|ghost', () => new THREE.MeshLambertMaterial({ color: palette.solid, transparent: true, opacity: 0.12, depthWrite: false, side: THREE.DoubleSide }))
      : cache.composite(store.viewMode)
    if (!active) return requestRender()

    const { min, max } = verticalRange(solidData!)
    const height = Math.min(level!.height ?? max - min, max - min)
    if (height <= 0) return requestRender()
    const y = min + height
    // Se ve lo que cumple y <= alto + pendiente · (x − x0). Un pelo por encima: lleno del todo no debe recortar la cara
    // de arriba
    const surface = tiltPlane(solidData!, level!.tilt)
    const norm = Math.hypot(surface.slope, 1)
    levelPlane.normal.set(surface.slope / norm, -1 / norm, 0)
    levelPlane.constant = (y - surface.slope * surface.x0 + 1e-4) / norm

    const walls = new THREE.Mesh(mesh.geometry, new THREE.MeshLambertMaterial({ color: palette.level, clippingPlanes: [levelPlane] }))
    levelGroup.add(walls, ...levelCap(mesh.geometry, y, surface))
    const outline = new THREE.BufferGeometry().setFromPoints(cargoOutline(solidData!, y - 1e-4, level!.tilt).map((p) => new THREE.Vector3(...p)))
    const line = new THREE.LineSegments(outline, new THREE.LineBasicMaterial({ color: palette.levelLine }))
    line.userData.own = true
    levelGroup.add(line)
    requestRender()
  }

  /**
   * Tapa del corte con la plantilla (stencil): se cuentan las caras traseras y delanteras que quedan bajo el nivel; donde
   * no se compensan se está mirando dentro del sólido, y ahí se pinta un plano a la altura de la carga. Respeta los
   * huecos de las piezas que restan sin tener que triangular el contorno.
   */
  function levelCap(geometry: THREE.BufferGeometry, y: number, surface: TiltPlane): THREE.Mesh[] {
    const counters = (
      [
        [THREE.BackSide, THREE.IncrementWrapStencilOp],
        [THREE.FrontSide, THREE.DecrementWrapStencilOp],
      ] as const
    ).map(([side, op]) => {
      const counter = new THREE.Mesh(
        geometry,
        new THREE.MeshBasicMaterial({
          side,
          clippingPlanes: [levelPlane],
          colorWrite: false,
          depthWrite: false,
          depthTest: false,
          stencilWrite: true,
          stencilFunc: THREE.AlwaysStencilFunc,
          stencilFail: op,
          stencilZFail: op,
          stencilZPass: op,
        }),
      )
      counter.renderOrder = 1
      return counter
    })

    geometry.computeBoundingBox()
    const box = geometry.boundingBox!
    const size = box.getSize(new THREE.Vector3())
    const center = box.getCenter(new THREE.Vector3())
    // Inclinado, el plano tiene que ser más largo para cubrir el mismo largo del pozo
    const cap = new THREE.Mesh(
      new THREE.PlaneGeometry(size.x * 1.1 * Math.hypot(surface.slope, 1), size.z * 1.1)
        .rotateX(-Math.PI / 2)
        .rotateZ(Math.atan(surface.slope)),
      new THREE.MeshBasicMaterial({
        color: palette.levelCap,
        side: THREE.DoubleSide,
        stencilWrite: true,
        stencilRef: 0,
        stencilFunc: THREE.NotEqualStencilFunc,
        stencilFail: THREE.ReplaceStencilOp,
        stencilZFail: THREE.ReplaceStencilOp,
        stencilZPass: THREE.ReplaceStencilOp,
      }),
    )
    cap.position.set(center.x, y + surface.slope * (center.x - surface.x0), center.z)
    cap.renderOrder = 2
    cap.userData.own = true
    return [...counters, cap]
  }

  function setLevel(next: LevelView) {
    level = next
    renderLevel()
  }

  // --- Imán: caras resaltadas ---
  function clearHighlight() {
    for (const mesh of highlightGroup.children) (mesh as THREE.Mesh).geometry.dispose()
    highlightGroup.clear()
    requestRender()
  }

  function showHighlight(faces: SnapFace[]) {
    clearHighlight()
    for (const { axis, value, box } of faces) {
      const size = box.getSize(new THREE.Vector3())
      const center = box.getCenter(new THREE.Vector3())
      size[axis] = 0.02
      center[axis] = value
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(size.x, size.y, size.z), highlightMaterial)
      mesh.position.copy(center)
      highlightGroup.add(mesh)
    }
  }

  // --- Estirar ---
  let drag: Drag | null = null

  function addHandles(block: HoldBlock) {
    for (const handle of getHandles(block)) {
      const activeId = drag?.handle?.id
      const axes = 'axes' in handle ? handle.axes : undefined
      const active = activeId === handle.id || axes?.some((x) => x.id === activeId) || (axes && drag?.vertex)
      const mesh = new THREE.Mesh(handleGeometry, active ? activeMaterial : axes ? vertexMaterial : handleMaterial)
      mesh.position.copy(handle.worldPoint)
      mesh.renderOrder = 999
      mesh.userData = { handle }
      handlesGroup.add(mesh)
    }
    scaleHandles()
  }

  function scaleHandles() {
    const factor = options.isTouch() ? 0.016 : 0.01
    for (const mesh of handlesGroup.children) {
      const handle = mesh.userData.handle as WorldHandle
      const size = camera.position.distanceTo(handle.worldPoint) * factor
      mesh.scale.setScalar(size)
      mesh.position.copy(handle.worldPoint)
      if ('lift' in handle && handle.lift && handle.worldDir) mesh.position.addScaledVector(handle.worldDir, size * 3)
    }
  }

  function toScreen(point: THREE.Vector3) {
    const p = point.clone().project(camera)
    return { x: ((p.x + 1) / 2) * canvas.clientWidth, y: ((1 - p.y) / 2) * canvas.clientHeight, z: p.z }
  }

  function pointer(event: PointerEvent) {
    const rect = canvas.getBoundingClientRect()
    return { x: event.clientX - rect.left, y: event.clientY - rect.top }
  }

  function pointerRay(event: PointerEvent): THREE.Ray {
    const { x, y } = pointer(event)
    raycaster.setFromCamera(new THREE.Vector2((x / canvas.clientWidth) * 2 - 1, -(y / canvas.clientHeight) * 2 + 1), camera)
    return raycaster.ray
  }

  /** Tirador bajo el puntero, medido en pantalla para que sea fácil de tomar. */
  function handleAt(event: PointerEvent): WorldHandle | null {
    const { x, y } = pointer(event)
    let best: { score: number; handle: WorldHandle } | null = null
    for (const mesh of handlesGroup.children) {
      const p = toScreen(mesh.position)
      const distance = Math.hypot(p.x - x, p.y - y)
      if (distance > (options.isTouch() ? 24 : 12)) continue
      // Entre superpuestos gana el más cercano al puntero y, a igualdad, el de adelante
      const score = distance + p.z * 4
      if (!best || score < best.score) best = { score, handle: mesh.userData.handle as WorldHandle }
    }
    return best?.handle ?? null
  }

  function axisDrag(handle: WorldStretchHandle, ray: THREE.Ray) {
    const point = handle.worldPoint.clone()
    const dir = handle.worldDir.clone()
    const d0 = dragDistance(point, dir, ray)
    return d0 === null ? null : { handle, point, dir, d0 }
  }

  function onHandleDown(event: PointerEvent) {
    if (event.target !== canvas || event.button !== 0 || !event.isPrimary) return
    const block = store.block
    if (store.measureMode || store.modelMode !== 'edicion' || store.transformMode !== 'stretch' || !block || block.fijada) return
    const picked = handleAt(event)
    if (!picked) return
    const base = { start: { ...block }, pointerId: event.pointerId, x: event.clientX, y: event.clientY, ray: pointerRay(event).clone() }
    // En el vértice la dirección se decide con el primer movimiento
    if ('axes' in picked && picked.axes) {
      drag = { ...base, vertex: picked as WorldVertexHandle, handle: null }
    } else {
      const found = axisDrag(picked as WorldStretchHandle, base.ray)
      if (!found) return
      drag = { ...base, vertex: null, ...found }
    }

    event.stopPropagation() // que la cámara no orbite
    event.preventDefault()
    store.beginStretch()
    orbit.enabled = false
    window.addEventListener('pointermove', onHandleMove)
    window.addEventListener('pointerup', stopStretch)
    window.addEventListener('pointercancel', stopStretch)
    if (drag.handle) updateStretchLabel(drag.start, drag.handle)
    refresh()
  }

  /** Vértice: elige la dirección que en pantalla más acompaña al puntero. */
  function chooseVertexAxis(event: PointerEvent, current: Drag): boolean {
    const dx = event.clientX - current.x
    const dy = event.clientY - current.y
    if (Math.hypot(dx, dy) < 6 || !current.vertex) return false
    let best: { score: number; found: NonNullable<ReturnType<typeof axisDrag>> } | null = null
    for (const axis of current.vertex.axes) {
      const a = toScreen(axis.worldPoint)
      const b = toScreen(axis.worldPoint.clone().add(axis.worldDir))
      const length = Math.hypot(b.x - a.x, b.y - a.y)
      if (length < 4) continue // casi de punta hacia la cámara
      const score = Math.abs((b.x - a.x) * dx + (b.y - a.y) * dy) / length
      const found = axisDrag(axis, current.ray)
      if (found && (!best || score > best.score)) best = { score, found }
    }
    if (!best) return false
    Object.assign(current, best.found)
    return true
  }

  function onHandleMove(event: PointerEvent) {
    if (!drag || event.pointerId !== drag.pointerId) return
    if (!drag.handle && !chooseVertexAxis(event, drag)) return
    const { start, handle, point, dir, d0 } = drag
    const t = dragDistance(point!, dir!, pointerRay(event))
    if (t === null) return
    const { block, face } = resolveStretch(start, handle!, t - d0!, visibleBlocks(), { snap: store.snapToGrid, step: store.gridStep })
    showHighlight(face ? [face] : [])
    store.stretchBlock(start.id, { [handle!.param]: block[handle!.param], pos_x: block.pos_x, pos_y: block.pos_y, pos_z: block.pos_z })
    updateStretchLabel(block, handle!)
  }

  function updateStretchLabel(block: HoldBlock, handle: WorldStretchHandle) {
    const current = singleAxisHandles(block).find((x) => x.id === handle.id)
    if (!current) return
    const { x, y } = toScreen(current.worldPoint)
    options.onStretchLabel({ param: handle.param, value: block[handle.param], x, y })
  }

  function stopStretch(event?: PointerEvent) {
    if (!drag || (event && event.pointerId !== drag.pointerId)) return
    drag = null
    options.onStretchLabel(null)
    orbit.enabled = true
    window.removeEventListener('pointermove', onHandleMove)
    window.removeEventListener('pointerup', stopStretch)
    window.removeEventListener('pointercancel', stopStretch)
    clearHighlight()
    store.endStretch()
    refresh()
  }

  // --- Cotas y Medir ---
  const dimensionData = new WeakMap<THREE.BufferGeometry, Bounds & { corners: Vec3[] }>()
  let measureStart: Vec3 | null = null
  let measureHover: { point: Vec3; type: Marker['type'] } | null = null

  function dataFor(geometry: THREE.BufferGeometry) {
    let data = dimensionData.get(geometry)
    if (!data) {
      const positions = geometry.attributes.position!.array
      data = { ...boundsOf(positions), corners: findCorners(positions, geometry.index?.array) }
      dimensionData.set(geometry, data)
    }
    return data
  }

  const project: Project = (point) => {
    const v = new THREE.Vector3(...point).project(camera)
    if (v.z < -1 || v.z > 1) return null
    return { x: ((v.x + 1) / 2) * canvas.clientWidth, y: ((1 - v.y) / 2) * canvas.clientHeight, depth: v.z }
  }

  /** Cotas automáticas del cuerpo acotado, calculadas en sus ejes (informan sus medidas aunque esté girado). */
  function autoOnes(): Dimension[] {
    if (!target) return []
    const { geometry, object } = target
    object.updateMatrixWorld()
    const eye = object.worldToLocal(camera.position.clone()).toArray() as Vec3
    const toWorld = (p: Vec3) => object.localToWorld(new THREE.Vector3(...p)).toArray() as Vec3
    return autoDimensions(dataFor(geometry), eye).map((d) => ({
      ...d,
      a: toWorld(d.a),
      b: toWorld(d.b),
      ext: d.ext.map(([from, to]) => [toWorld(from), toWorld(to)] as [Vec3, Vec3]),
    }))
  }

  /** Cotas que se están mostrando (sin la que se está por marcar). */
  function visibleDimensions(): Dimension[] {
    if (!options.showDimensions() && !store.measureMode) return []
    // Midiendo, las cotas automáticas se apartan para no confundir
    const dimensions = store.measureMode ? [] : autoOnes()
    for (const d of store.dimensions) dimensions.push(manualDimension({ a: d.a, b: d.b, eje: d.axis }))
    return dimensions
  }

  function updateOverlay() {
    const measuring = store.measureMode
    if (!options.showDimensions() && !measuring) return options.onOverlay([], [])
    const dimensions = visibleDimensions()

    const markers: Marker[] = []
    if (measuring) {
      if (measureStart && measureHover) dimensions.push(manualDimension({ a: measureStart, b: measureHover.point, eje: store.measureAxis }))
      for (const mark of [measureStart && { point: measureStart, type: 'esquina' as const }, measureHover]) {
        const p = mark && project(mark.point)
        if (p) markers.push({ x: p.x, y: p.y, type: mark!.type })
      }
    }
    options.onOverlay(toScreenShapes(dimensions, project, options.formatLength), markers)
  }

  /** Esquinas y aristas a las que se puede enganchar un punto. */
  function measurePointAt(event: PointerEvent) {
    const meshes = (store.modelMode === 'solidoFinal' ? solidGroup : blocksGroup).children as THREE.Mesh[]
    const corners: Vec3[] = []
    const edges: [Vec3, Vec3][] = []
    const v = new THREE.Vector3()
    for (const mesh of meshes) {
      mesh.updateMatrixWorld()
      for (const corner of dataFor(mesh.geometry).corners) corners.push(v.set(...corner).applyMatrix4(mesh.matrixWorld).toArray() as Vec3)
    }
    for (const line of edgesGroup.children as THREE.LineSegments[]) {
      line.updateMatrixWorld()
      const position = line.geometry.attributes.position!
      for (let i = 0; i + 1 < position.count; i += 2) {
        const end = (j: number) => v.fromBufferAttribute(position, j).applyMatrix4(line.matrixWorld).toArray() as Vec3
        edges.push([end(i), end(i + 1)])
      }
    }
    pointerRay(event)
    const hit = raycaster.intersectObjects(meshes, false)[0]
    const surface = hit ? (hit.point.toArray() as Vec3) : null
    return snapPoint(pointer(event), { corners, edges, surface }, project, options.isTouch() ? 24 : 14)
  }

  function setMeasureStart(point: Vec3 | null) {
    measureStart = point
    options.onMeasurePending(point !== null)
  }

  function addMeasurePoint(event: PointerEvent) {
    const found = measurePointAt(event)
    if (!found) return
    const point = found.point.map((n) => Math.round(n * 1000) / 1000) as Vec3 // al milímetro
    if (!measureStart) {
      setMeasureStart(point)
    } else {
      // Dos puntos sin distancia sobre el eje elegido no hacen una cota
      if (manualDimension({ a: measureStart, b: point, eje: store.measureAxis }).value < 0.005) return
      void store.addDimension(measureStart, point, store.measureAxis)
      setMeasureStart(null)
    }
    measureHover = null
    requestRender()
  }

  function resetMeasure() {
    setMeasureStart(null)
    measureHover = null
    requestRender()
  }

  // --- Selección y puntero ---
  let tap: { x: number; y: number; t: number } | null = null

  function onPointerDown(event: PointerEvent) {
    tap = null
    if (event.button !== 0 || !event.isPrimary) return
    // Sobre el gizmo no se cambia la selección
    if (gizmo.dragging || gizmo.axis !== null) return
    tap = { x: event.clientX, y: event.clientY, t: performance.now() }
  }

  function onPointerUp(event: PointerEvent) {
    const start = tap
    tap = null
    if (!start || !event.isPrimary) return
    if (Math.hypot(event.clientX - start.x, event.clientY - start.y) > TAP_MAX_MOVE_PX || performance.now() - start.t > TAP_MAX_MS) return
    // Midiendo, el toque marca un punto y no cambia la selección
    if (store.measureMode) return addMeasurePoint(event)
    pointerRay(event)
    const id = raycaster.intersectObjects(blocksGroup.children, false)[0]?.object.userData.blockId as string | undefined
    if (id) store.blockId = id
  }

  /** Vista previa del punto (y de la cota) mientras se mueve el mouse; con el dedo no hay. */
  function onPointerMove(event: PointerEvent) {
    if (!store.measureMode || event.pointerType === 'touch' || event.buttons) return
    measureHover = measurePointAt(event)
    requestRender()
  }

  canvas.addEventListener('pointerdown', onPointerDown)
  canvas.addEventListener('pointerup', onPointerUp)
  canvas.addEventListener('pointermove', onPointerMove)
  // En captura sobre el contenedor: se adelanta a la cámara si se toca un tirador
  container.addEventListener('pointerdown', onHandleDown, true)

  const resizeObserver = new ResizeObserver(() => {
    const width = container.clientWidth
    const height = container.clientHeight
    if (!width || !height) return
    camera.aspect = width / height
    camera.updateProjectionMatrix()
    renderer.setSize(width, height, false)
    requestRender()
  })
  resizeObserver.observe(container)

  // --- Imagen ---

  /**
   * Pinta en un canvas aparte lo que se ve (misma cámara, estilo y cotas) con el fondo elegido. Todo ocurre en el mismo
   * cuadro: la pantalla no parpadea. `null` si todavía no hay sólido.
   */
  function snapshot(themeId: ImageThemeId, include: { grid: boolean; axes: boolean }): HTMLCanvasElement | null {
    const shown = solidGroup.children[0] as THREE.Mesh | undefined
    if (!shown) return null
    const theme = IMAGE_THEMES[themeId]
    const width = container.clientWidth
    const height = container.clientHeight
    const scale = exportScale(width, height, window.devicePixelRatio)
    const output = document.createElement('canvas')
    output.width = Math.round(width * scale)
    output.height = Math.round(height * scale)
    const ctx = output.getContext('2d')!

    // Los colores de la imagen no dependen del tema de la app
    const imageDecor = floorDecor({
      ...palette,
      gridCenter: theme.grid[0],
      grid: theme.grid[1],
      axisX: theme.axes[0],
      axisY: theme.axes[1],
      axisZ: theme.axes[2],
    })
    const [grid, axes] = imageDecor.children as [THREE.Object3D, THREE.Object3D]
    grid.visible = include.grid
    axes.visible = include.axes
    const solidMaterial =
      store.viewMode === 'alambrico'
        ? new THREE.MeshBasicMaterial({ color: theme.wireframe, wireframe: true })
        : (cache.composite(store.viewMode).clone() as THREE.MeshStandardMaterial)
    solidMaterial.color.set(theme.solid)
    if (store.viewMode === 'alambrico') solidMaterial.color.set(theme.wireframe)
    const edgesMaterial = new THREE.LineBasicMaterial({ color: theme.edges })

    const pixelRatio = renderer.getPixelRatio()
    const background = scene.background
    const originals: [THREE.Mesh | THREE.LineSegments, THREE.Material | THREE.Material[]][] = []
    const swap = (object: THREE.Object3D, material: THREE.Material) => {
      const mesh = object as THREE.Mesh
      originals.push([mesh, mesh.material])
      mesh.material = material
    }
    try {
      scene.background = new THREE.Color(theme.background)
      fog.color.set(theme.background)
      scene.add(imageDecor)
      decor.visible = false
      // Con el nivel de carga a la vista, el pozo sigue traslúcido
      if (!level) swap(shown, solidMaterial)
      for (const line of edgesGroup.children) swap(line, edgesMaterial)
      renderer.setPixelRatio(scale)
      renderer.render(scene, camera)
      // Hay que copiar antes de ceder el control: el navegador descarta el cuadro
      ctx.drawImage(renderer.domElement, 0, 0, output.width, output.height)
    } finally {
      for (const [object, material] of originals) object.material = material
      scene.background = background
      fog.color.set(palette.background)
      scene.remove(imageDecor)
      disposeObject(imageDecor)
      solidMaterial.dispose()
      edgesMaterial.dispose()
      decor.visible = store.showGrid
      renderer.setPixelRatio(pixelRatio)
      renderer.render(scene, camera)
    }

    ctx.scale(output.width / width, output.height / height)
    paintDimensions(ctx, toScreenShapes(visibleDimensions(), project, options.formatLength), theme)
    return output
  }

  /** Al cambiar de tema. */
  function recolor() {
    palette = cubePalette()
    cache.recolor(palette)
    scene.background = new THREE.Color(palette.background)
    fog.color.set(palette.background)
    scene.remove(decor)
    disposeObject(decor)
    decor = floorDecor(palette)
    scene.add(decor)
    handleMaterial.color.set(palette.handle)
    vertexMaterial.color.set(palette.vertex)
    activeMaterial.color.set(palette.handleActive)
    highlightMaterial.color.set(palette.vertex)
    recolorGizmo()
    refresh()
  }

  function setGridVisible(visible: boolean) {
    decor.visible = visible
    requestRender()
  }

  function dispose() {
    stopStretch()
    disposed = true
    cancelAnimationFrame(frame)
    resizeObserver.disconnect()
    canvas.removeEventListener('pointerdown', onPointerDown)
    canvas.removeEventListener('pointerup', onPointerUp)
    canvas.removeEventListener('pointermove', onPointerMove)
    container.removeEventListener('pointerdown', onHandleDown, true)
    clearHighlight()
    clearContent()
    cache.dispose()
    disposeObject(decor)
    handleGeometry.dispose()
    for (const m of [handleMaterial, vertexMaterial, activeMaterial, highlightMaterial]) m.dispose()
    gizmo.dispose()
    orbit.dispose()
    renderer.dispose()
  }

  refresh()
  return {
    refresh,
    requestRender,
    recolor,
    setView,
    setGridVisible,
    resetMeasure,
    hasMeasureStart: () => measureStart !== null,
    setLevel,
    snapshot,
    dispose,
  }
}

export type Viewer = ReturnType<typeof createViewer>
