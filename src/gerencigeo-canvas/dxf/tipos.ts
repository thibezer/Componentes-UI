/* Contratos do DXF (importação e exportação). DWG não é suportado. */

import type { Feicao, LatLonPar } from '../feature_types';

/**
 * Como o X/Y do desenho vira latitude/longitude:
 * - `utm`: X = Este, Y = Norte em metros (SIRGAS 2000, ou SAD69 com `datum`);
 * - `geografico`: X = longitude, Y = latitude em graus;
 * - `local`: desenho sem georreferência, com o (0, 0) em `origem` e as unidades lidas de `$INSUNITS`.
 */
export type SistemaDxf =
  | { tipo: 'utm'; fuso: number; hemisferio: 'N' | 'S'; datum?: 'SIRGAS2000' | 'SAD69' | 'SAD69-classico' }
  | { tipo: 'geografico' }
  | { tipo: 'local'; origem: LatLonPar };

export interface OpcoesImportarDxf {
  sistema: SistemaDxf;
  /** Metros por unidade do desenho. Padrão: 1 em UTM; `$INSUNITS` (ou 1) em `local`. Ignorado em `geografico`. */
  escala?: number;
  /** Teto de feições geradas (padrão 100 000). */
  limiteFeicoes?: number;
  /** Prefixo dos ids gerados (padrão `dxf-`). */
  prefixoId?: string;
}

export interface CamadaDxf {
  nome: string;
  /** Cor da camada no desenho, se houver. */
  cor?: string;
  /** `false` quando a camada está desligada ou congelada no desenho. */
  visivel: boolean;
  feicoes: Feicao[];
}

export type ErroDxf =
  | 'arquivo-vazio' | 'formato-invalido' | 'dxf-binario' | 'dwg-nao-suportado' | 'sistema-obrigatorio'
  /** Havia desenho, mas nada caiu no sistema informado (sistema ou fuso errado, desenho sem georreferência). */
  | 'coordenadas-fora-do-sistema';

export interface ResultadoImportacaoDxf {
  camadas: CamadaDxf[];
  total: number;
  /** Entidades não convertidas (tipo sem suporte ou dados inválidos), contadas por tipo. */
  ignoradas: Record<string, number>;
  /** `true` quando o limite de feições cortou o desenho. */
  truncado: boolean;
  erro?: ErroDxf;
  /** Assinatura do DWG recusado (`AC1032`...). */
  versaoDwg?: string;
}

export interface OpcoesExportarDxf {
  /** Padrão: UTM no fuso e hemisfério da primeira coordenada válida. */
  sistema?: SistemaDxf;
  /** Altura dos textos em unidades do desenho (padrão 1 m; em `geografico`, 0,00001°). */
  alturaTexto?: number;
}

export interface ResultadoExportacaoDxf {
  /** Arquivo DXF R12 (AC1009) em ASCII. */
  texto: string;
  /** Sistema usado; `null` quando não havia nada a exportar e nenhum sistema foi informado. */
  sistema: SistemaDxf | null;
  exportadas: number;
  /** Ids (ou `#posição`) das feições não exportadas. */
  recusadas: string[];
}
