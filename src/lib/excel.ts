/** Exporta uma tabela simples para .xlsx (biblioteca carregada só quando usada). */
export async function exportarExcel(arquivo: string, cabecalhos: string[], linhas: (string | number | null)[][]) {
  const { default: writeXlsxFile } = await import('write-excel-file/browser');
  const negrito = cabecalhos.map((h) => ({ value: h, fontWeight: 'bold' as const }));
  // Texto que começa com = + - @ vira fórmula no Excel: prefixo com apóstrofo (injeção de CSV/fórmula).
  const seguro = (v: string | number | null) =>
    typeof v === 'string' && /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
  await writeXlsxFile([negrito, ...linhas.map((l) => l.map((v) => ({ value: seguro(v) ?? '' })))]).toFile(arquivo);
}
