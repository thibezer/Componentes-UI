/*
 * Calibração da prancha de desenho (sem DOM): DPI real da tela, escala cartográfica, origem das réguas/grade,
 * unidade ativa e tolerâncias de snap/guias.
 */
import { ehUnidadePrancha, type UnidadePrancha } from '../../gerencigeo-canvas/espaco/espaco_plano';

export type OrigemRegua = 'folha' | 'margens' | readonly [number, number];

export interface CalibracaoPrancha {
  unidade: UnidadePrancha;
  /** DPI real da tela para 100% em tamanho físico (padrão 96). */
  dpiTela: number;
  /** Escala cartográfica 1:N (ex.: `500` para `1:500`; padrão `1` = 1:1 em folha real). */
  escalaCartografica: number;
  /** Origem do zero das réguas e da grade: canto da folha, margens ou `[x, y]` em mm. */
  origemRegua: OrigemRegua;
  /** Tolerância de snap em px (mouse). */
  toleranciaSnapPx: number;
  /** Tolerância das guias inteligentes em px. */
  toleranciaGuiasPx: number;
}

export const CALIBRACAO_PRANCHA_PADRAO: Readonly<CalibracaoPrancha> = Object.freeze({
  unidade: 'mm',
  dpiTela: 96,
  escalaCartografica: 1,
  origemRegua: 'folha',
  toleranciaSnapPx: 8,
  toleranciaGuiasPx: 6
});

/** Resolve a origem numérica em mm a partir da configuração e das margens da folha. */
export function resolverOrigemMm(
  origem: OrigemRegua,
  margens: { esquerda: number; direita: number; superior: number; inferior: number } | null
): [number, number] {
  if (Array.isArray(origem) && Number.isFinite(origem[0]) && Number.isFinite(origem[1])) {
    return [origem[0], origem[1]];
  }
  if (origem === 'margens' && margens) {
    return [margens.esquerda, margens.superior];
  }
  return [0, 0];
}

export function lerOrigemRegua(v: string | null): OrigemRegua | null {
  if (!v) return null;
  const t = v.trim().toLowerCase();
  if (t === 'folha' || t === 'margens') return t;
  const partes = v.trim().split(/[\s,;]+/).map((s) => Number(s.replace(',', '.')));
  if (partes.length === 2 && Number.isFinite(partes[0]) && Number.isFinite(partes[1])) {
    return [partes[0], partes[1]];
  }
  return null;
}

export function sanearCalibracaoPrancha(
  parcial: Partial<CalibracaoPrancha> | null | undefined,
  base: CalibracaoPrancha = CALIBRACAO_PRANCHA_PADRAO
): CalibracaoPrancha {
  if (!parcial || typeof parcial !== 'object') return { ...base };
  const s: CalibracaoPrancha = { ...base };
  if ('unidade' in parcial && ehUnidadePrancha(parcial.unidade)) s.unidade = parcial.unidade;
  if ('dpiTela' in parcial && typeof parcial.dpiTela === 'number' && Number.isFinite(parcial.dpiTela)) {
    s.dpiTela = Math.max(36, Math.min(600, parcial.dpiTela));
  }
  if ('escalaCartografica' in parcial && typeof parcial.escalaCartografica === 'number' && Number.isFinite(parcial.escalaCartografica) && parcial.escalaCartografica >= 0.001) {
    s.escalaCartografica = Math.min(1_000_000, parcial.escalaCartografica);
  }
  if ('origemRegua' in parcial) {
    if (parcial.origemRegua === 'folha' || parcial.origemRegua === 'margens') {
      s.origemRegua = parcial.origemRegua;
    } else if (Array.isArray(parcial.origemRegua) && parcial.origemRegua.length === 2 && Number.isFinite(parcial.origemRegua[0]) && Number.isFinite(parcial.origemRegua[1])) {
      s.origemRegua = [parcial.origemRegua[0], parcial.origemRegua[1]];
    }
  }
  if ('toleranciaSnapPx' in parcial && typeof parcial.toleranciaSnapPx === 'number' && Number.isFinite(parcial.toleranciaSnapPx)) {
    s.toleranciaSnapPx = Math.max(1, Math.min(48, parcial.toleranciaSnapPx));
  }
  if ('toleranciaGuiasPx' in parcial && typeof parcial.toleranciaGuiasPx === 'number' && Number.isFinite(parcial.toleranciaGuiasPx)) {
    s.toleranciaGuiasPx = Math.max(1, Math.min(48, parcial.toleranciaGuiasPx));
  }
  return s;
}
