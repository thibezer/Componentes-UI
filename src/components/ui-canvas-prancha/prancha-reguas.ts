import type { Par } from '../../gerencigeo-canvas/feature_types';
import { deMm, type UnidadePrancha } from '../../gerencigeo-canvas/espaco/espaco_plano';
import type { ContextoPrancha2D } from '../../gerencigeo-canvas/prancha/pintura_canvas';
import type { CoresInterfacePrancha } from './prancha-cores';
import type { VistaPrancha } from './prancha-vista';

/*
 * Réguas (px CSS): marcas na unidade de exibição (`unidade`; o dado é sempre mm), com o passo escolhido entre 1, 2 e 5 ×
 * 10ⁿ para os números ficarem a ≥ 50 px; suporta origem personalizada (`origemMm`) e escala cartográfica (`escalaCartografica`).
 * Sem acúmulo de ponto flutuante (`inicio + k * sub`), alinhamento de meio-pixel sob HiDPI e rótulos verticais rotacionados.
 */

type Ctx = ContextoPrancha2D & {
  clearRect?(x: number, y: number, w: number, h: number): void;
  fillText?(t: string, x: number, y: number): void;
  rotate?(ang: number): void;
  translate?(x: number, y: number): void;
  font?: string;
};

/** Passo (na unidade de exibição) entre números da régua para caberem a pelo menos `minimoPx`. */
export function passoDaRegua(pxPorUnidade: number, minimoPx = 50): number {
  if (!(pxPorUnidade > 0) || !Number.isFinite(pxPorUnidade)) return 1;
  const bruto = minimoPx / pxPorUnidade;
  const potencia = 10 ** Math.floor(Math.log10(bruto));
  for (const m of [1, 2, 5, 10]) if (m * potencia >= bruto) return m * potencia;
  return 10 * potencia;
}

export interface CenaRegua {
  orientacao: 'horizontal' | 'vertical';
  vista: VistaPrancha;
  unidade: UnidadePrancha;
  /** Tamanho da régua (px CSS): comprimento e espessura. */
  comprimento: number;
  espessura: number;
  cores: CoresInterfacePrancha;
  ponteiro: Par | null;
  /** Deslocamento da régua em relação à área de desenho (a régua horizontal começa depois do canto). */
  deslocamento: number;
  /** Origem do zero da régua na folha (mm). Padrão `[0, 0]`. */
  origemMm?: readonly [number, number];
  /** Escala cartográfica 1:N (ex.: `500` para `1:500`). Padrão `1`. */
  escalaCartografica?: number;
}

function formatarRotulo(valor: number, passo: number): string {
  const casas = passo >= 1 ? 0 : Math.min(4, Math.ceil(-Math.log10(passo)));
  const limpo = Math.abs(valor) < 1e-9 ? 0 : valor;
  const fator = 10 ** casas;
  return String(Math.round(limpo * fator) / fator);
}

export function pintarRegua(ctx: Ctx, cena: CenaRegua): void {
  const { vista, cores, comprimento, espessura } = cena;
  const h = cena.orientacao === 'horizontal';
  const dpr = vista.dpr > 0 ? vista.dpr : 1;
  const meioPx = 0.5 / dpr;
  const origemMm = cena.origemMm ?? [0, 0];
  const escala = cena.escalaCartografica && cena.escalaCartografica > 0 ? cena.escalaCartografica : 1;

  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.globalAlpha = 1;
  ctx.fillStyle = cores.regua;
  ctx.fillRect(0, 0, h ? comprimento : espessura, h ? espessura : comprimento);

  const mmPorUnidade = 1 / deMm(1, cena.unidade);
  const pxPorUnidade = (vista.zoom * mmPorUnidade) / escala;
  const passo = passoDaRegua(pxPorUnidade);
  const sub = passo / (passo * pxPorUnidade >= 100 ? 10 : 5);
  const deslocamentoFolhaPx = (h ? origemMm[0] : origemMm[1]) * vista.zoom;
  const origem = (h ? vista.pan[0] : vista.pan[1]) + cena.deslocamento + deslocamentoFolhaPx;
  const kInicio = Math.floor(-origem / pxPorUnidade / sub);
  const kFim = Math.ceil((comprimento - origem) / pxPorUnidade / sub);
  const totalPassos = Math.min(kFim - kInicio, 5000);

  ctx.beginPath();
  const rotulos: Array<[string, number]> = [];
  for (let k = 0; k <= totalPassos; k++) {
    const idx = kInicio + k;
    const u = idx * sub;
    const posBruto = origem + u * pxPorUnidade;
    const pos = Math.round(posBruto * dpr) / dpr + meioPx;
    const maior = Math.abs(u / passo - Math.round(u / passo)) < 1e-6;
    const tam = maior ? espessura : espessura * 0.3;
    if (h) { ctx.moveTo(pos, espessura); ctx.lineTo(pos, espessura - tam); }
    else { ctx.moveTo(espessura, pos); ctx.lineTo(espessura - tam, pos); }
    if (maior) rotulos.push([formatarRotulo(u, passo), pos]);
  }
  ctx.strokeStyle = cores.textoRegua;
  ctx.lineWidth = 1 / dpr;
  ctx.setLineDash([]);
  ctx.stroke();

  if (typeof ctx.fillText === 'function') {
    ctx.font = '9px sans-serif';
    ctx.fillStyle = cores.textoRegua;
    for (const [t, pos] of rotulos) {
      if (h) {
        ctx.fillText(t, pos + 2, 9);
      } else if (typeof ctx.translate === 'function' && typeof ctx.rotate === 'function') {
        ctx.save();
        ctx.translate(9, pos - 2);
        ctx.rotate(-Math.PI / 2);
        ctx.fillText(t, 0, 0);
        ctx.restore();
      } else {
        ctx.fillText(t, 1, pos + 10);
      }
    }
  }
  if (cena.ponteiro) {
    const p = vista.paraTela(cena.ponteiro);
    const pos = Math.round(((h ? p[0] : p[1]) + cena.deslocamento) * dpr) / dpr + meioPx;
    ctx.beginPath();
    if (h) { ctx.moveTo(pos, 0); ctx.lineTo(pos, espessura); }
    else { ctx.moveTo(0, pos); ctx.lineTo(espessura, pos); }
    ctx.strokeStyle = cores.selecao;
    ctx.stroke();
  }
  ctx.restore();
}
