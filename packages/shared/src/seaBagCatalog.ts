/**
 * Lista base del bolso de marea del observador (de la planilla del programa de observadores).
 *
 * - `id` es estable: las marcas y los cambios del usuario se guardan por id. No renombrar ni reutilizar.
 * - Un mismo id puede repetirse en entradas de pesquerías distintas (cambia la nota), nunca dentro de una pesquería.
 * - `consult`: hay que consultarlo en cada marea (quién lo da o si corresponde).
 */

export const FISHERIES = ['trawl', 'longline', 'crab', 'scallop', 'squid'] as const
export type Fishery = (typeof FISHERIES)[number]

export const BAG_CATEGORIES = ['documents', 'sampling', 'tech', 'clothing', 'safety', 'health'] as const
export type BagCategory = (typeof BAG_CATEGORIES)[number]

export const TASK_MOMENTS = ['before', 'onboard', 'return'] as const
export type TaskMoment = (typeof TASK_MOMENTS)[number]

export type Localized = readonly [es: string, en: string]

export type Provider = 'inidep' | 'vessel'

/** Cantidad que depende de los días de marea: rango de prendas de más, o "toda la marea y extra". */
export type TripQuantity = { extra: readonly [number, number] } | 'wholeTrip'

export interface CatalogItem {
  id: string
  name: Localized
  category: BagCategory
  /** Sin valor = común a todas las pesquerías. */
  fishery?: Fishery
  qty?: Localized | string | TripQuantity
  /** Sin valor = lo pone el observador. */
  provider?: Provider
  consult?: boolean
  note?: Localized
  /** Cómo viaja en avión. */
  flight?: 'checked' | 'carryOn'
}

export interface CatalogTask {
  id: string
  moment: TaskMoment
  text: Localized
}

type Extra = Omit<CatalogItem, 'id' | 'name' | 'category' | 'fishery'>

const list = (category: BagCategory, rows: [string, string, string, Extra?][], fishery?: Fishery): CatalogItem[] =>
  rows.map(([id, es, en, extra]) => ({ id, name: [es, en], category, ...(fishery && { fishery }), ...extra }))

const ONE_EACH: Localized = ['1 de cada uno', '1 of each']
const ONE_EACH_F: Localized = ['1 de cada una', '1 of each']
const SEVERAL: Localized = ['Varios', 'Several']
const SEVERAL_PAIRS: Localized = ['Varios pares', 'Several pairs']
const pairs = (n: string): Localized => [`${n} ${n === '1' ? 'par' : 'pares'}`, `${n} ${n === '1' ? 'pair' : 'pairs'}`]
const ONE_OR_TWO_PAIRS: Localized = ['1 o 2 pares', '1 or 2 pairs']
const PER_PROTOCOL: Localized = ['Según el protocolo de la marea', 'As set by the trip protocol']
const ASK_SOUTH: Localized = ['Si la marea es en zona austral', 'If the trip is in southern waters']

/**
 * El INIDEP todavía no tiene ictiómetros (entrega regla metálica y cinta métrica). Cuando los haya, poner en `true`:
 * vuelven el ictiómetro, sus tornillos y su mención en las tareas.
 */
const MEASURING_BOARD_AVAILABLE: boolean = false
const MEASURING_BOARD_IDS = ['measuring-board', 'board-screws']

