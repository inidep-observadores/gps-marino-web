import type { IconDefinition } from '@fortawesome/free-solid-svg-icons'

/**
 * Fauna marina para anotar avistajes e interacciones. Font Awesome gratuito no los tiene: son dibujos propios, rellenos
 * y en una caja de 512 × 512 como los demás, con la misma forma que usan sus íconos (`[ancho, alto, [], código, trazo]`).
 */
export type MarkIconShape = Pick<IconDefinition, 'icon'>

const shape = (path: string): MarkIconShape => ({ icon: [512, 512, [], '', path] })

/** Hueco redondo (ojo): se recorre al revés que el contorno para que quede calado. */
const eye = (x: number, y: number, r: number) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`

/** Vista desde arriba, con el dibujo del caparazón calado. */
export const seaTurtle = shape(
  'M256 18C290 18 306 46 306 78C306 100 298 116 288 128C312 136 332 150 346 168C392 130 452 122 504 152C492 196 440 222 384 232C390 252 392 270 392 290C392 308 390 326 385 342C422 356 450 388 452 434C414 446 374 428 352 398C328 428 298 448 272 456L256 500L240 456C214 448 184 428 160 398C138 428 98 446 60 434C62 388 90 356 127 342C122 326 120 308 120 290C120 270 122 252 128 232C72 222 20 196 8 152C60 122 120 130 166 168C180 150 200 136 224 128C214 116 206 100 206 78C206 46 222 18 256 18Z' +
    'M256 192L184 234L184 326L256 368L328 326L328 234ZM256 224L300 250L300 310L256 336L212 310L212 250Z',
)

/** De perfil, con el soplo. */
export const whale = shape(
  'M16 308C16 214 96 164 192 164C284 164 334 216 366 272C382 300 398 298 406 272C414 246 416 222 410 204C374 204 340 180 332 140C376 132 418 148 436 178C450 146 478 126 508 128C510 176 482 210 448 214C462 250 462 300 434 346C396 408 316 436 224 436C108 436 16 392 16 308Z' +
    eye(122, 300, 24) +
    'M150 136C150 108 128 92 96 98C100 62 150 52 172 90C194 52 244 62 248 98C216 92 194 108 194 136Z',
)

/** Gaviota en vuelo, de perfil y con las alas en alto (vista desde arriba se confundía con un avión). */
export const seabird = shape(
  'M8 250C44 238 62 204 102 202C136 200 160 220 176 246C194 252 212 254 228 254C230 156 302 62 456 22C432 76 428 118 410 150C402 204 376 248 344 278C394 284 446 286 506 266C486 318 440 346 388 348C346 394 276 412 218 390C168 370 132 328 114 280C92 268 52 264 8 250Z' +
    eye(106, 236, 14),
)

/** Sentado, con el hocico en alto. */
export const seaLion = shape(
  'M84 34C100 22 122 30 130 46C170 40 206 62 220 100C232 136 240 180 270 215C320 266 388 300 420 380C432 405 454 404 470 390C484 376 498 362 508 348C516 392 498 426 462 440C482 446 500 458 508 476C472 490 428 480 400 462C362 472 320 468 290 456C262 478 216 492 150 492C122 492 100 488 90 480C108 452 148 436 190 430C150 380 126 322 130 256C133 212 140 172 122 142C104 132 82 120 68 100C54 90 50 70 58 54C64 44 72 38 84 34Z' +
    'M12 82L68 78L68 88L14 92ZM20 120L72 92L78 100L26 128Z' +
    eye(112, 66, 13),
)
