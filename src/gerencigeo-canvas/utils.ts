/**
 * Utilitários auxiliares para o ecossistema de Canvas e Mapas CAD.
 * Fachada de compatibilidade que re-exporta dos micro-módulos dedicados.
 */
import { fusoUtmNatural, latLonParaUtmExato, utmParaLatLon, type CoordenadaUTM } from './espaco/utm';
import { formatUTM, parseCoordenada, type CoordenadaGeo } from './espaco/coordenadas';
import { extrairCentroDeWkt } from './wkt';
import { renderPopupAcoesHtml, bindPopupAcoesEvents } from './popup-acoes-dom';
import { escaparHtml } from '../core/texto-seguro';

export { fusoUtmNatural, latLonParaUtmExato, utmParaLatLon, type CoordenadaUTM };
export { formatUTM, parseCoordenada, type CoordenadaGeo };
export { extrairCentroDeWkt };
export { renderPopupAcoesHtml, bindPopupAcoesEvents };

export const escapeHtml = (unsafe: string | null | undefined): string => {
  if (unsafe === null || unsafe === undefined) return '';
  return escaparHtml(unsafe).replace(/&#39;/g, '&#039;');
};

/**
 * Converte latitude e longitude (graus decimais WGS-84 / SIRGAS 2000) para coordenadas planas UTM (arredondadas ao mm).
 * Elipsoide GRS80 (a = 6378137.0, f = 1 / 298.257222101).
 * @param lat Latitude em graus decimais (-84 a 84)
 * @param lon Longitude em graus decimais (-180 a 180)
 * @param fusoForcado Fuso UTM opcional (1 a 60). Se omitido, calcula o fuso natural.
 */
export function latLonParaUtm(lat: number, lon: number, fusoForcado?: number): CoordenadaUTM | null {
  const exato = latLonParaUtmExato(lat, lon, fusoForcado);
  if (!exato) return null;
  return {
    este: Math.round(exato.este * 1000) / 1000,
    norte: Math.round(exato.norte * 1000) / 1000,
    fuso: exato.fuso,
    hemisferio: exato.hemisferio
  };
}

/**
 * Agrupa coleção de pontos geométricos por uma chave de grupo genérica.
 * Prioridade de resolução da chave:
 * 1. ponto[chaveGrupo] (se chaveGrupo for fornecida explicitamente)
 * 2. ponto.grupoId
 * 3. ponto.grupoKey
 * 4. ponto.matricula_id (como `mat_${matricula_id}`)
 * 5. ponto.planilha_origem
 * 6. 'padrao'
 */
export const agruparPontosPorChave = (
  pontos: any[],
  chaveGrupo?: string
): Record<string, any[]> => {
  const grupos: Record<string, any[]> = {};

  pontos.forEach((p) => {
    let key: any;

    if (chaveGrupo && p[chaveGrupo] !== undefined && p[chaveGrupo] !== null) {
      key = p[chaveGrupo];
    } else {
      key = p.grupoId ?? p.grupoKey;
      if (key === undefined || key === null) {
        if (p.matricula_id !== undefined && p.matricula_id !== null) {
          key = `mat_${p.matricula_id}`;
        } else if (p.planilha_origem) {
          key = p.planilha_origem;
        } else {
          key = 'padrao';
        }
      }
    }

    const strKey = String(key);
    if (!grupos[strKey]) {
      grupos[strKey] = [];
    }
    grupos[strKey].push(p);
  });

  return grupos;
};

/**
 * Ordena pontos de um grupo por sua propriedade de sequência (ordem, indice, index, seq, ordem_caminhamento, id).
 */
export const ordenarPontosPorSequencia = (pontos: any[]): any[] => {
  return [...pontos].sort((a, b) => {
    const getSeq = (p: any): number => {
      const v = p.ordem ?? p.indice ?? p.index ?? p.seq ?? p.ordem_caminhamento ?? p.id;
      const num = Number(v);
      return isNaN(num) ? 999999 : num;
    };
    return getSeq(a) - getSeq(b);
  });
};