const COMMON: CatalogItem[] = [
  ...list('documents', [
    ['seaman-book', 'Cédula de embarque', 'Boarding card', { qty: '1', note: ['Vigente. Sumar la libreta, si la tienes', 'Must be valid. Add your seaman’s book if you have one'] }],
    ['id-card', 'DNI', 'National ID (DNI)', { qty: '1' }],
    ['health-card', 'Carnet de obra social', 'Health insurance card', { qty: '1' }],
    ['boarding-order', 'Designación de embarque', 'Boarding assignment', { qty: '1', provider: 'inidep' }],
    ['tickets', 'Pasajes', 'Travel tickets', { provider: 'vessel' }],
    ['wallet', 'Billetera, tarjetas y efectivo', 'Wallet, cards and cash'],
    ['emergency-contacts', 'Lista de contactos de emergencia', 'Emergency contact list', { qty: '1', note: ['Impresa o plastificada', 'Printed or laminated'] }],
    ['document-copies', 'Copia de los documentos', 'Copies of your documents', { qty: '1', note: ['En papel y en el celular, sin depender de internet', 'On paper and on your phone, available offline'] }],
  ]),
  ...list('sampling', [
    ['protocols', 'Protocolos y catálogos de identificación', 'Protocols and identification guides', { provider: 'inidep', note: ['Alcanza en digital si están guardados sin conexión', 'Digital copies are enough if saved offline'] }],
    ['paper-forms', 'Planillas de papel y carpeta', 'Paper forms and folder', { provider: 'inidep', note: ['Llevar aunque se registre en la notebook', 'Take them even if you record on the laptop'] }],
    ['clipboard', 'Planillero', 'Clipboard', { qty: '1', provider: 'inidep' }],
    ['notebook-paper', 'Libreta o cuaderno', 'Notebook or pad', { qty: '2', provider: 'inidep' }],
    ['pencils', 'Lápices negros o portaminas', 'Pencils or mechanical pencils', { qty: SEVERAL, provider: 'inidep', note: ['Llevar minas de repuesto', 'Take spare leads'] }],
    ['pens', 'Birome, marcadores indelebles y resaltador', 'Pen, permanent markers and highlighter', { qty: SEVERAL, provider: 'inidep' }],
    ['eraser', 'Goma y sacapuntas', 'Eraser and sharpener', { qty: ONE_EACH, provider: 'inidep' }],
    ['calculator', 'Calculadora', 'Calculator', { qty: '1', note: ['Opcional: la reemplaza el celular', 'Optional: your phone can replace it'] }],
    ['watch', 'Reloj', 'Watch', { qty: '1', note: ['Resistente al agua', 'Water resistant'] }],
    ['measuring-board', 'Ictiómetro', 'Measuring board', { qty: '1', consult: true }],
    ['board-screws', 'Tornillos del ictiómetro y destornillador / llave', 'Measuring board screws and screwdriver / wrench', { qty: ['1 juego', '1 set'], note: ['Sumar tornillos de repuesto', 'Add spare screws'] }],
    ['tape-measure', 'Cinta métrica', 'Tape measure', { qty: '1', provider: 'inidep' }],
    ['steel-ruler', 'Regla metálica', 'Steel ruler', { qty: '1', provider: 'inidep', note: ['Condrictios y calamar', 'Sharks, rays and squid'] }],
    ['caliper', 'Calibre plástico', 'Plastic caliper', { qty: '2', provider: 'inidep', note: ['Uno de repuesto', 'One as a spare'] }],
    ['hand-scale', 'Balanza de mano', 'Hand scale', { qty: '1', provider: 'inidep', note: ['Con pilas de repuesto si las usa', 'With spare batteries if it uses them'] }],
    ['knife', 'Cuchillo con funda', 'Knife with sheath', { qty: '1', provider: 'inidep', flight: 'checked' }],
    ['otolith-forceps', 'Pinzas para otolitos', 'Otolith forceps', { qty: '1', provider: 'inidep', flight: 'checked' }],
    ['dissecting-scissors', 'Tijera de disección', 'Dissecting scissors', { qty: '1', provider: 'inidep', flight: 'checked' }],
    ['envelopes', 'Sobres para otolitos y muestras', 'Envelopes for otoliths and samples', { provider: 'inidep', note: PER_PROTOCOL }],
    ['sample-bags', 'Bolsas, rótulos y precintos para muestras', 'Sample bags, labels and seals', { provider: 'inidep', note: PER_PROTOCOL }],
    ['waterproof-paper', 'Papel resistente al agua', 'Waterproof paper', { provider: 'inidep', note: ['Para anotar en cubierta', 'For notes on deck'] }],
  ]),
  ...list('tech', [
    ['laptop', 'Notebook o tablet con cargador', 'Laptop or tablet with charger', { qty: '1', note: ['En funda impermeable o bolsa hermética', 'In a waterproof case or sealed bag'] }],
    ['mouse', 'Mouse, teclado y numpad', 'Mouse, keyboard and numpad', { qty: '1', note: ['Teclado y numpad: opcionales', 'Keyboard and numpad are optional'] }],
    ['phone', 'Celular, cargador y cable', 'Phone, charger and cable', { qty: '1', note: ['Sumar un cable de repuesto', 'Add a spare cable'] }],
    ['phone-pouch', 'Funda estanca para el celular', 'Waterproof phone pouch', { qty: '1' }],
    ['inidep-apps', 'Otras aplicaciones del INIDEP', 'Other INIDEP apps', { provider: 'inidep', note: ['Probadas sin conexión', 'Tested offline'] }],
    ['camera', 'Cámara o celular secundario', 'Camera or spare phone', { qty: '1', note: ['Con cargador, batería y tarjetas de memoria extra', 'With charger, extra battery and memory cards'] }],
    ['drives', 'Disco SSD o pendrives', 'SSD drive or USB sticks', { qty: '2', note: ['Dos copias de los datos en lugares distintos', 'Two copies of the data in different places'] }],
    ['power-bank', 'Power bank de 20.000 mAh', '20,000 mAh power bank', { qty: '1', flight: 'carryOn' }],
    ['power-strip', 'Zapatilla o alargue', 'Power strip or extension cord', { qty: '1' }],
    ['plug-adapter', 'Adaptador de 3 a 2 patas', '3-to-2 pin plug adapter', { qty: '1' }],
    ['us-adapter', 'Adaptador para tomas de 110 V (ficha americana)', 'Adapter for 110 V sockets (US plug)', { qty: '1', note: ['Para buques con tomas de 110 V. No convierte la tensión: el cargador debe decir 100-240 V', 'For vessels with 110 V sockets. It does not convert voltage: the charger must say 100-240 V'] }],
    ['batteries', 'Pilas', 'Batteries', { note: ['Las que usen la linterna y la balanza', 'Whatever your torch and scale use'] }],
    ['network-cable', 'Cable de red', 'Network cable', { qty: '1', note: ['Opcional', 'Optional'] }],
    ['headphones', 'Auriculares y cargador', 'Headphones and charger', { qty: '1', note: ['Con cancelación de ruido si es posible', 'Noise cancelling if possible'] }],
    ['books', 'E-reader o libros', 'E-reader or books'],
    ['media', 'Películas, series, música y podcasts', 'Films, series, music and podcasts', { note: ['Descargados: no siempre hay internet a bordo', 'Downloaded: there is not always internet on board'] }],
  ]),
  ...list('clothing', [
    ['underwear', 'Ropa interior', 'Underwear', { qty: { extra: [3, 4] }, note: ['Menos cantidad si hay lavarropas a bordo', 'Fewer if there is a washing machine on board'] }],
    ['bras', 'Corpiños o tops deportivos', 'Bras or sports tops', { qty: ['3 o 4', '3 or 4'], note: ['Si corresponde. De secado rápido y sin aro', 'If applicable. Quick drying and wire free'] }],
    ['thermal-socks', 'Medias térmicas o gruesas', 'Thermal or thick socks', { qty: pairs('4'), note: ['Para las botas', 'For the boots'] }],
    ['socks', 'Medias comunes', 'Regular socks', { qty: pairs('4'), note: ['Para el camarote', 'For the cabin'] }],
    ['base-layers', 'Camiseta y calza térmicas', 'Thermal top and leggings', { qty: ['2 de cada una', '2 of each'] }],
    ['t-shirts', 'Remeras de manga corta y larga', 'Short and long sleeve T-shirts', { qty: '3', note: ['Transpirables y de secado rápido', 'Breathable and quick drying'] }],
    ['fleeces', 'Buzos de polar o frisa', 'Fleece or sweatshirts', { qty: '3' }],
    ['work-trousers', 'Pantalones de trabajo', 'Work trousers', { qty: '3', note: ['Cargo o jogging grueso', 'Cargo or heavy joggers'] }],
    ['loungewear', 'Conjunto de descanso', 'Loungewear', { qty: ['1 o 2', '1 or 2'], note: ['Sirve para ir al baño si es compartido', 'Useful if the bathroom is shared'] }],
    ['shore-clothes', 'Ropa de viaje y puerto', 'Travel and port clothes', { qty: '2' }],
    ['jacket', 'Campera', 'Jacket', { qty: '1' }],
    ['neck-warmer', 'Cuello polar y gorro de lana', 'Neck warmer and wool hat', { qty: ONE_EACH }],
    ['bedding', 'Sábanas y funda de almohada', 'Sheets and pillowcase', { qty: ['1 juego', '1 set'], consult: true, note: ['Preguntar si las da el buque', 'Ask whether the vessel provides them'] }],
    ['laundry-bags', 'Bolsas para ropa', 'Laundry bags', { qty: ['2 o 3', '2 or 3'], note: ['Separar limpia, sucia y mojada', 'Keep clean, dirty and wet apart'] }],
    ['hangers', 'Perchas o broches', 'Hangers or clothes pegs', { note: ['Opcional', 'Optional'] }],
  ]),
  ...list('safety', [
    ['oilskins', 'Traje de agua: jardinero y chaqueta', 'Oilskins: bib trousers and jacket', { qty: '1', provider: 'inidep', note: ['Confirmar talle y probarlo con abrigo debajo', 'Check the size and try it over warm clothes'] }],
    ['sleeves', 'Mangas', 'Oversleeves', { qty: pairs('1'), consult: true }],
    ['boots', 'Botas de goma con puntera de acero', 'Steel toe rubber boots', { qty: pairs('1'), provider: 'inidep', note: ['Antideslizantes, con plantillas. Confirmar talle', 'Non slip, with insoles. Check the size'] }],
    ['indoor-shoes', 'Zapatillas para el interior', 'Indoor shoes', { qty: pairs('1') }],
    ['flip-flops', 'Ojotas o crocs para la ducha', 'Flip-flops or crocs for the shower', { qty: pairs('1'), note: ['Importante', 'Important'] }],
    ['rubber-gloves', 'Guantes de goma o nitrilo', 'Rubber or nitrile gloves', { qty: SEVERAL_PAIRS, provider: 'vessel', note: ['Llevar propios si se usa talle chico: a bordo suele haber pocos', 'Take your own if you wear a small size: there are usually few on board'] }],
    ['warm-gloves', 'Guantes de lana o térmicos', 'Wool or thermal gloves', { qty: pairs('2') }],
    ['torch', 'Linterna', 'Torch', { qty: '1', note: ['Mejor frontal, deja las manos libres', 'A head torch is better, hands free'] }],
    ['sunglasses', 'Anteojos de sol con filtro UV', 'UV sunglasses', { qty: '1', note: ['Imprescindibles en centolla y calamar', 'Essential in king crab and squid trips'] }],
    ['glasses', 'Lentes de leer o de contacto', 'Reading glasses or contact lenses', { qty: ['1 + repuesto', '1 + spare'], note: ['Si corresponde', 'If applicable'] }],
    ['tape', 'Cinta aisladora y cinta americana', 'Electrical tape and duct tape', { qty: ONE_EACH_F }],
    ['helmet', 'Casco y chaleco salvavidas de trabajo', 'Helmet and work life vest', { qty: ONE_EACH, provider: 'vessel', note: ['Confirmar quién los da y que ajusten al cuerpo', 'Confirm who provides them and that they fit'] }],
  ]),
  ...list('health', [
    ['toiletry-bag', 'Neceser', 'Toiletry bag', { qty: '1', note: ['Cepillo y pasta dental, enjuague, jabón, shampoo, desodorante, peine, crema', 'Toothbrush and paste, mouthwash, soap, shampoo, deodorant, comb, cream'] }],
    ['sunscreen', 'Protector solar y bálsamo labial', 'Sunscreen and lip balm', { qty: ONE_EACH }],
    ['shaving', 'Elementos de afeitar o depilar', 'Shaving or hair removal items'],
    ['nail-clipper', 'Alicate y espejo de mano', 'Nail clipper and hand mirror', { qty: ONE_EACH }],
    ['hair-ties', 'Gomitas o hebillas para el pelo', 'Hair ties or clips', { qty: ['Varias', 'Several'], note: ['Si corresponde. Pelo recogido cerca de cintas y máquinas', 'If applicable. Tie hair back near belts and machinery'] }],
    ['menstrual', 'Productos menstruales', 'Menstrual products', { qty: 'wholeTrip', note: ['Si corresponde. A bordo no se consiguen. Sumar bolsitas para descarte', 'If applicable. Not available on board. Add disposal bags'] }],
    ['towels', 'Toalla de secado rápido', 'Quick drying towel', { qty: '2', note: ['Una para el cuerpo y otra para el pelo o las manos', 'One for the body, one for hair or hands'] }],
    ['laundry-soap', 'Jabón para lavar ropa', 'Laundry soap', { note: ['Preguntar si hay lavarropas', 'Ask whether there is a washing machine'] }],
    ['first-aid', 'Botiquín personal', 'Personal first aid kit', { qty: '1', note: ['Analgésicos, curitas, apósitos para ampollas', 'Painkillers, plasters, blister pads'] }],
    ['seasickness', 'Medicación para el mareo', 'Seasickness medication', { note: ['Puede dar sueño: consultar y probar antes de embarcar', 'It may cause drowsiness: ask a doctor and try it before boarding'] }],
    ['medication', 'Medicación personal', 'Personal medication', { qty: 'wholeTrip', note: ['Con receta. Incluye anticonceptivos si se usan', 'With prescription. Includes contraceptives if used'] }],
    ['earplugs', 'Tapones para los oídos', 'Earplugs', { qty: SEVERAL_PAIRS }],
    ['sewing', 'Aguja, hilo y bandas elásticas', 'Needle, thread and elastic bands'],
    ['mug', 'Taza y cucharita', 'Mug and teaspoon', { qty: ONE_EACH_F }],
    ['flask', 'Termo y mate, o vaso térmico con tapa', 'Flask and mate, or lidded travel mug', { qty: '1', note: ['Sumar botella de agua', 'Add a water bottle'] }],
  ]),
]

