/**
 * Prepara `CHANGELOG.md` para la hoja de Novedades:
 * - quita el título (ya lo pone la hoja) y los párrafos del preámbulo que hablan del versionado (sirven a quien
 *   mantiene el proyecto, no a quien usa la app);
 * - «## [0.11.0] - 2026-11-30» pasa a «## 0.11.0 · 30/11/2026».
 */
export function changelogForApp(source: string): string {
  const text = source.replace(/\r\n/g, '\n')
  const first = text.search(/^## /m)
  const preamble = first < 0 ? text : text.slice(0, first)
  const entries = first < 0 ? '' : text.slice(first)
  const intro = preamble
    .split(/\n{2,}/)
    .filter((p) => p.trim() && !p.startsWith('# ') && !/versionado|semver/i.test(p))
    .join('\n\n')
  const body = entries.replace(/^## \[(.+?)\] - (\d{4})-(\d{2})-(\d{2})/gm, '## $1 · $4/$3/$2')
  return intro ? `${intro}\n\n${body}` : body
}
