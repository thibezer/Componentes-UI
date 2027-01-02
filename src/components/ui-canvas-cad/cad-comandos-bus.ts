import { UIBus } from '../../core/ui-bus';

/*
 * Comandos pelo `ui-bus` (Regra #5): `UIBus.emit('cad:comando', { alvo: 'meu-canvas', comando: 'editarBloco',
 * args: ['g1', { parametros: { largura: 10 } }] })`. Só os métodos da lista abaixo podem ser chamados; o resto é recusado
 * (`cad-comando-recusado` com `motivo: 'comando-desconhecido'`). Sem `alvo`, todos os canvas da página obedecem.
 */

export const CANAL_COMANDOS_CAD = 'cad:comando';

export const COMANDOS_CAD = [
  // blocos paramétricos
  'registrarBloco', 'inserirBloco', 'editarBloco', 'regerarBloco', 'explodirBloco', 'moverBloco', 'girarBloco',
  'escalarBloco', 'duplicarBloco', 'desfazerBloco',
  // gestos de mouse sobre blocos
  'inserirBlocoPorMouse', 'moverBlocoPorMouse', 'girarBlocoPorMouse', 'escalarBlocoPorMouse', 'cancelarGestoBloco',
  'moverControleBloco',
  // mover feições comuns
  'moverFeicoes', 'moverFeicoesPorMouse', 'cancelarMoverFeicoes',
  // transformar e ajustar traços
  'girarFeicoes', 'escalarFeicoes', 'espelharFeicoes', 'apararFeicao', 'estenderFeicao', 'definirFerramenta',
  'concordarFeicoes', 'chanfrarFeicoes', 'definirRaioConcordancia', 'definirDistanciasChanfro', 'matrizFeicoes', 'hachurarFeicoes',
  // precisão
  'digitarComando', 'definirTravaAngular',
  // cotas
  'definirCotas', 'adicionarCota', 'removerCota', 'selecionarCota', 'definirEstiloCota', 'desfazerCotas',
  // calibração e snap
  'definirCalibracaoEspacial', 'resetarCalibracaoEspacial',
  'definirSnap', 'definirTiposSnap', 'setLayerScaleMode', 'setGraphicScale',
  // seleção
  'selecionarFeicoes', 'limparSelecaoFeicoes'
] as const;

export type ComandoPublicoCad = (typeof COMANDOS_CAD)[number];

export interface ComandoCad {
  /** `id` do elemento alvo; sem ele, todos os canvas respondem. */
  alvo?: string;
  comando: string;
  args?: unknown[];
}

export function ehComandoCad(v: unknown): v is ComandoPublicoCad {
  return typeof v === 'string' && (COMANDOS_CAD as readonly string[]).includes(v);
}

/** Assina o canal; devolve a função que cancela (chamada ao desconectar). */
export function assinarComandosCad(host: HTMLElement, executar: (comando: string, args: unknown[]) => void): () => void {
  return UIBus.on<ComandoCad>(CANAL_COMANDOS_CAD, (dados) => {
    if (!dados || typeof dados !== 'object') return;
    if (dados.alvo !== undefined && dados.alvo !== host.id) return;
    executar(String(dados.comando), Array.isArray(dados.args) ? dados.args : []);
  });
}