const HEADGEAR = 'headscarf'
const SPARE_OILSKINS = 'spare-oilskins'
const obs = (fishery: Fishery, es: Localized, name: Localized): CatalogItem => ({ id: `obs-${fishery}`, name, category: 'tech', fishery, qty: '1', provider: 'inidep', note: es })

const BY_FISHERY: CatalogItem[] = [
  ...list('clothing', [[HEADGEAR, 'Gorra o pañuelo para el pelo', 'Cap or headscarf', { qty: '1', note: ['Protege de escamas y olor', 'Keeps off scales and smell'] }]], 'trawl'),
  ...list('safety', [[SPARE_OILSKINS, 'Ropa de agua de repuesto o parches', 'Spare oilskins or patches', { qty: '1' }]], 'trawl'),
  obs('trawl', ['Programa de carga de datos para arrastre', 'Data entry software for trawl'], ['OBS 2027 instalado en la notebook', 'OBS 2027 installed on the laptop']),

  ...list('clothing', [[HEADGEAR, 'Gorra o pañuelo para el pelo', 'Cap or headscarf', { qty: '1', note: ['Igual que en arrastre', 'Same as for trawl'] }]], 'longline'),
  ...list('safety', [[SPARE_OILSKINS, 'Ropa de agua de repuesto o parches', 'Spare oilskins or patches', { qty: '1', note: ['Los anzuelos pueden rasgarla', 'Hooks can tear them'] }]], 'longline'),
  obs('longline', ['Programa de carga de datos para palangre', 'Data entry software for longline'], ['OBS 2027 instalado en la notebook', 'OBS 2027 installed on the laptop']),
  ...list('safety', [
    ['cut-gloves', 'Guantes anticorte', 'Cut resistant gloves', { qty: ONE_OR_TWO_PAIRS, consult: true, note: ['Por los anzuelos: resisten cortes, no siempre pinchazos', 'Because of hooks: they stop cuts, not always punctures'] }],
    ['goggles', 'Antiparras transparentes', 'Clear goggles', { qty: '1', consult: true, note: ['Por anzuelos y líneas en tensión', 'Because of hooks and lines under tension'] }],
  ], 'longline'),
  ...list('clothing', [
    ['extra-layers', 'Doble capa de polar y rompevientos', 'Extra fleece and windbreaker', { qty: '1', consult: true, note: ASK_SOUTH }],
    ['balaclava', 'Pasamontañas térmico', 'Thermal balaclava', { qty: '1', consult: true, note: ASK_SOUTH }],
  ], 'longline'),
  ...list('sampling', [
    ['tally-counter', 'Contador manual', 'Hand tally counter', { qty: '1', consult: true, note: ['Para contar anzuelos o capturas', 'To count hooks or catch'] }],
    ['seabird-guide', 'Guía de aves y mamíferos marinos', 'Seabird and marine mammal guide', { qty: '1', provider: 'inidep', consult: true, note: ['Para registrar captura incidental', 'To record bycatch'] }],
  ], 'longline'),

  ...list('safety', [['cut-gloves', 'Guantes anticorte o antiespinas', 'Cut or spine resistant gloves', { qty: ONE_OR_TWO_PAIRS, provider: 'vessel', note: ['Confirmar que haya del talle propio', 'Confirm there are some in your size'] }]], 'crab'),
  ...list('sampling', [['extra-calipers', 'Calibres plásticos extra', 'Extra plastic calipers', { qty: '2', provider: 'inidep', note: ['Largo de caparazón', 'Carapace length'] }]], 'crab'),
  ...list('clothing', [
    ['extra-layers', 'Doble capa de polar y rompevientos', 'Extra fleece and windbreaker', { qty: '1', note: ['Debajo del traje de agua', 'Under the oilskins'] }],
    ['balaclava', 'Pasamontañas térmico', 'Thermal balaclava', { qty: '1' }],
    ['hand-warmers', 'Calentadores de manos descartables', 'Disposable hand warmers', { qty: SEVERAL, note: ['Opcional', 'Optional'] }],
  ], 'crab'),
  obs('crab', ['Programa de carga de datos', 'Data entry software'], ['Centolla OBS instalado en la notebook', 'Centolla OBS installed on the laptop']),

  ...list('safety', [
    ['ear-defenders', 'Protección auditiva de copa', 'Ear defenders', { qty: '1', provider: 'inidep', note: ['Zarandas y rolos', 'Screens and rollers'] }],
    ['goggles', 'Antiparras transparentes', 'Clear goggles', { qty: '1', consult: true, note: ['Salpicaduras y pedazos de valva', 'Splashes and shell fragments'] }],
  ], 'scallop'),
  ...list('sampling', [['extra-calipers', 'Calibres plásticos extra', 'Extra plastic calipers', { qty: '2', provider: 'inidep' }]], 'scallop'),
  obs('scallop', ['Programa de carga de datos', 'Data entry software'], ['OBS Vieira 2027 instalado en la notebook', 'OBS Vieira 2027 installed on the laptop']),

  ...list('safety', [['dark-oilskins', 'Ropa de agua oscura', 'Dark oilskins', { qty: '1', note: ['La tinta no sale', 'Ink does not wash off'] }]], 'squid'),
  ...list('health', [
    ['sleep-mask', 'Antifaz para dormir', 'Sleep mask', { qty: '1', note: ['Se duerme de día', 'You sleep during the day'] }],
    ['wipes', 'Toallitas húmedas y desengrasante de manos', 'Wet wipes and hand degreaser', { note: ['Para sacar la tinta', 'To remove ink'] }],
  ], 'squid'),
  obs('squid', ['Programa de carga de datos para poteros', 'Data entry software for jiggers'], ['OBS 2027 instalado en la notebook', 'OBS 2027 installed on the laptop']),
]

