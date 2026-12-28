/* Cores do AutoCAD (ACI 1 a 255) ⇄ hex. A faixa 10–249 é a roda de matizes: 24 matizes × 5 valores × 2 saturações. */

const FIXAS = ['#ff0000', '#ffff00', '#00ff00', '#00ffff', '#0000ff', '#ff00ff', '#ffffff', '#808080', '#c0c0c0'];
const VALORES = [255, 204, 153, 127, 76];
const CINZAS = [51, 91, 132, 173, 214, 255];

const hex = (r: number, g: number, b: number): string =>
  '#' + [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');

export function aciParaHex(aci: number): string | undefined {
  if (!Number.isInteger(aci) || aci < 1 || aci > 255) return undefined;
  if (aci <= 9) return FIXAS[aci - 1];
  if (aci >= 250) return hex(CINZAS[aci - 250], CINZAS[aci - 250], CINZAS[aci - 250]);
  const matiz = Math.floor((aci - 10) / 10) * 15;
  const max = VALORES[Math.floor((aci % 10) / 2)];
  const min = aci % 2 ? Math.floor(max / 2) : 0;
  const canal = (n: number): number => {
    const k = (n + matiz / 60) % 6;
    return max - (max - min) * Math.max(0, Math.min(k, 4 - k, 1));
  };
  return hex(canal(5), canal(3), canal(1));
}

/** Índice ACI mais próximo de uma cor `#rgb`/`#rrggbb`; `undefined` para outros formatos. */
export function hexParaAci(cor: unknown): number | undefined {
  if (typeof cor !== 'string') return undefined;
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(cor.trim());
  if (!m) return undefined;
  const s = m[1].length === 3 ? [...m[1]].map((c) => c + c).join('') : m[1];
  const rgb = (h: string) => [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
  const alvo = rgb(s);
  let melhor = 7;
  let menor = Infinity;
  for (let i = 1; i <= 255; i++) {
    const d = rgb(aciParaHex(i)!.slice(1)).reduce((soma, v, k) => soma + (v - alvo[k]) ** 2, 0);
    if (d < menor) { menor = d; melhor = i; }
  }
  return melhor;
}
