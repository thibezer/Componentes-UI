import type { Par } from '../feature_types';
import { areaDosPoligonos, operacaoBooleana } from '../booleanas';
import type { PoligonoBooleano, RegiaoBooleana } from '../booleanas/tipos';
import { faixaDeLinha } from '../blocos/corredor';
import { concordarAnel, type PedidoCanto } from './cantos';
import { colarPontas, limparEixo, nosDaRede, type EixoLimpo } from './eixos';
import { limitesDoPapel, recuoDoRamo } from './recuos';
import {
  TIPOS_CANTO, type AjusteCanto, type CantoRede, type EixoRede, type OpcoesRede, type PapelRede, type ResultadoRede,
  type SuperficieRede, type TipoCanto
} from './tipos';

/*
 * Rede de corredores (L2, puro): de vários eixos com faixas paralelas, monta as superfícies de cada papel já unidas, com os
 * cruzamentos resolvidos e as esquinas concordadas. É o que transforma ruas soltas (cada uma com a sua pista e a sua
 * calçada) num sistema viário contínuo. O kit não sabe o que é rua: quem chama dá os papéis (ex.: 'pista', 'calcada').
 *
 *   1. cola as pontas dos eixos no eixo vizinho (até `colarPontas` m), para T e cruzamentos fecharem;
 *   2. para cada papel, na ordem: une as faixas desse papel e concorda os cantos reentrantes (raio do papel ou do ajuste);
 *   3. desconta dessa superfície a cobertura dos papéis anteriores (a calçada, de largura total, perde a pista);
 *   4. acha os nós (cruzamentos/entroncamentos) e os braços de cada um, com o fim da esquina de cada papel (`recuos`),
 *      para o app pôr faixas de pedestres, retenções etc.
 *
 * Nunca lança: entrada ruim vira `{ ok: false, motivo }` ou aviso.
 */

export * from './tipos';
export { concordarAnel, limparAnel, type CantoAplicado, type EscolherCanto, type PedidoCanto } from './cantos';
export { colarPontas, limparEixo, nosDaRede, type EixoLimpo } from './eixos';
export { limitesDoPapel, recuoDoRamo, trechoDaLinha } from './recuos';

const fin = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);
const limitar = (v: unknown, min: number, max: number, padrao: number): number => (fin(v) ? Math.min(max, Math.max(min, v)) : padrao);
const ehCanto = (v: unknown): v is TipoCanto => typeof v === 'string' && (TIPOS_CANTO as readonly string[]).includes(v);

function papelValido(p: unknown): PapelRede | null {
  if (!p || typeof p !== 'object') return null;
  const o = p as PapelRede;
  if (typeof o.papel !== 'string' || !o.papel.trim()) return null;
  const acompanha = typeof o.acompanha === 'string' && o.acompanha.trim() && o.acompanha !== o.papel ? o.acompanha : undefined;
  return { papel: o.papel, raio: limitar(o.raio, 0, 500, 0), canto: ehCanto(o.canto) ? o.canto : 'arco', ...(acompanha ? { acompanha } : {}) };
}

function ajustesValidos(lista: unknown): AjusteCanto[] {
  if (!Array.isArray(lista)) return [];
  const saida: AjusteCanto[] = [];
  for (const a of lista) {
    if (!a || typeof a !== 'object') continue;
    const o = a as AjusteCanto;
    if (!Array.isArray(o.ponto) || !fin(o.ponto[0]) || !fin(o.ponto[1])) continue;
    saida.push({
      ponto: [o.ponto[0], o.ponto[1]],
      ...(fin(o.raio) ? { raio: Math.min(500, Math.max(0, o.raio)) } : {}),
      ...(ehCanto(o.canto) ? { canto: o.canto } : {}),
      ...(typeof o.papel === 'string' ? { papel: o.papel } : {})
    });
  }
  return saida;
}

const regiao = (poligonos: PoligonoBooleano[]): RegiaoBooleana => ({
  aneis: poligonos.flatMap((p) => [p.exterior, ...p.furos]),
  regra: 'nonzero'
});

