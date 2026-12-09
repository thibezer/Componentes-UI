/**
 * Desenho da prévia em SVG (L4): monta os nós com `createElementNS` (nunca `innerHTML`), então nada vindo da definição vira
 * marcação. O y do mapa (norte) sobe, o do SVG desce: invertemos aqui.
 */
import type { FormaPrevia, ResultadoPrevia } from './tipos';

const NS = 'http://www.w3.org/2000/svg';
const MAX_FORMAS = 3000;

function no<K extends keyof SVGElementTagNameMap>(nome: K, attrs: Record<string, string | number> = {}): SVGElementTagNameMap[K] {
  const e = document.createElementNS(NS, nome);
  for (const k of Object.keys(attrs)) e.setAttribute(k, String(attrs[k]));
  return e;
}

const n = (v: number): string => String(Math.round(v * 1000) / 1000);

/** Atualiza o `svg` com a prévia (substitui o conteúdo). `destaque` realça as figuras daquele elemento. */
export function desenharPrevia(svg: SVGSVGElement, r: ResultadoPrevia, destaque?: string | null): void {
  svg.replaceChildren();
  const [x0, y0, x1, y1] = r.caixa;
  const margem = Math.max(x1 - x0, y1 - y0) * 0.08;
  svg.setAttribute('viewBox', `${n(x0 - margem)} ${n(-(y1 + margem))} ${n(x1 - x0 + 2 * margem)} ${n(y1 - y0 + 2 * margem)}`);
  svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
  const espessura = Math.max(x1 - x0, y1 - y0) / 250;
  svg.style.setProperty('--ui-bloco-traco', String(n(espessura)));
  const g = no('g');
  svg.appendChild(g);
  const cores = new Map<string, number>();
  let k = 0;
  for (const f of r.formas.slice(0, MAX_FORMAS)) {
    if (!cores.has(f.elemento)) cores.set(f.elemento, cores.size % 8);
    g.appendChild(forma(f, cores.get(f.elemento) as number, f.elemento === destaque, espessura));
    k++;
  }
  if (r.formas.length > k) g.setAttribute('data-truncado', String(r.formas.length - k));
}

function forma(f: FormaPrevia, cor: number, destacada: boolean, espessura: number): SVGElement {
  const classe = `forma e${cor}${destacada ? ' destaque' : ''}`;
  const y = (v: number): number => -v;
  const pts = f.pontos.map((p) => `${n(p[0])},${n(y(p[1]))}`).join(' ');
  let e: SVGElement;
  switch (f.tipo) {
    case 'poligono': e = no('polygon', { points: pts }); break;
    case 'linha': e = no('polyline', { points: pts, fill: 'none' }); break;
    case 'circulo': e = no('circle', { cx: n(f.pontos[0]?.[0] ?? 0), cy: n(y(f.pontos[0]?.[1] ?? 0)), r: n(f.raio ?? 0) }); break;
    case 'texto': {
      e = no('text', { x: n(f.pontos[0]?.[0] ?? 0), y: n(y(f.pontos[0]?.[1] ?? 0)) });
      e.textContent = f.texto ?? '';
      e.style.fontSize = `${n(espessura * 9)}px`;
      break;
    }
    default: e = no('circle', { cx: n(f.pontos[0]?.[0] ?? 0), cy: n(y(f.pontos[0]?.[1] ?? 0)), r: n(espessura * 3) });
  }
  e.setAttribute('class', classe);
  e.setAttribute('data-elemento', f.elemento);
  if (f.cor) e.style.setProperty('--cor-forma', f.cor);
  return e;
}
