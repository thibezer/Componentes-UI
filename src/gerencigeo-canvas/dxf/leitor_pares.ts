/* Leitura do DXF ASCII em pares (código, valor) agrupados por registro (código 0). */

export interface Registro {
  tipo: string;
  pares: Array<[number, string]>;
}

export interface EntidadeBruta extends Registro {
  /** VERTEX de uma POLYLINE antiga. */
  filhos?: Registro[];
}

export interface BlocoDxf {
  base: [number, number];
  entidades: EntidadeBruta[];
}

export interface DocumentoDxf {
  unidades: number;
  camadas: Map<string, { aci: number; congelada: boolean }>;
  blocos: Map<string, BlocoDxf>;
  entidades: EntidadeBruta[];
}

export function valor(r: Registro, codigo: number): string | undefined {
  for (const [c, v] of r.pares) if (c === codigo) return v;
  return undefined;
}

export function numero(r: Registro, codigo: number, padrao = NaN): number {
  const v = valor(r, codigo);
  if (v === undefined) return padrao;
  const n = v.trim() === '' ? NaN : Number(v);
  return Number.isFinite(n) ? n : NaN;
}

function registros(texto: string): Registro[] {
  const linhas = texto.split(/\r\n|\r|\n/);
  const saida: Registro[] = [];
  let atual: Registro | null = null;
  for (let i = 0; i + 1 < linhas.length; i += 2) {
    const codigo = Number(linhas[i].trim() || NaN);
    if (!Number.isInteger(codigo)) continue;
    const v = linhas[i + 1];
    if (codigo === 0) {
      atual = { tipo: v.trim().toUpperCase(), pares: [] };
      saida.push(atual);
    } else {
      atual?.pares.push([codigo, v]);
    }
  }
  return saida;
}

/** Junta os VERTEX (até o SEQEND) na POLYLINE; ATTRIB de INSERT é descartado. */
function agrupar(lista: Registro[]): EntidadeBruta[] {
  const saida: EntidadeBruta[] = [];
  let aberta: EntidadeBruta | null = null;
  for (const r of lista) {
    if (r.tipo === 'VERTEX') { aberta?.filhos?.push(r); continue; }
    if (r.tipo === 'SEQEND') { aberta = null; continue; }
    if (r.tipo === 'ATTRIB') continue;
    const e: EntidadeBruta = r.tipo === 'POLYLINE' ? { ...r, filhos: [] } : r;
    aberta = r.tipo === 'POLYLINE' ? e : null;
    saida.push(e);
  }
  return saida;
}

export function lerDocumento(texto: string): DocumentoDxf | null {
  const todos = registros(texto);
  const doc: DocumentoDxf = { unidades: 0, camadas: new Map(), blocos: new Map(), entidades: [] };
  let achouSecao = false;
  for (let i = 0; i < todos.length; i++) {
    if (todos[i].tipo !== 'SECTION') continue;
    achouSecao = true;
    const secao = todos[i];
    const nome = valor(secao, 2)?.trim().toUpperCase();
    let fim = i + 1;
    while (fim < todos.length && todos[fim].tipo !== 'ENDSEC' && todos[fim].tipo !== 'SECTION') fim++;
    const corpo = todos.slice(i + 1, fim);
    i = todos[fim]?.tipo === 'ENDSEC' ? fim : fim - 1;

    if (nome === 'HEADER') {
      const p = secao.pares;
      const k = p.findIndex(([c, v]) => c === 9 && v.trim() === '$INSUNITS');
      if (k >= 0 && p[k + 1]?.[0] === 70) doc.unidades = Number(p[k + 1][1]) || 0;
    } else if (nome === 'TABLES') {
      for (const r of corpo) {
        const n = valor(r, 2)?.trim();
        if (r.tipo === 'LAYER' && n) doc.camadas.set(n, { aci: numero(r, 62, 7), congelada: (numero(r, 70, 0) & 1) === 1 });
      }
    } else if (nome === 'BLOCKS') {
      for (let j = 0; j < corpo.length; j++) {
        if (corpo[j].tipo !== 'BLOCK') continue;
        const inicio = corpo[j];
        let k = j + 1;
        while (k < corpo.length && corpo[k].tipo !== 'ENDBLK' && corpo[k].tipo !== 'BLOCK') k++;
        const n = valor(inicio, 2)?.trim();
        if (n) doc.blocos.set(n, { base: [numero(inicio, 10, 0) || 0, numero(inicio, 20, 0) || 0], entidades: agrupar(corpo.slice(j + 1, k)) });
        j = k - 1;
      }
    } else if (nome === 'ENTITIES') {
      doc.entidades = agrupar(corpo);
    }
  }
  return achouSecao ? doc : null;
}