/** Distância de um ponto à borda mais próxima de um conjunto de polígonos (Infinity se vazio). */
function distanciaAsBordas(ponto: Par, poligonos: ReadonlyArray<PoligonoBooleano>): number {
  let melhor = Infinity;
  for (const pol of poligonos) {
    for (const anel of [pol.exterior, ...pol.furos]) {
      for (let i = 0; i < anel.length; i++) {
        const a = anel[i];
        const b = anel[(i + 1) % anel.length];
        const dx = b[0] - a[0];
        const dy = b[1] - a[1];
        const q = dx * dx + dy * dy;
        const t = q > 1e-18 ? Math.max(0, Math.min(1, ((ponto[0] - a[0]) * dx + (ponto[1] - a[1]) * dy) / q)) : 0;
        const d = Math.hypot(ponto[0] - a[0] - t * dx, ponto[1] - a[1] - t * dy);
        if (d < melhor) melhor = d;
      }
    }
  }
  return melhor;
}

/** Monta a rede. Ver o comentário do módulo e `docs/rede-corredores.md`. */
export function montarRedeCorredores(eixosEntrada: ReadonlyArray<EixoRede>, opcoes: OpcoesRede): ResultadoRede {
  try {
    if (!Array.isArray(eixosEntrada)) return { ok: false, motivo: 'entrada-invalida', detalhe: 'eixos não é uma lista' };
    const papeis = (Array.isArray(opcoes?.papeis) ? opcoes.papeis : []).map(papelValido).filter((p): p is PapelRede => !!p);
    if (!papeis.length) return { ok: false, motivo: 'sem-papeis' };
    const maxEixos = Math.floor(limitar(opcoes.maxEixos, 1, 100000, 2000));
    if (eixosEntrada.length > maxEixos) return { ok: false, motivo: 'limite-eixos', detalhe: `${eixosEntrada.length} > ${maxEixos}` };
    const tolColar = limitar(opcoes.colarPontas, 0, 50, 3);
    const tolAjuste = limitar(opcoes.toleranciaAjuste, 0, 100, 4);
    const passoRad = (limitar(opcoes.passoArcoGraus, 1, 45, 5) * Math.PI) / 180;
    const ajustes = ajustesValidos(opcoes.ajustes);
    const recuoMaximo = limitar(opcoes.recuoMaximo, 1, 500, 60);
    const avisos: string[] = [];

    // 1) eixos limpos e colados
    const limpos: Array<EixoLimpo & { faixas: EixoRede['faixas'] }> = [];
    const vistos = new Set<string>();
    eixosEntrada.forEach((e, i) => {
      const id = typeof e?.id === 'string' && e.id ? e.id : `eixo-${i + 1}`;
      const pontos = limparEixo(e?.pontos);
      if (!pontos) {
        avisos.push(`eixo ${id} ignorado: degenerado`);
        return;
      }
      if (vistos.has(id)) avisos.push(`eixo ${id} repetido`);
      vistos.add(id);
      limpos.push({ id, pontos, faixas: Array.isArray(e.faixas) ? e.faixas : [] });
    });
    const colados = colarPontas(limpos, tolColar);

    // 2-3) superfícies por papel
    const superficies: SuperficieRede[] = [];
    const cantos: CantoRede[] = [];
    const coberturas: PoligonoBooleano[][] = [];
    /** União antes de concordar, por papel: de onde sai a largura entre bordas para o raio derivado. */
    const unioes = new Map<string, PoligonoBooleano[]>();
    for (const papel of papeis) {
      const aneis: Par[][] = [];
      colados.forEach((e, k) => {
        for (const f of limpos[k].faixas) {
          if (!f || f.papel !== papel.papel || !fin(f.largura) || !(f.largura > 0)) continue;
          const anel = faixaDeLinha(e.pontos, fin(f.deslocamento) ? f.deslocamento : 0, f.largura);
          if (anel) aneis.push(anel);
        }
      });
      if (!aneis.length) {
        coberturas.push([]);
        superficies.push({ papel: papel.papel, poligonos: [], area: 0 });
        continue;
      }
      const uniao = operacaoBooleana(aneis.map((a) => ({ aneis: [a], regra: 'nonzero' as const })), 'uniao').poligonos;
      unioes.set(papel.papel, uniao);
      const base = papel.acompanha ? unioes.get(papel.acompanha) : undefined;
      const cantosBase = base ? cantos.filter((c) => c.papel === papel.acompanha) : [];
      /** Raio do papel neste canto: o do papel que ele acompanha menos a largura entre as bordas, mais o acréscimo. */
      const raioDoPapel = (ponto: Par): number => {
        const extra = papel.raio ?? 0;
        if (!base || !cantosBase.length) return extra;
        const d = distanciaAsBordas(ponto, base);
        if (!fin(d) || !(d > 0)) return extra;
        let c: CantoRede | null = null;
        let cd = Infinity;
        for (const k of cantosBase) {
          const dk = Math.hypot(k.ponto[0] - ponto[0], k.ponto[1] - ponto[1]);
          if (dk < cd) { cd = dk; c = k; }
        }
        // o canto do papel de base precisa estar na vizinhança (a esquina muda de lugar d / sen(φ/2) ao deslocar a borda)
        if (!c || cd > 8 * d + 1) return extra;
        return Math.max(0, c.raio - d) + extra;
      };

      // esquinas: só os cantos reentrantes; o ajuste mais próximo (dentro da tolerância) vence o padrão do papel
      const escolher = (ponto: Par, concavo: boolean): (PedidoCanto & { ajuste?: number }) | null => {
        if (!concavo) return null;
        let melhor = -1;
        let melhorD = Infinity;
        ajustes.forEach((a, idx) => {
          if (a.papel && a.papel !== papel.papel) return;
          const d = Math.hypot(a.ponto[0] - ponto[0], a.ponto[1] - ponto[1]);
          if (d <= tolAjuste && d < melhorD) {
            melhorD = d;
            melhor = idx;
          }
        });
        const aj = melhor >= 0 ? ajustes[melhor] : null;
        return { raio: aj?.raio ?? raioDoPapel(ponto), canto: aj?.canto ?? papel.canto ?? 'arco', ...(aj ? { ajuste: melhor } : {}) };
      };
      /** Concorda um anel e lista cada esquina pedida (as de raio 0 ou 'vivo' também: o app oferece o ajuste nelas). */
      const registrar = (anel: Par[]): Par[] => {
        const pedidos = new Map<number, PedidoCanto & { ponto: Par; ajuste?: number }>();
        const r = concordarAnel(anel, (i, ponto, concavo) => {
          const ped = escolher(ponto, concavo);
          if (ped) pedidos.set(i, { ...ped, ponto });
          return ped;
        }, passoRad);
        const aplicados = new Map(r.cantos.map((c) => [c.indice, c]));
        for (const [i, ped] of pedidos) {
          const c = aplicados.get(i);
          cantos.push({
            papel: papel.papel, ponto: ped.ponto, raio: c ? c.raio : 0, raioPedido: ped.raio, canto: ped.canto,
            ...(ped.ajuste !== undefined ? { ajuste: ped.ajuste } : {})
          });
        }
        return r.anel;
      };
      const concordados: PoligonoBooleano[] = [];
      for (const pol of uniao) {
        const exterior = registrar(pol.exterior);
        const furos = pol.furos.map(registrar).filter((f) => f.length >= 3);
        if (exterior.length >= 3) concordados.push({ exterior, furos });
      }
      // concordar pode encostar arcos vizinhos: uma união consigo mesma limpa o resultado
      const cobertura = concordados.length ? operacaoBooleana([regiao(concordados)], 'uniao').poligonos : [];
      const anteriores = coberturas.filter((c) => c.length);
      const final = anteriores.length && cobertura.length
        ? operacaoBooleana([regiao(cobertura), ...anteriores.map(regiao)], 'subtracao').poligonos
        : cobertura;
      coberturas.push(cobertura);
      superficies.push({ papel: papel.papel, poligonos: final, area: areaDosPoligonos(final) });
    }

    // 4) nós
    const nos = nosDaRede(colados, 0.5);
    const indice = new Map(colados.map((e, k) => [e.id, k]));
    for (const no of nos) {
      for (const ramo of no.ramos) {
        const k = indice.get(ramo.eixoId);
        if (k === undefined) continue;
        papeis.forEach((papel, ip) => {
          const lim = limitesDoPapel(limpos[k].faixas, papel.papel);
          if (!lim) return;
          const r = recuoDoRamo(colados[k].pontos, ramo, papel.papel, lim, coberturas[ip], recuoMaximo);
          if (r) ramo.recuos.push(r);
        });
      }
    }
    return { ok: true, superficies, cantos, nos, eixos: colados.map((e) => ({ id: e.id, pontos: e.pontos })), avisos };
  } catch (erro) {
    return { ok: false, motivo: 'erro-inesperado', detalhe: erro instanceof Error ? erro.message : String(erro) };
  }
}
