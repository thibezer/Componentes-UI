/* Medidas das ferramentas de mouse que pedem número (concordar, chanfrar, matriz, hachura): valores, validação e campos da barra. */

import type { BarraDicaGesto } from './cad-gesto-dicas';

export type FerramentaComMedidas = 'concordar' | 'chanfrar' | 'matriz' | 'matriz-polar' | 'hachura';

export interface Medidas {
  raio: number; d1: number; d2: number;
  linhas: number; colunas: number; dx: number; dy: number;
  quantidade: number; angulo: number;
  inclinacao: number; espacamento: number; cruzada: number;
}

export const medidasPadrao = (): Medidas => ({ raio: 5, d1: 5, d2: 5, linhas: 2, colunas: 3, dx: 10, dy: 10, quantidade: 6, angulo: 360, inclinacao: 45, espacamento: 2, cruzada: 0 });

interface Campo { chave: keyof Medidas; rotulo: string; valido: (v: number) => boolean; minimo: number | null }

const distancia = (v: number) => Number.isFinite(v) && v >= 0;
const contagem = (v: number) => Number.isInteger(v) && v >= 1;
const CAMPOS: Record<FerramentaComMedidas, readonly Campo[]> = {
  concordar: [{ chave: 'raio', rotulo: 'Raio (m)', valido: distancia, minimo: 0 }],
  chanfrar: [{ chave: 'd1', rotulo: 'D1 (m)', valido: distancia, minimo: 0 }, { chave: 'd2', rotulo: 'D2 (m)', valido: distancia, minimo: 0 }],
  matriz: [
    { chave: 'linhas', rotulo: 'Linhas', valido: contagem, minimo: 1 }, { chave: 'colunas', rotulo: 'Colunas', valido: contagem, minimo: 1 },
    { chave: 'dx', rotulo: 'X (m)', valido: Number.isFinite, minimo: null }, { chave: 'dy', rotulo: 'Y (m)', valido: Number.isFinite, minimo: null }
  ],
  'matriz-polar': [
    { chave: 'quantidade', rotulo: 'Itens', valido: contagem, minimo: 2 }, { chave: 'angulo', rotulo: 'Ângulo (°)', valido: Number.isFinite, minimo: null }
  ],
  hachura: [
    { chave: 'inclinacao', rotulo: 'Ângulo (°)', valido: Number.isFinite, minimo: null },
    { chave: 'espacamento', rotulo: 'Espaço (m)', valido: (v) => Number.isFinite(v) && v > 0, minimo: 0 },
    { chave: 'cruzada', rotulo: 'Cruzada (0/1)', valido: (v) => v === 0 || v === 1, minimo: 0 }
  ]
};

export const temMedidas = (v: unknown): v is FerramentaComMedidas => typeof v === 'string' && Object.prototype.hasOwnProperty.call(CAMPOS, v);

/** Grava `valores` na ordem dos campos da ferramenta; no chanfro, um valor só vale para os dois lados. Tudo ou nada. */
export function gravarMedidas(m: Medidas, ferramenta: FerramentaComMedidas, valores: readonly number[]): boolean {
  if (!temMedidas(ferramenta) || !Array.isArray(valores) || !valores.length) return false;
  const campos = CAMPOS[ferramenta];
  const lista = ferramenta === 'chanfrar' && valores.length === 1 ? [valores[0], valores[0]] : valores;
  if (lista.length > campos.length || !lista.every((v, i) => campos[i].valido(v))) return false;
  lista.forEach((v, i) => { m[campos[i].chave] = v; });
  return true;
}

/** Campos da ferramenta na barra; cada digitação válida grava sem remontar (senão o campo perderia o foco). */
export function montarCampos(barra: BarraDicaGesto, m: Medidas, ferramenta: FerramentaComMedidas, aoMudar: () => void): void {
  for (const c of CAMPOS[ferramenta]) {
    barra.campo(c.rotulo, m[c.chave], (v) => {
      if (!c.valido(v)) return false;
      m[c.chave] = v;
      aoMudar();
      return true;
    }, c.minimo);
  }
}
