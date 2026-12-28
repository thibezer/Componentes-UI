/* Cotas (dimensions) no padrão CAD: dados persistíveis e estilo (o DIMSTYLE). L2, puro. */

import type { LatLonPar } from '../feature_types';

export const TIPOS_COTA = ['alinhada', 'horizontal', 'vertical', 'angular'] as const;
export type TipoCota = (typeof TIPOS_COTA)[number];

export type TipoSetaCota = 'seta' | 'traco' | 'ponto' | 'nenhuma';

/** Medidas de desenho na unidade `unidade`: `'px'` (tamanho fixo na tela) ou `'m'` (acompanha o zoom). */
export interface EstiloCota {
  unidade: 'px' | 'm';
  /** Distância fixa do objeto à linha de cota (raio, na angular). `null` = onde o 3º clique indicar. (DIMDLI) */
  distancia: number | null;
  /** Vão entre o ponto medido e o início da linha de chamada. (DIMEXO) */
  folgaChamada: number;
  /** Quanto a linha de chamada passa da linha de cota. (DIMEXE) */
  sobraChamada: number;
  /** (DIMASZ) */
  tamanhoSeta: number;
  tipoSeta: TipoSetaCota;
  /** (DIMTXT) */
  alturaTexto: number;
  /** Distância do texto à linha de cota. (DIMGAP) */
  afastamentoTexto: number;
  posicaoTexto: 'acima' | 'centro';
  /** (DIMDEC) */
  casas: number;
  casasAngulo: number;
  /** Multiplica a distância medida antes de escrever. (DIMLFAC) */
  fatorEscala: number;
  separadorDecimal: ',' | '.';
  prefixo: string;
  sufixo: string;
  cor: string;
  /** Vazio = a mesma de `cor`. */
  corTexto: string;
  /** Espessura das linhas, sempre em px. */
  espessura: number;
}

/** Vértice de feição que um ponto da cota acompanha (ver `associacao.ts`). */
export interface VinculoCota {
  camadaId: string;
  id: string;
  indice: number;
  /** Quantidade de vértices da feição quando o vínculo foi feito. */
  total: number;
}

export interface Cota {
  id: string;
  tipo: TipoCota;
  /** Lineares: `[p1, p2]`. Angular: `[vértice, p1, p2]`. */
  pontos: LatLonPar[];
  /** Por onde passa a linha (ou o arco) de cota. */
  posicao: LatLonPar;
  /** Texto próprio; `<>` é trocado pela medida. */
  texto?: string;
  /** Um por ponto (`null` = solto). Ausente ao criar = ligado sozinho aos vértices coincidentes; `[]` = sem vínculo. */
  vinculos?: (VinculoCota | null)[];
  /** Ajustes só desta cota sobre o estilo geral. */
  estilo?: Partial<EstiloCota>;
}
