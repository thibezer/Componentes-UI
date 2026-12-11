import type { Par } from '../feature_types';
import type { PoligonoBooleano } from '../booleanas/tipos';

/*
 * Contratos da rede de corredores (L2, puro). Tudo em metros, num plano local (x leste, y norte): quem chama projeta.
 * Uma rede é um conjunto de eixos (linhas) com faixas paralelas (corredores) de vários papéis; a rede une as faixas do
 * mesmo papel, resolve os cruzamentos e concorda os cantos, como o "intersection object" de um CAD viário.
 */

/** Forma do canto: arco tangente (concordância), chanfro (reta entre os mesmos pontos de tangência) ou vivo (sem mexer). */
export type TipoCanto = 'arco' | 'chanfro' | 'vivo';

export const TIPOS_CANTO: readonly TipoCanto[] = ['arco', 'chanfro', 'vivo'];

/** Uma faixa de um eixo: largura `largura` m, centrada a `deslocamento` m do eixo (positivo = esquerda; padrão 0). */
export interface FaixaRede {
  papel: string;
  largura: number;
  deslocamento?: number;
}

export interface EixoRede {
  id: string;
  /** Vértices do eixo, em metros. */
  pontos: ReadonlyArray<Par>;
  faixas: ReadonlyArray<FaixaRede>;
}

/**
 * Um papel da rede, na ordem de dentro para fora (ex.: pista, depois calçada com a largura TOTAL). Cada papel desconta a
 * cobertura dos anteriores, então a calçada sai sem a pista. `raio` (m, padrão 0) e `canto` (padrão `'arco'`) valem para
 * os cantos reentrantes (côncavos) da união: as esquinas.
 */
export interface PapelRede {
  papel: string;
  raio?: number;
  canto?: TipoCanto;
  /**
   * Papel anterior cujo raio este acompanha (ex.: a calçada acompanha a pista). Em cada esquina, o raio vira o raio
   * aplicado do papel indicado menos a distância entre as duas bordas (a largura da calçada ali): os dois arcos ficam
   * concêntricos e a faixa mantém a largura na curva, qualquer que seja o ângulo ou a largura das ruas. Com isso, `raio`
   * passa a ser um acréscimo (m, padrão 0) somado ao derivado; o resultado nunca é negativo. Um ajuste de esquina
   * (`AjusteCanto`) continua vencendo. Papel inexistente ou posterior é ignorado (vale só `raio`).
   */
  acompanha?: string;
}

/** Ajuste de uma esquina: vale para o canto cujo vértice (antes de concordar) está mais perto de `ponto`, dentro da tolerância. */
export interface AjusteCanto {
  ponto: Par;
  raio?: number;
  canto?: TipoCanto;
  /** Só neste papel; sem ele, o ajuste vale para o canto mais próximo de qualquer papel. */
  papel?: string;
}

export interface OpcoesRede {
  papeis: ReadonlyArray<PapelRede>;
  /** Distância (m) para colar uma ponta de eixo no eixo vizinho (alonga ou apara). Padrão 3, de 0 a 50. */
  colarPontas?: number;
  ajustes?: ReadonlyArray<AjusteCanto>;
  /** Distância máxima (m) entre o `ponto` de um ajuste e o vértice do canto. Padrão 4. */
  toleranciaAjuste?: number;
  /** Passo angular (graus) dos arcos. Padrão 5, de 1 a 45. */
  passoArcoGraus?: number;
  /** Teto de eixos (padrão 2000). */
  maxEixos?: number;
  /** Até onde (m) procurar o fim da esquina de cada braço (`RamoNo.recuos`). Padrão 60, de 1 a 500. */
  recuoMaximo?: number;
}

/** Um canto reentrante encontrado (e tratado) numa superfície. */
export interface CantoRede {
  papel: string;
  /** Vértice da união, antes de concordar: é a chave estável para ajustes. */
  ponto: Par;
  /** Raio aplicado de fato (pode ser menor que o pedido, se os lados forem curtos). */
  raio: number;
  /** Raio pedido (padrão do papel ou do ajuste). */
  raioPedido: number;
  canto: TipoCanto;
  /** Índice do ajuste aplicado, se houver. */
  ajuste?: number;
}

/** Um braço de um nó: o eixo sai do nó na `direcao` (unitária); `angulo` em graus, anti-horário do leste. */
export interface RamoNo {
  eixoId: string;
  direcao: Par;
  angulo: number;
  /** Distância (m) do início do eixo até o nó. */
  distancia: number;
  /** `'adiante'` = sentido do eixo (do 1º ao último vértice); `'atras'` = contra. */
  sentido: 'adiante' | 'atras';
  /** Onde o braço volta a ter só a sua seção, por papel (fim da esquina). Papéis que o eixo não tem ficam de fora. */
  recuos: RecuoRamo[];
}

/**
 * Fim da esquina num braço, para um papel: a partir de `distancia` m do nó (ao longo do eixo), a seção transversal da
 * superfície desse papel é só a faixa do próprio eixo. É onde cabem faixa de pedestres, linha de retenção etc.
 */
export interface RecuoRamo {
  papel: string;
  /** m do nó, ao longo do eixo. */
  distancia: number;
  /** m do início do eixo (já colado) até o ponto: serve para recortar trechos com `trechoDaLinha`. */
  posicao: number;
  /** Ponto do eixo nessa distância. */
  ponto: Par;
  /** Direção do eixo ali, saindo do nó (unitária). */
  direcao: Par;
  /**
   * Bordas da faixa do eixo, em m ao longo da normal ESQUERDA de `direcao` (`[min, max]`): a seção vai de
   * `ponto + n·min` a `ponto + n·max`.
   */
  limites: [number, number];
}

/** Cruzamento ou entroncamento: onde dois ou mais eixos se encontram. */
export interface NoRede {
  ponto: Par;
  eixos: string[];
  /** Braços ordenados por ângulo. */
  ramos: RamoNo[];
}

export interface SuperficieRede {
  papel: string;
  poligonos: PoligonoBooleano[];
  /** m², descontando furos. */
  area: number;
}

export type MotivoFalhaRede = 'entrada-invalida' | 'sem-papeis' | 'limite-eixos' | 'erro-inesperado';

export interface ResultadoRedeOk {
  ok: true;
  superficies: SuperficieRede[];
  cantos: CantoRede[];
  nos: NoRede[];
  /** Os eixos depois de colar as pontas (os ignorados não aparecem). */
  eixos: Array<{ id: string; pontos: Par[] }>;
  avisos: string[];
}

export interface ResultadoRedeFalha {
  ok: false;
  motivo: MotivoFalhaRede;
  detalhe?: string;
}

export type ResultadoRede = ResultadoRedeOk | ResultadoRedeFalha;
