import { CategoriaPropriedades, UIAplicarDetail, UIPropertyChangeDetail, ValorPropriedade } from './tipos';
import { buscarLinhaPropriedade, indexarLinhasPropriedades } from './propriedades-dom-utils';
import {
  CHAVES_PROIBIDAS,
  ehChavePropriedadeSegura,
  isValorMisto,
  valorInicialDaPropriedade,
  valoresIguais
} from './propriedades-valor-misto';
import { alternarPart } from '../../core/parts';

export { valoresIguais };

function novoMapaValores(): Record<string, ValorPropriedade> {
  return Object.create(null) as Record<string, ValorPropriedade>;
}

export interface ContextoGerenciadorValores {
  hostElement: HTMLElement;
  getCategorias: () => CategoriaPropriedades[];
  onAtualizarBotoesFooter: (dirty: boolean) => void;
  onAtualizarCampoVisual: (propId: string, novoValor: ValorPropriedade, linhaResolvida?: HTMLElement | null) => void;
  onRenderCategorias: () => void;
  isModoManual: () => boolean;
}

export class GerenciadorValoresPropriedades {
  private valoresOriginais: Record<string, ValorPropriedade> = novoMapaValores();
  private valoresAtuais: Record<string, ValorPropriedade> = novoMapaValores();

  constructor(private ctx: ContextoGerenciadorValores) {}

  public inicializarCategorias(categorias: CategoriaPropriedades[]): void {
    this.valoresOriginais = novoMapaValores();
    this.valoresAtuais = novoMapaValores();

    const vistos = new Set<string>();
    (Array.isArray(categorias) ? categorias : []).forEach(cat => {
      if (!cat || typeof cat !== 'object') return;
      (Array.isArray(cat.propriedades) ? cat.propriedades : []).forEach(prop => {
        if (!prop || typeof prop !== 'object' || !ehChavePropriedadeSegura(prop.id)) return;
        const propId = String(prop.id);
        if (vistos.has(propId) && typeof console !== 'undefined') {
          console.warn(`[ui-tabela-propriedades] id de propriedade repetido: "${propId}". Os valores são indexados por id e serão compartilhados.`);
        }
        vistos.add(propId);
        const valor = valorInicialDaPropriedade(prop);
        this.valoresOriginais[propId] = valor;
        this.valoresAtuais[propId] = valor;
      });
    });

    this.ctx.onAtualizarBotoesFooter(false);
  }

  /** Há alguma propriedade com valor diferente do original (último aplicar/carregar)? */
  public get isDirty(): boolean {
    return Object.keys(this.valoresAtuais).some(id => this.isModificada(id));
  }

  public isModificada(propId: string): boolean {
    return !valoresIguais(this.valoresAtuais[propId], this.valoresOriginais[propId]);
  }

  public getValores(): Record<string, ValorPropriedade> {
    return { ...this.valoresAtuais };
  }

  public getValoresOriginais(): Record<string, ValorPropriedade> {
    return { ...this.valoresOriginais };
  }

  /**
   * Carrega valores (viram também os originais). Chaves de protótipo são ignoradas.
   * Devolve os ids cujo valor realmente mudou, para a tela atualizar só esses campos.
   */
  public setValores(novosValores: Record<string, ValorPropriedade>): string[] {
    if (!novosValores || typeof novosValores !== 'object') return [];
    const alterados: string[] = [];
    Object.keys(novosValores).forEach(key => {
      if (!key || CHAVES_PROIBIDAS.has(key)) return;
      const novo = novosValores[key];
      const tinhaAtual = Object.prototype.hasOwnProperty.call(this.valoresAtuais, key);
      const tinhaOriginal = Object.prototype.hasOwnProperty.call(this.valoresOriginais, key);
      const mudou =
        !tinhaAtual ||
        !tinhaOriginal ||
        !valoresIguais(this.valoresAtuais[key], novo) ||
        !valoresIguais(this.valoresOriginais[key], novo);
      this.valoresAtuais[key] = novo;
      this.valoresOriginais[key] = novo;
      if (mudou) alterados.push(key);
    });
    if (alterados.length > 0) {
      const mapaLinhas = indexarLinhasPropriedades(this.ctx.hostElement.shadowRoot);
      alterados.forEach(key => {
        const linha = mapaLinhas.get(key) ?? null;
        this.atualizarEstadoVisualLinha(key, linha);
        this.ctx.onAtualizarCampoVisual(key, this.valoresAtuais[key], linha);
      });
    }
    this.ctx.onAtualizarBotoesFooter(this.isDirty);
    return alterados;
  }

  public obterValor(propId: string): ValorPropriedade {
    if (!Object.prototype.hasOwnProperty.call(this.valoresAtuais, propId)) return undefined;
    return this.valoresAtuais[propId];
  }

  public obterValorOriginal(propId: string): ValorPropriedade {
    if (!Object.prototype.hasOwnProperty.call(this.valoresOriginais, propId)) return undefined;
    return this.valoresOriginais[propId];
  }

