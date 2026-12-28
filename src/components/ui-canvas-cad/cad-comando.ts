/*
 * Executa um comando digitado no canvas: liga ferramentas, marca pontos por coordenada e alterna a trava.
 * Responsabilidade única: ligar o leitor (`feature_comando.ts`) às operações do canvas; a tela é `cad-linha-comando.ts`.
 */

import { interpretarComando } from '../../gerencigeo-canvas/feature_comando';
import { PASSO_ORTO, PASSO_POLAR, rotuloTrava, type PassoTrava } from '../../gerencigeo-canvas/feature_trava';
import type { ControleDesenho } from '../../gerencigeo-canvas/feature_desenho_controle';
import type { FerramentaComMedidas } from './cad-gesto-medidas';
import { ESPACO_GEOGRAFICO } from '../../gerencigeo-canvas/espaco';
import type { LatLonPar } from '../../gerencigeo-canvas/feature_types';

export interface ResultadoComando {
  ok: boolean;
  /** Texto curto para mostrar ao usuário (vazio quando a própria tela já mostra o efeito). */
  mensagem: string;
}

export interface PortasComando {
  definirFerramenta: (nome: string | null) => { ok: boolean };
  /** Controle do desenho com ferramenta ligada, ou `null`. */
  desenho: () => ControleDesenho | null;
  travaAtual: () => PassoTrava;
  definirTrava: (passo: PassoTrava) => void;
  definirMedidas: (ferramenta: FerramentaComMedidas, valores: readonly number[]) => boolean;
  /** Ferramenta ligada agora (para um número solto virar raio ou distância do chanfro). */
  ferramentaAtiva?: () => string | null;
}

const feito = (mensagem = ''): ResultadoComando => ({ ok: true, mensagem });
const recusa = (mensagem: string): ResultadoComando => ({ ok: false, mensagem });

export function executarComando(texto: unknown, p: PortasComando): ResultadoComando {
  const c = interpretarComando(texto);
  if (c.tipo === 'invalido') return recusa(`Comando desconhecido: ${c.texto}`);
  if (c.tipo === 'ferramenta') {
    if (c.valores && !p.definirMedidas(c.ferramenta as FerramentaComMedidas, c.valores)) return recusa('Medida inválida');
    return p.definirFerramenta(c.ferramenta).ok ? feito() : recusa('Não foi possível ligar a ferramenta');
  }
  const ativa = p.ferramentaAtiva?.();
  if (c.tipo === 'distancia' && (ativa === 'concordar' || ativa === 'chanfrar')) {
    return p.definirMedidas(ativa, [c.valor]) ? feito() : recusa('Medida inválida');
  }
  if (c.tipo === 'sair') {
    p.definirFerramenta(null);
    return feito();
  }
  if (c.tipo === 'trava') {
    const atual = p.travaAtual();
    const padrao = c.familia === 'orto' ? PASSO_ORTO : PASSO_POLAR;
    const ligada = atual !== null && (c.familia === 'orto' ? atual === PASSO_ORTO : atual !== PASSO_ORTO);
    const passo = c.passo !== undefined ? c.passo : ligada ? null : padrao;
    p.definirTrava(passo);
    return feito(rotuloTrava(passo) || 'Trava desligada');
  }

  const d = p.desenho();
  if (!d?.ativo || d.ferramenta === 'conta-gotas') return recusa('Ligue uma ferramenta de desenho antes');
  if (c.tipo === 'concluir') {
    d.concluir();
    return feito();
  }
  if (c.tipo === 'desfazer') return d.desfazerVertice() ? feito() : recusa('Nada para desfazer');
  if (c.tipo === 'distancia') {
    const campo = d.camposEntrada().find((x) => x.id === 'comprimento' || x.id === 'raio');
    if (!campo) return recusa('Aqui uma distância sozinha não serve: use x;y');
    d.cancelarEntrada();
    d.definirValores({ [campo.id]: c.valor });
    return d.confirmarValores() ? feito() : recusa('Ponto recusado');
  }

  let ponto: LatLonPar;
  if (c.tipo === 'absoluto') {
    if (Math.abs(c.x) > 180 || Math.abs(c.y) > 90) return recusa('Coordenada é longitude;latitude em graus (use @ para metros)');
    ponto = [c.y, c.x];
  } else {
    const ancora = d.estadoEntrada()?.ancora;
    if (!ancora) return recusa('Marque o primeiro ponto antes de usar medidas');
    const rad = c.tipo === 'polar' ? (c.angulo * Math.PI) / 180 : 0;
    const [dx, dy] = c.tipo === 'polar' ? [c.distancia * Math.cos(rad), c.distancia * Math.sin(rad)] : [c.dx, c.dy];
    ponto = ESPACO_GEOGRAFICO.deslocar(ancora, dx, dy);
  }
  d.cancelarEntrada();
  return d.clicarEm(ponto) ? feito() : recusa('Ponto recusado');
}
