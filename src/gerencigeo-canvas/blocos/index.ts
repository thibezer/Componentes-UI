/* Blocos paramétricos (L2, puro): definição, avaliação, reconciliação e grupos. Veja docs/blocos-compostos.md. */
export * from './tipos';
export { LIMITES_DEFINICAO, validarDefinicao, validarGeometriaLocal, sanearParametros, type ParametrosSaneados } from './esquema';
export { avaliarExpr, substituirVariaveis, NOMES_RESERVADOS } from './formula';
export { canonico, hashDe, assinaturaGeometria } from './hash';
export {
  PAPEL_MESTRE, lerMarcasDeBloco, escreverMarcas, semMarcasDeBloco, ehMestre, sanearValores, sanearXf, type MarcasParaEscrever
} from './marcas';
export { mapearGeometria, matrizDaInstancia, rotacaoDaInstancia, mapaParaLocal, localParaMapa, fatorDaMatriz } from './transformacao';
export { avaliarBloco, MAX_MEMBROS_PADRAO, PRAZO_MS_PADRAO } from './avaliar';
export { reconciliar, idDoMembro, type EntradaReconciliacao } from './reconciliar';
export {
  inserirBloco, regerarBloco, precisaRegerar, assinaturaDoBloco, mestreComParametros, mestreComTransformacao,
  type EntradaInserir, type ResultadoInserir, type ResultadoRegerar, type OpcoesRegerar
} from './instancia';
export {
  indexarGrupos, feicoesDoGrupo, expandirSelecao, expandirExclusao, bloqueioDoGrupo, explodirGrupo,
  type GrupoBloco, type ResultadoExclusao
} from './grupo';
export { RegistroBlocos, type ResultadoRegistro } from './registro';
export { itensDoInspetor, parametrosDoInspetor, PREFIXO_PARAMETRO_BLOCO, type ItemInspetorBloco } from './inspetor';
