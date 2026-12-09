/* Blocos paramétricos (L2, puro): definição, avaliação, reconciliação e grupos. Veja docs/blocos-compostos.md. */
export * from './tipos';
export { LIMITES_DEFINICAO, validarDefinicao, validarGeometriaLocal, sanearParametros, type ParametrosSaneados } from './esquema';
export { avaliarExpr, substituirVariaveis, interpolarTexto, marcadoresDoTexto, NOMES_RESERVADOS } from './formula';
export { variaveisDaGuia, VARIAVEIS_DA_GUIA } from './medidas';
export { faixaDeLinha } from './corredor';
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
export {
  agruparPorBlocos,
  type LeitorFeicao, type BlocoAgrupado, type ItemCamada, type ResumoCamadaBlocos, type ArvoreBlocos
} from './arvore';
export {
  definirBlocoDeSelecao,
  type DestinoOriginais, type OpcoesDefinirDeSelecao, type ResultadoDefinirDeSelecao
} from './definir-de-selecao';
export {
  redefinirBloco,
  type ContextoMigracao, type InstanciaParaRedefinir, type OpcoesRedefinir, type ResultadoInstanciaRedefinida, type ResultadoRedefinir
} from './redefinir';
export { conjuntoDeParametros, aplicarConjuntos, type ConjuntoParametros, type ResultadoConjunto } from './conjuntos';
export {
  origemDaGuia, deslocamentoDoGesto, anguloDoGesto, fatorDoGesto, efeitoDoGesto,
  type TipoGestoBloco, type OpcoesGesto, type EfeitoGesto
} from './gesto';
export { FATOR_UNIDADE, UNIDADES_BLOCO, ehUnidadeBloco, metrosPorUnidade } from './unidade';
export { expandirParametrosCompostos } from './compostos';
export { controlesDoBloco, valoresDoControle, type ControleNoMapa, type ContextoControles } from './controles';
