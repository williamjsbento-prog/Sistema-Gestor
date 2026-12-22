/**
 * Exporta parte de um <svg> da tela como arquivo SVG ou PNG.
 * Elementos marcados com data-exportar="nao" (alças, seleção) ficam de fora.
 */
export async function exportarSvg(svg: SVGSVGElement, caixa: { x: number; y: number; w: number; h: number }, nome: string, formato: 'svg' | 'png') {
  const clone = svg.cloneNode(true) as SVGSVGElement;
  clone.querySelectorAll('[data-exportar="nao"]').forEach((el) => el.remove());
  clone.querySelectorAll('[data-camada="conteudo"]').forEach((el) => el.removeAttribute('transform'));
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('viewBox', `${caixa.x} ${caixa.y} ${caixa.w} ${caixa.h}`);
  clone.setAttribute('width', String(caixa.w));
  clone.setAttribute('height', String(caixa.h));
  clone.removeAttribute('class');
  clone.style.cssText = 'background:#ffffff;font-family:Inter,system-ui,sans-serif';
  const texto = new XMLSerializer().serializeToString(clone);
  const arquivo = nome.replace(/[^\p{L}\p{N} _-]/gu, '').trim().slice(0, 80) || 'diagrama';

  if (formato === 'svg') return baixar(new Blob([texto], { type: 'image/svg+xml' }), `${arquivo}.svg`);

  const img = new Image();
  const url = URL.createObjectURL(new Blob([texto], { type: 'image/svg+xml' }));
  try {
    await new Promise<void>((ok, falha) => { img.onload = () => ok(); img.onerror = () => falha(new Error('Não foi possível gerar a imagem.')); img.src = url; });
    const escala = 2;
    const c = document.createElement('canvas');
    c.width = caixa.w * escala; c.height = caixa.h * escala;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(img, 0, 0, c.width, c.height);
    const png = await new Promise<Blob | null>((ok) => c.toBlob(ok, 'image/png'));
    if (png) baixar(png, `${arquivo}.png`);
  } finally { URL.revokeObjectURL(url); }
}

function baixar(blob: Blob, nome: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = nome;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/** Quebra um texto em linhas de até `max` caracteres (para <text> em SVG). */
export function quebrarTexto(t: string, max: number, linhasMax = 3): string[] {
  const palavras = t.split(/\s+/).filter(Boolean);
  const linhas: string[] = []; let atual = '';
  for (const p of palavras) {
    if ((atual + ' ' + p).trim().length > max && atual) { linhas.push(atual); atual = p; }
    else atual = (atual + ' ' + p).trim();
  }
  if (atual) linhas.push(atual);
  if (linhas.length > linhasMax) { linhas.length = linhasMax; linhas[linhasMax - 1] = linhas[linhasMax - 1].slice(0, max - 1) + '…'; }
  return linhas.map((l) => (l.length > max ? l.slice(0, max - 1) + '…' : l));
}