  /** Alteração programática: atualiza o editor na tela; não emite se o valor não mudou. */
  public definirValor(propId: string, novoValor: ValorPropriedade, emitirEvento: boolean = true): void {
    // Id desconhecido não vira valor "sujo" eterno: só propriedades conhecidas mudam
    if (!ehChavePropriedadeSegura(propId) || !Object.prototype.hasOwnProperty.call(this.valoresOriginais, propId)) return;
    const valorAnterior = this.valoresAtuais[propId];
    if (valoresIguais(valorAnterior, novoValor)) return;
    this.valoresAtuais[propId] = novoValor;
    const linha = buscarLinhaPropriedade(this.ctx.hostElement.shadowRoot, propId);
    this.atualizarEstadoVisualLinha(propId, linha);
    this.ctx.onAtualizarBotoesFooter(this.isDirty);
    this.ctx.onAtualizarCampoVisual(propId, novoValor, linha);

    if (emitirEvento) {
      this.emitirAlteracao(propId, novoValor, valorAnterior, this.categoriaDe(propId));
    }
  }

  /**
   * Restaura uma propriedade individual ao seu valor original (antes da edição).
   * Devolve `false` se não havia o que restaurar.
   */
  public redefinirValor(propId: string, emitirEvento: boolean = true): boolean {
    if (!ehChavePropriedadeSegura(propId) || !Object.prototype.hasOwnProperty.call(this.valoresOriginais, propId) || !this.isModificada(propId)) {
      return false;
    }
    const valorOriginal = this.valoresOriginais[propId];
    this.definirValor(propId, valorOriginal, emitirEvento && !this.ctx.isModoManual());
    return true;
  }

  /** Alteração feita pelo usuário num editor. Em modo manual só emite no Aplicar. */
  public registrarAlteracao(categoriaId: string, propId: string, novoValor: ValorPropriedade): void {
    if (!ehChavePropriedadeSegura(propId)) return;
    const valorAnterior = this.valoresAtuais[propId];
    if (valoresIguais(valorAnterior, novoValor)) return;
    this.valoresAtuais[propId] = novoValor;
    const linha = buscarLinhaPropriedade(this.ctx.hostElement.shadowRoot, propId);
    this.atualizarEstadoVisualLinha(propId, linha);
    this.ctx.onAtualizarBotoesFooter(this.isDirty);

    if (!this.ctx.isModoManual()) {
      this.emitirAlteracao(propId, novoValor, valorAnterior, categoriaId);
    }
  }

  public aplicar(): void {
    if (!this.isDirty) return;
    const alterados: Record<string, ValorPropriedade> = {};
    Object.keys(this.valoresAtuais).forEach(id => {
      if (this.isModificada(id)) alterados[id] = this.valoresAtuais[id];
    });
    const novasOriginais = novoMapaValores();
    Object.assign(novasOriginais, this.valoresAtuais);
    this.valoresOriginais = novasOriginais;
    this.ctx.onAtualizarBotoesFooter(false);

    const linhasModificadas = this.ctx.hostElement.shadowRoot?.querySelectorAll('.ui-prop__linha--modificada');
    linhasModificadas?.forEach(el => {
      el.classList.remove('ui-prop__linha--modificada');
      alternarPart(el, 'linha-modificada', false);
    });

    this.ctx.hostElement.dispatchEvent(
      new CustomEvent<UIAplicarDetail>('ui-aplicar', {
        bubbles: true,
        composed: true,
        detail: { valores: { ...this.valoresAtuais }, alterados }
      })
    );
  }

  public desfazer(): void {
    if (!this.isDirty) return;
    const restaurados = novoMapaValores();
    Object.assign(restaurados, this.valoresOriginais);
    this.valoresAtuais = restaurados;
    this.ctx.onAtualizarBotoesFooter(false);
    this.ctx.onRenderCategorias();

    this.ctx.hostElement.dispatchEvent(
      new CustomEvent('ui-desfazer', {
        bubbles: true,
        composed: true,
        detail: { valores: { ...this.valoresAtuais } }
      })
    );
  }

  /** Marca/desmarca a linha (modificada e mista) sem refazer busca DOM quando já resolvida. */
  private atualizarEstadoVisualLinha(propId: string, linha: HTMLElement | null): void {
    if (!linha) return;
    const modificada = this.isModificada(propId);
    const mista = isValorMisto(this.valoresAtuais[propId]);
    linha.classList.toggle('ui-prop__linha--modificada', modificada);
    linha.classList.toggle('ui-prop__linha--misto', mista);
    alternarPart(linha, 'linha-modificada', modificada);
    alternarPart(linha, 'linha-mista', mista);
  }

  private categoriaDe(propId: string): string {
    for (const cat of this.ctx.getCategorias()) {
      if (cat && Array.isArray(cat.propriedades) && cat.propriedades.some(p => p && String(p.id) === String(propId))) {
        return cat.id;
      }
    }
    return '';
  }

  private emitirAlteracao(propId: string, novoValor: ValorPropriedade, valorAnterior: ValorPropriedade, categoriaId: string = ''): void {
    this.ctx.hostElement.dispatchEvent(
      new CustomEvent<UIPropertyChangeDetail>('ui-propriedade-alterada', {
        bubbles: true,
        composed: true,
        detail: {
          id: propId,
          categoriaId,
          valor: novoValor,
          valorAnterior,
          todosValores: { ...this.valoresAtuais }
        }
      })
    );
  }
}