export const SEA_BAG_ITEMS: readonly CatalogItem[] = [...COMMON, ...BY_FISHERY].filter(
  (item) => MEASURING_BOARD_AVAILABLE || !MEASURING_BOARD_IDS.includes(item.id),
)

const tasks = (moment: TaskMoment, rows: [string, string, string][]): CatalogTask[] => rows.map(([id, es, en]) => ({ id, moment, text: [es, en] }))

export const SEA_BAG_TASKS: readonly CatalogTask[] = [
  ...tasks('before', [
    ['expiry', 'Revisar el vencimiento de la cédula de embarque y de la revisión médica', 'Check the expiry dates of your boarding card and medical check'],
    ['ask-vessel', 'Preguntar al buque: sábanas, lavarropas, internet, camarote y baño compartidos o no', 'Ask the vessel: sheets, washing machine, internet, shared or private cabin and bathroom'],
    ['ask-providers', 'Verificar quién provee los elementos marcados «Consultar»', 'Check who provides the items marked “Ask”'],
    ['sizes', 'Pasar talles de ropa de agua, botas, guantes y chaleco a quien los provee', 'Send your oilskin, boot, glove and life vest sizes to whoever provides them'],
    ['duration', 'Confirmar duración de la marea y calcular ropa, medicación e higiene con margen', 'Confirm the trip length and plan clothes, medication and toiletries with a margin'],
    ['obs', 'Instalar la última versión del OBS de la pesquería, probar una carga sin conexión y guardar el instalador en un pendrive', 'Install the latest OBS version for the fishery, test data entry offline and keep the installer on a USB stick'],
    ['downloads', 'Descargar protocolos, catálogos y entretenimiento', 'Download protocols, guides and entertainment'],
    ['batteries', 'Cargar baterías y vaciar tarjetas de memoria (con copia previa)', 'Charge batteries and clear memory cards (back them up first)'],
    MEASURING_BOARD_AVAILABLE
      ? ['scale', 'Probar la balanza y armar el ictiómetro', 'Test the scale and assemble the measuring board']
      : ['scale', 'Probar la balanza', 'Test the scale'],
    ['flying', 'Si se viaja en avión: cuchillo, tijera y pinzas despachados; power bank en mano', 'If flying: knife, scissors and forceps in checked luggage; power bank in hand luggage'],
    ['home', 'Dejar en casa los datos del buque, la empresa y la fecha estimada de regreso', 'Leave the vessel, company and expected return date with someone at home'],
  ]),
  ...tasks('onboard', [
    ['muster', 'Ubicar chaleco, traje de inmersión del talle propio y punto de reunión', 'Locate your life vest, an immersion suit in your size and the muster station'],
    ['daily-copy', 'Hacer una copia diaria de los datos en un segundo dispositivo', 'Copy your data to a second device every day'],
  ]),
  ...tasks('return', [
    ['deliver', 'Entregar datos y muestras, y guardar una copia', 'Hand in data and samples, and keep a copy'],
    MEASURING_BOARD_AVAILABLE
      ? ['rinse', 'Lavar con agua dulce y secar traje, botas, calibres, balanza e ictiómetro', 'Rinse with fresh water and dry oilskins, boots, calipers, scale and measuring board']
      : ['rinse', 'Lavar con agua dulce y secar traje, botas, calibres y balanza', 'Rinse with fresh water and dry oilskins, boots, calipers and scale'],
    ['restock', 'Reponer botiquín, higiene, pilas, sobres y lápices', 'Restock first aid kit, toiletries, batteries, envelopes and pencils'],
    ['review', 'Anotar qué faltó y qué sobró, y corregir esta lista', 'Note what was missing or unused, and fix this list'],
  ]),
]
