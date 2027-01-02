/*
 * Executa um comando digitado no canvas: liga ferramentas, marca pontos por coordenada (lon;lat, ll lat;lon, utm E;N, DMS) e alterna a trava.
 * Responsabilidade única: ligar o leitor (`feature_comando.ts`) às operações do canvas; a tela é `cad-linha-comando.ts`.
 */

import { interpretarComando } from '../../gerencigeo-canvas/feature_comando';
import { PASSO_ORTO, PASSO_POLAR, rotuloTrava, type PassoTrava } from '../../gerencigeo-canvas/feature_trava';
import type { ControleDesenho } from '../../gerencigeo-canvas/feature_desenho_controle';
import type { FerramentaComMedidas } from './cad-gesto-medidas';
import { ESPACO_GEOGRAFICO } from '../../gerencigeo-canvas/espaco';
import { ELIPSOIDE_GRS80, ELIPSOIDE_SAD69, converterDatum, type DatumGeodesico } from '../../gerencigeo-canvas/espaco/datum';
import { fusoUtmNatural, utmParaLatLon } from '../../gerencigeo-canvas/espaco/utm';
import { parseCoordenada } from '../../gerencigeo-canvas/espaco/coordenadas';
import { anguloParaMatematico, type ConvencaoAngulo } from '../../gerencigeo-canvas/espaco/calibracao';
import { fatorAltitude } from '../../gerencigeo-canvas/feature_metricas';
import type { LatLonPar } from '../../gerencigeo-canvas/feature_types';

export interface ResultadoComando {
  ok: boolean;
  /** Texto curto para mostrar ao usuário (vazio quando a própria tela já mostra o efeito). */
  mensagem: string;
}

export interface OpcoesExecucaoComando {
  convencaoAngulo?: ConvencaoAngulo;
  fusoUtm?: number | 'auto';
  datum?: DatumGeodesico;
  hemisferioPadrao?: 'N' | 'S';
  centroMapa?: LatLonPar | null;
  altitudeM?: number;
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
  /** Opções espaciais calibradas no canvas (convenção angular, fuso UTM, datum, centro do mapa). */
  opcoes?: () => OpcoesExecucaoComando;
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

  const op = p.opcoes?.() ?? {};
  const datum = op.datum ?? 'SIRGAS2000';
  const alt = Number.isFinite(op.altitudeM) ? op.altitudeM! : 0;
  const paraSirgas = (lat: number, lon: number): LatLonPar =>
    datum === 'SIRGAS2000' || datum === 'WGS84' ? [lat, lon] : converterDatum(lat, lon, datum, 'SIRGAS2000', alt);

  let ponto: LatLonPar;
  if (c.tipo === 'absoluto') {
    if (Math.abs(c.x) > 180 || Math.abs(c.y) > 90) return recusa('Coordenada é longitude;latitude em graus (use @ para metros ou "utm E;N")');
    ponto = paraSirgas(c.y, c.x);
  } else if (c.tipo === 'latlon') {
    ponto = paraSirgas(c.lat, c.lon);
  } else if (c.tipo === 'dms') {
    const parsed = parseCoordenada(c.textoA, c.textoB, { aceitarOrigem: true })
      ?? parseCoordenada(c.textoB, c.textoA, { aceitarOrigem: true });
    if (!parsed) return recusa('Coordenada DMS inválida');
    ponto = paraSirgas(parsed.lat, parsed.lon);
  } else if (c.tipo === 'utm') {
    const centro = op.centroMapa ?? d.estadoEntrada()?.ancora ?? null;
    const fuso = c.fuso ?? (op.fusoUtm && op.fusoUtm !== 'auto' ? op.fusoUtm : centro ? fusoUtmNatural(centro[1]) : NaN);
    if (!Number.isInteger(fuso) || fuso < 1 || fuso > 60) return recusa('Informe o fuso UTM (ex.: utm 500000;7400000 22S)');
    const hem = c.hemisferio ?? op.hemisferioPadrao ?? (centro && centro[0] >= 0 ? 'N' : 'S');
    const elipsoide = datum === 'SAD69' || datum === 'SAD69-classico' ? ELIPSOIDE_SAD69 : ELIPSOIDE_GRS80;
    const ll = utmParaLatLon(c.este, c.norte, fuso, hem, elipsoide);
    if (!ll) return recusa('Coordenada UTM inválida');
    ponto = paraSirgas(ll[0], ll[1]);
  } else {
    const ancora = d.estadoEntrada()?.ancora;
    if (!ancora) return recusa('Marque o primeiro ponto antes de usar medidas');
    const angMat = c.tipo === 'polar' ? anguloParaMatematico(c.angulo, op.convencaoAngulo ?? 'matematico') : 0;
    const rad = (angMat * Math.PI) / 180;
    const [dx, dy] = c.tipo === 'polar' ? [c.distancia * Math.cos(rad), c.distancia * Math.sin(rad)] : [c.dx, c.dy];
    const k = fatorAltitude(alt);
    ponto = ESPACO_GEOGRAFICO.deslocar(ancora, dx / k, dy / k);
  }
  d.cancelarEntrada();
  return d.clicarEm(ponto) ? feito() : recusa('Ponto recusado');
}
