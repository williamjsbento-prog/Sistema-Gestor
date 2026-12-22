/**
 * Toda imagem enviada pelo usuário é redesenhada num <canvas> e salva como PNG:
 *  - SVG vira bitmap (SVG pode conter <script>; o bucket nem aceita SVG);
 *  - metadados EXIF somem (fotos de celular trazem localização GPS);
 *  - o tamanho é limitado, e um arquivo disfarçado de imagem falha ao decodificar.
 */
export const TIPOS_ACEITOS = ['image/png', 'image/jpeg', 'image/svg+xml', 'image/webp'];
export const TAMANHO_MAXIMO = 2 * 1024 * 1024;

export function validarArquivoImagem(f: File): string | null {
  if (!TIPOS_ACEITOS.includes(f.type)) return 'Use uma imagem PNG, JPG ou SVG.';
  if (f.size > TAMANHO_MAXIMO) return 'A imagem precisa ter até 2 MB.';
  return null;
}

async function carregar(arquivo: Blob): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(arquivo);
  try {
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    await img.decode();
    return img;
  } catch {
    throw new Error('Não conseguimos ler esta imagem.');
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Redesenha a imagem em PNG com no máximo `lado` px no maior lado (opcionalmente quadrada). */
export async function normalizarImagem(arquivo: File, { lado = 512, quadrada = false } = {}): Promise<Blob> {
  const img = await carregar(arquivo);
  const w = img.naturalWidth || lado, h = img.naturalHeight || lado;
  const corte = quadrada ? Math.min(w, h) : 0;
  const sw = quadrada ? corte : w, sh = quadrada ? corte : h;
  const escala = Math.min(1, lado / Math.max(sw, sh));
  const canvas = Object.assign(document.createElement('canvas'), {
    width: Math.max(1, Math.round(sw * escala)), height: Math.max(1, Math.round(sh * escala)),
  });
  canvas.getContext('2d')!.drawImage(img, quadrada ? (w - corte) / 2 : 0, quadrada ? (h - corte) / 2 : 0, sw, sh, 0, 0, canvas.width, canvas.height);
  return await new Promise((ok, falha) => canvas.toBlob((b) => (b ? ok(b) : falha(new Error('Falha ao converter a imagem.'))), 'image/png'));
}
