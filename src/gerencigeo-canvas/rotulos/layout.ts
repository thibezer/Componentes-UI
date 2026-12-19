import { IndiceColisao } from './colisao';
import { ancoraArea, ancoraCirculo, ancorasLinha, ancorasPonto, type Ancora } from './posicao';
import type { ConfigLayout, EntradaRotulo, RotuloPosicionado } from './tipos';

/*
 * Layout dos rótulos de um quadro: para cada entrada acha a melhor posição livre. Quem tem prioridade maior escolhe
 * primeiro; o que não cabe (curto demais, sem espaço, sobreposto) simplesmente não aparece, como no QGIS e no AutoCAD.
 * Determinístico: mesma entrada, mesmo resultado (nada de rótulo piscando no pan).
 */

const LIMITE_PADRAO = 3000;
/** Folga (px) em volta de cada rótulo: dois rótulos não se encostam. */
const FOLGA_PX = 2;
const MAX_CARACTERES = 80;

const finito = (n: number): boolean => Number.isFinite(n);

/** Texto de uma linha só, com teto de tamanho (um campo gigante não pode virar um rótulo gigante). */
export function textoParaRotulo(texto: unknown): string {
  const s = typeof texto === 'string' ? texto : texto === null || texto === undefined ? '' : String(texto);
  const limpo = s.replace(/\s+/g, ' ').trim();
  return limpo.length > MAX_CARACTERES ? `${limpo.slice(0, MAX_CARACTERES - 1)}…` : limpo;
}

function candidatas(e: EntradaRotulo, cfg: ConfigLayout, largura: number, altura: number): Ancora[] {
  const { origemX: ox, origemY: oy } = cfg;
  const p0 = e.partes[0];
  if (!p0 || p0.length < 2) return [];
  if (e.tipo === 'ponto') {
    return ancorasPonto(p0[0] - ox, p0[1] - oy, e.raioPx, largura, altura, e.estilo.posicao);
  }
  if (e.tipo === 'linha') return ancorasLinha(e.partes, ox, oy, largura, altura, e.estilo.alinharALinha);
  if (e.raioPx > 0 && p0.length === 2) {
    const a = ancoraCirculo(p0[0] - ox, p0[1] - oy, e.raioPx, largura, altura);
    return a ? [a] : [];
  }
  const a = ancoraArea(e.partes, ox, oy, largura, altura);
  return a ? [a] : [];
}

/**
 * A geometria toca o quadro (com folga de `margem` px)? Varre os vértices sem alocar. Geometria sem vértice finito conta
 * como fora. Ponto: o próprio ponto; linha e área: qualquer vértice dentro, ou a caixa dos vértices cruza o quadro.
 */
function tocaQuadro(e: EntradaRotulo, cfg: ConfigLayout, margem: number): boolean {
  const x0 = cfg.origemX - margem;
  const y0 = cfg.origemY - margem;
  const x1 = cfg.origemX + cfg.larguraPx + margem;
  const y1 = cfg.origemY + cfg.alturaPx + margem;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of e.partes) {
    for (let i = 0; i + 1 < p.length; i += 2) {
      const x = p[i];
      const y = p[i + 1];
      if (!finito(x) || !finito(y)) continue;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }
  if (minX > maxX) return false;
  return maxX >= x0 && minX <= x1 && maxY >= y0 && minY <= y1;
}

/** Posiciona os rótulos de um quadro. Nunca lança: entrada inválida é descartada. */
export function posicionarRotulos(entradas: ReadonlyArray<EntradaRotulo>, cfg: ConfigLayout): RotuloPosicionado[] {
  const saida: RotuloPosicionado[] = [];
  if (!finito(cfg.larguraPx) || !finito(cfg.alturaPx) || !finito(cfg.origemX) || !finito(cfg.origemY)) return saida;
  const indice = new IndiceColisao();
  // só entra no jogo o que toca o quadro: o que está fora não gasta índice nem o teto de rótulos tentados
  const margem = 200;
  const visiveis = entradas.filter((e) => tocaQuadro(e, cfg, margem));
  const limite = cfg.limite && cfg.limite > 0 ? cfg.limite : LIMITE_PADRAO;

  // os símbolos dos pontos também ocupam espaço: nenhum rótulo cobre o ponto de outra feição
  for (const e of visiveis) {
    if (e.tipo !== 'ponto') continue;
    const p = e.partes[0];
    if (!p || p.length < 2) continue;
    const r = (finito(e.raioPx) && e.raioPx > 0 ? e.raioPx : 3) * 2;
    indice.reservar({ x: p[0] - cfg.origemX, y: p[1] - cfg.origemY, w: r, h: r, ang: 0 });
  }

  const ordem = visiveis
    .map((e, i) => ({ e, i }))
    .filter(({ e }) => e.texto && cfg.zoom >= e.estilo.zoomMin)
    .sort((a, b) => b.e.estilo.prioridade - a.e.estilo.prioridade || a.i - b.i);

  let tentados = 0;
  for (const { e } of ordem) {
    if (tentados++ >= limite) break;
    const largura = cfg.medir(e.texto, e.estilo);
    const altura = e.estilo.tamanhoPx * 1.2;
    if (!finito(largura) || largura <= 0 || !finito(altura) || altura <= 0) continue;
    for (const a of candidatas(e, cfg, largura, altura)) {
      if (!finito(a.x) || !finito(a.y)) continue;
      const retangulo = { x: a.x, y: a.y, w: largura + FOLGA_PX * 2, h: altura + FOLGA_PX * 2, ang: a.angulo };
      // fora do quadro (com folga de uma largura): não vale gastar índice
      if (a.x < -largura || a.y < -largura || a.x > cfg.larguraPx + largura || a.y > cfg.alturaPx + largura) continue;
      if (!indice.tentar(retangulo)) continue;
      saida.push({ entrada: e, x: a.x, y: a.y, angulo: a.angulo, largura, altura });
      break;
    }
  }
  return saida;
}
