import { FERRAMENTAS, ehFerramenta, type Ferramenta } from '../../gerencigeo-canvas/feature_desenho';
import { higienizarSvg } from '../../core/svg-seguro';

/** Texto e ícone (SVG, higienizado) de um botão da barra. `texto: ''` com `icone` = botão só com ícone. */
export interface RotuloFerramenta { texto?: string; icone?: string }
export type RotulosFerramentas = Partial<Record<Ferramenta | 'editar', RotuloFerramenta>>;

const nomesDe = (valor: string): string[] => valor.split(/[\s,]+/).map((s) => s.trim().toLowerCase()).filter(Boolean);

/*
 * Barra opcional de ferramentas de desenho. Só aparece se o consumidor pedir pelo atributo
 * `ferramentas` ("todas" ou uma lista separada por espaço/vírgula); sem o atributo, o componente
 * não mostra nenhuma ferramenta (as ferramentas continuam disponíveis pela API).
 */

const ROTULO: Record<Ferramenta, string> = {
  ponto: 'Ponto', linha: 'Linha', poligono: 'Polígono', retangulo: 'Retângulo', elipse: 'Elipse',
  'poligono-regular': 'Hexágono', estrela: 'Estrela', circulo: 'Círculo',
  texto: 'Texto', caneta: 'Caneta', 'medir-distancia': 'Medir', 'medir-area': 'Área',
  dividir: 'Dividir', offset: 'Offset', 'selecao-laco': 'Laço', 'conta-gotas': 'Cor', mover: 'Mover', girar: 'Girar', escalar: 'Escalar', espelhar: 'Espelhar', aparar: 'Aparar', estender: 'Estender', concordar: 'Concordar', chanfrar: 'Chanfrar', matriz: 'Matriz', 'matriz-polar': 'Matriz polar', hachura: 'Hachura', cota: 'Cota', 'cota-linear': 'Cota linear', 'cota-angular': 'Ângulo'
};

/** Interpreta o atributo; nomes desconhecidos e repetidos são ignorados e a ordem da barra é a escrita. */
export function interpretarFerramentas(valor: string | null): Ferramenta[] {
  if (!valor) return [];
  const itens = nomesDe(valor);
  if (itens.includes('todas')) return [...FERRAMENTAS];
  return [...new Set(itens.filter(ehFerramenta))];
}

/** Quantas ferramentas vêm antes do botão "Editar". Em "todas" ou sem a palavra `editar`, ele fica no fim. */
export function posicaoDoEditar(valor: string | null): number {
  const itens = nomesDe(valor ?? '');
  const i = itens.indexOf('editar');
  if (i < 0 || itens.includes('todas')) return Number.MAX_SAFE_INTEGER;
  return new Set(itens.slice(0, i).filter(ehFerramenta)).size;
}

/** O atributo pede o botão "Editar" (edição de vértices da feição selecionada)? Vale em "todas" ou com a palavra `editar`. */
export function barraPedeEdicao(valor: string | null): boolean {
  if (!valor) return false;
  const itens = valor.split(/[\s,]+/).map((s) => s.trim().toLowerCase());
  return itens.includes('todas') || itens.includes('editar');
}

export interface ContextoBarraFerramentas {
  raiz: HTMLElement;
  aoEscolher: (ferramenta: Ferramenta) => void;
  /** Clique em "Editar". Sem isto o botão não é montado. */
  aoEditar?: () => void;
}

export class BarraFerramentas {
  private barra: HTMLElement | null = null;

  constructor(private ctx: ContextoBarraFerramentas) {}

  private rotulos: RotulosFerramentas = {};
  private observador: ResizeObserver | null = null;

  /** Vale a partir do próximo `montar`. Entrada que não seja objeto é ignorada. */
  public definirRotulos(rotulos: unknown): void {
    this.rotulos = rotulos && typeof rotulos === 'object' ? (rotulos as RotulosFerramentas) : {};
  }

  private rotular(b: HTMLButtonElement, chave: Ferramenta | 'editar', padrao: string, dica = padrao): void {
    const r = this.rotulos[chave];
    const svg = typeof r?.icone === 'string' ? higienizarSvg(r.icone) : null;
    const texto = typeof r?.texto === 'string' ? r.texto : padrao;
    b.title = texto && dica === padrao ? texto : dica;
    if (!svg) { b.textContent = texto || padrao; return; }
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('width', '16');
    svg.setAttribute('height', '16');
    b.appendChild(svg);
    if (texto) b.append(` ${texto}`);
    else b.setAttribute('aria-label', padrao);
  }

  /** Publica a largura da barra para o painel de camadas abrir ao lado dela. */
  public medir(): void {
    const l = this.barra?.offsetWidth ?? 0;
    if (l > 0) this.ctx.raiz.style.setProperty('--_cad-barra-largura', `${l + 8}px`);
  }

  public montar(ferramentas: Ferramenta[], comEdicao = false, posEditar = ferramentas.length): void {
    this.desmontar();
    const editar = comEdicao && !!this.ctx.aoEditar;
    if (ferramentas.length === 0 && !editar) return;

    const barra = document.createElement('div');
    barra.className = 'cad-quick-toolbar cad-draw-toolbar';
    barra.setAttribute('part', 'barra-desenho');
    barra.setAttribute('role', 'toolbar');
    barra.setAttribute('aria-label', 'Ferramentas de desenho');
    for (const f of ferramentas) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'cad-btn-tool cad-draw-btn';
      b.dataset.ferramenta = f;
      b.setAttribute('part', `botao-ferramenta botao-ferramenta-${f}`);
      this.rotular(b, f, ROTULO[f]);
      b.setAttribute('aria-pressed', 'false');
      b.addEventListener('click', () => this.ctx.aoEscolher(f));
      barra.appendChild(b);
    }
    if (editar) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'cad-btn-tool cad-draw-btn';
      b.dataset.acao = 'editar';
      b.setAttribute('part', 'botao-ferramenta botao-editar');
      this.rotular(b, 'editar', 'Editar', 'Editar os vértices da feição selecionada (Enter ou duplo clique)');
      b.setAttribute('aria-pressed', String(this.editando));
      b.classList.toggle('active', this.editando);
      b.addEventListener('click', () => this.ctx.aoEditar!());
      barra.insertBefore(b, barra.children[posEditar] ?? null);
    }
    this.ctx.raiz.appendChild(barra);
    this.barra = barra;
    this.medir();
    if (typeof ResizeObserver === 'function') {
      this.observador = new ResizeObserver(() => this.medir());
      this.observador.observe(barra);
    }
  }

  private editando = false;

  /** Reflete no botão "Editar" se a edição está em curso. */
  public marcarEdicao(ativa: boolean): void {
    this.editando = ativa;
    const b = this.barra?.querySelector<HTMLButtonElement>('[data-acao="editar"]');
    if (!b) return;
    b.classList.toggle('active', ativa);
    b.setAttribute('aria-pressed', String(ativa));
  }

  public marcar(ativa: Ferramenta | null): void {
    this.barra?.querySelectorAll<HTMLButtonElement>('[data-ferramenta]').forEach((b) => {
      const on = b.dataset.ferramenta === ativa;
      b.classList.toggle('active', on);
      b.setAttribute('aria-pressed', String(on));
    });
  }

  public desmontar(): void {
    this.observador?.disconnect();
    this.observador = null;
    this.barra?.remove();
    this.barra = null;
    this.ctx.raiz.style.removeProperty('--_cad-barra-largura');
  }
}
