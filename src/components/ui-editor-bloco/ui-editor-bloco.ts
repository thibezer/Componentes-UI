/* ====================================================
   <ui-editor-bloco>: editor visual de blocos paramétricos
   Edita o MESMO JSON de definição do motor (`@thibezer/ui-components-kit/blocos`): estrutura (parâmetros, elementos,
   ações), formulário por tipo, prévia ao vivo em SVG, valores de teste, desfazer/refazer e o JSON bruto.
   Casca fina: modelo, campos, prévia, renderizador e teclado ficam nos módulos `editor-bloco-*`.
   ==================================================== */

import type { UIListaFlutuante } from '../ui-lista-flutuante/ui-lista-flutuante';
import { SafeHTMLElement, definirCustomElement } from '../../core/ssr-safe';
import { ListenerBag } from '../../core/listener-bag';
import { focoEmCampoDeTexto } from '../../core/alvo-digitavel';
import type { DefinicaoBloco, ResultadoValidacao } from '../../gerencigeo-canvas/blocos';
import estilos from './ui-editor-bloco.css?inline';
import { converterCampo, camposDe } from './editor-bloco-campos';
import { ModeloEditorBloco } from './editor-bloco-modelo';
import { gerarPrevia } from './editor-bloco-previa';
import { desenharPrevia } from './editor-bloco-previa-svg';
import { marcarErroDeCampo, renderizarErros, renderizarFormulario, renderizarListas, renderizarTeste } from './editor-bloco-renderizador';
import { comandoDaTecla } from './editor-bloco-teclado';
import { montarEsqueleto, type RefsEditor } from './editor-bloco-template';
import type { DefinicaoRascunho, DetalheBlocoAlterado, SecaoLista, SelecaoEditor } from './tipos';

const LISTAS: SecaoLista[] = ['parametros', 'elementos', 'acoes'];
const MAX_ATRIBUTO = 1_000_000;

/**
 * Editor visual de blocos paramétricos.
 *
 * @attr definicao - Definição em JSON (texto). Também aceita a propriedade `definicao` com o objeto.
 * @attr somente-leitura - Mostra tudo, mas não deixa editar.
 *
 * @fires ui-bloco-alterado - A cada mudança: `{ definicao, valida, erros }`.
 * @fires ui-bloco-salvar - Botão Salvar com a definição válida: `{ definicao }` (já saneada pelo motor).
 * @fires ui-bloco-json-invalido - O JSON colado/aplicado não é um objeto de definição: `{ erro }`.
 *
 * @csspart editor - Contêiner de todo o editor.
 * @csspart barra - Barra de ações (desfazer, refazer, JSON, salvar).
 * @csspart lista - Estrutura do bloco (parâmetros, elementos, ações).
 * @csspart formulario - Formulário do item selecionado.
 * @csspart previa - Quadro da prévia em SVG.
 * @csspart teste - Controles dos valores de teste.
 * @csspart erros - Lista de problemas da validação.
 * @csspart json - Painel do JSON bruto.
 */
export class UIEditorBloco extends SafeHTMLElement {
  static get observedAttributes() {
    return ['definicao', 'somente-leitura'];
  }

  private shadow: ShadowRoot;
  private refs!: RefsEditor;
  private ouvintes = new ListenerBag();
  private modelo = new ModeloEditorBloco();
  private valoresTeste: Record<string, unknown> = {};
  private agendado = false;
  private agendadoEstrutura = false;
  /** O último texto do atributo `definicao` aplicado (reconectar não recarrega o que já está no editor). */
  private atributoAplicado: string | null = null;

  constructor() {
    super();
    this.shadow = this.attachShadow({ mode: 'open' });
    const st = document.createElement('style');
    st.textContent = estilos;
    this.shadow.appendChild(st);
    this.refs = montarEsqueleto(this.shadow);
    this.atualizar(true);
  }

  // ---- ciclo de vida ----

  connectedCallback(): void {
    this.ligar();
    const attr = this.getAttribute('definicao');
    if (attr !== null && attr !== this.atributoAplicado) this.aplicarAtributo(attr);
    this.atualizar(true);
  }

  disconnectedCallback(): void {
    this.ouvintes.cleanup();
  }

  attributeChangedCallback(nome: string, antigo: string | null, novo: string | null): void {
    if (antigo === novo) return;
    if (nome === 'definicao' && novo !== null && novo !== this.atributoAplicado) this.aplicarAtributo(novo);
    if (nome === 'somente-leitura') this.atualizar(true);
  }

  private aplicarAtributo(texto: string): void {
    try {
      if (texto.length > MAX_ATRIBUTO) throw new Error('definição grande demais');
      if (!this.modelo.carregar(JSON.parse(texto))) throw new Error('a definição precisa ser um objeto JSON');
      this.atributoAplicado = texto;
      this.valoresTeste = {};
      this.atualizar(true);
      this.emitirAlterado();
    } catch (e) {
      this.dispatchEvent(new CustomEvent('ui-bloco-json-invalido', { detail: { erro: e instanceof Error ? e.message : String(e) }, bubbles: true, composed: true }));
    }
  }

  // ---- API pública ----

  /** A definição em edição (cópia; pode estar inválida). */
  get definicao(): DefinicaoRascunho {
    return this.modelo.definicao;
  }

  set definicao(v: unknown) {
    if (typeof v === 'string') {
      this.aplicarAtributo(v);
      return;
    }
    if (!this.modelo.carregar(v)) {
      this.dispatchEvent(new CustomEvent('ui-bloco-json-invalido', { detail: { erro: 'a definição precisa ser um objeto JSON' }, bubbles: true, composed: true }));
      return;
    }
    this.valoresTeste = {};
    this.atualizar(true);
    this.emitirAlterado();
  }

  get somenteLeitura(): boolean {
    return this.hasAttribute('somente-leitura');
  }

  set somenteLeitura(v: boolean) {
    this.toggleAttribute('somente-leitura', !!v);
  }

  /** Valida a definição atual com o motor. */
  public validar(): ResultadoValidacao {
    return this.modelo.validar();
  }

  /** A definição saneada pelo motor, ou `null` se estiver inválida. */
  get definicaoValida(): DefinicaoBloco | null {
    const v = this.modelo.validar();
    return v.ok && v.definicao ? v.definicao : null;
  }

  get erros(): string[] {
    return this.modelo.validar().erros;
  }

  get selecao(): SelecaoEditor {
    return { ...this.modelo.selecao };
  }

  public selecionar(secao: SelecaoEditor['secao'], indice = 0): boolean {
    const ok = this.modelo.selecionar(secao, indice);
    if (ok) this.atualizar(true);
    return ok;
  }

  public adicionar(secao: SecaoLista, tipo: string): number {
    return this.editar(() => this.modelo.adicionar(secao, tipo), (r) => r >= 0, -1);
  }

  public remover(secao: SecaoLista, indice: number): boolean {
    return this.editar(() => this.modelo.remover(secao, indice), Boolean, false);
  }

  public mover(secao: SecaoLista, indice: number, delta: -1 | 1): boolean {
    return this.editar(() => this.modelo.mover(secao, indice, delta), Boolean, false);
  }

  public duplicar(secao: SecaoLista, indice: number): number {
    return this.editar(() => this.modelo.duplicar(secao, indice), (r) => r >= 0, -1);
  }

  public renomear(secao: 'parametros' | 'elementos', indice: number, novoId: string): boolean {
    return this.editar(() => this.modelo.renomear(secao, indice, novoId), Boolean, false);
  }

  public definirCampo(secao: SecaoLista | 'geral', indice: number, chave: string, valor: unknown): boolean {
    return this.editar(() => this.modelo.definirCampo(secao, indice, chave, valor), Boolean, false);
  }

  public desfazer(): boolean {
    return this.editar(() => this.modelo.desfazer(), Boolean, false);
  }

  public refazer(): boolean {
    return this.editar(() => this.modelo.refazer(), Boolean, false);
  }

  /** Salva: emite `ui-bloco-salvar` com a definição válida. Devolve `false` (sem evento) se houver erros. */
  public salvar(): boolean {
    const d = this.definicaoValida;
    if (!d) return false;
    this.dispatchEvent(new CustomEvent('ui-bloco-salvar', { detail: { definicao: d }, bubbles: true, composed: true }));
    return true;
  }

  /** Aplica um JSON de definição. Recusa (e emite `ui-bloco-json-invalido`) o que não for um objeto. */
  public aplicarJson(texto: string): boolean {
    try {
      if (typeof texto !== 'string' || texto.length > MAX_ATRIBUTO) throw new Error('JSON ausente ou grande demais');
      const obj: unknown = JSON.parse(texto);
      if (!this.modelo.carregar(obj)) throw new Error('a definição precisa ser um objeto JSON');
      this.valoresTeste = {};
      this.refs.erroJson.textContent = '';
      this.atualizar(true);
      this.emitirAlterado();
      return true;
    } catch (e) {
      const erro = e instanceof Error ? e.message : String(e);
      this.refs.erroJson.textContent = erro;
      this.dispatchEvent(new CustomEvent('ui-bloco-json-invalido', { detail: { erro }, bubbles: true, composed: true }));
      return false;
    }
  }

  // ---- edição ----

  /** Roda uma operação do modelo, e se ela teve efeito atualiza a tela e avisa. */
  private editar<T>(op: () => T, efetivou: (r: T) => boolean, falha: T, estrutura = true): T {
    if (this.somenteLeitura) return falha;
    const r = op();
    if (efetivou(r)) {
      this.atualizar(estrutura);
      this.emitirAlterado();
    }
    return r;
  }

  private emitirAlterado(): void {
    const v = this.modelo.validar();
    const detalhe: DetalheBlocoAlterado = { definicao: this.modelo.definicao, valida: v.ok, erros: v.erros };
    this.dispatchEvent(new CustomEvent('ui-bloco-alterado', { detail: detalhe, bubbles: true, composed: true }));
  }

  // ---- tela ----

  /** Agenda a atualização (junta várias mudanças seguidas num só quadro). `estrutura`: refaz também o formulário. */
  private atualizar(estrutura: boolean): void {
    if (estrutura) this.agendadoEstrutura = true;
    if (this.agendado) return;
    this.agendado = true;
    queueMicrotask(() => {
      this.agendado = false;
      const est = this.agendadoEstrutura;
      this.agendadoEstrutura = false;
      try {
        this.desenhar(est);
      } catch (e) {
        console.error('[ui-editor-bloco] falha ao atualizar a tela', e);
      }
    });
  }

  private desenhar(estrutura: boolean): void {
    const r = this.refs;
    const ro = this.somenteLeitura;
    renderizarListas(r, this.modelo);
    const v = this.modelo.validar();
    if (estrutura) {
      renderizarFormulario(r, this.modelo, ro);
      renderizarTeste(r, v.ok ? (v.definicao ?? null) : null, this.valoresTeste);
      if (!this.shadow.activeElement || this.shadow.activeElement !== r.json) r.json.value = JSON.stringify(this.modelo.definicao, null, 2);
    }
    for (const b of [r.subir, r.descer, r.duplicar, r.remover, r.desfazer, r.refazer]) if (ro) b.disabled = true;
    r.aplicarJson.disabled = ro;
    r.json.readOnly = ro;
    r.salvar.disabled = ro || !v.ok;
    r.estado.textContent = v.ok ? 'Definição válida' : `${v.erros.length} problema${v.erros.length === 1 ? '' : 's'}`;
    r.estado.dataset.valida = v.ok ? 'sim' : 'nao';
    renderizarErros(r, v.erros);
    const p = gerarPrevia(this.modelo.definicao, this.valoresTeste);
    desenharPrevia(r.svg, p, this.modelo.selecao.secao === 'elementos' ? String(this.modelo.itemSelecionado()?.id ?? '') : null);
  }

  // ---- eventos ----

  private ligar(): void {
    this.ouvintes.cleanup();
    const r = this.refs;
    this.ouvintes.add<MouseEvent>(r.raiz, 'click', this.aoClicar);
    this.ouvintes.add<Event>(r.raiz, 'input', this.aoEntrada);
    this.ouvintes.add<Event>(r.raiz, 'change', this.aoMudar);
    this.ouvintes.add<KeyboardEvent>(r.raiz, 'keydown', this.aoTecla);
  }

  private aoClicar = (e: MouseEvent): void => {
    try {
      const alvo = (e.target as Element | null)?.closest<HTMLElement>('button');
      if (!alvo || (alvo as HTMLButtonElement).disabled) return;
      const sel = this.modelo.selecao;
      const sec = alvo.dataset.secao;
      if (alvo.getAttribute('role') === 'option' && sec) {
        const i = Number(alvo.dataset.indice);
        if (this.modelo.selecionar(sec as SelecaoEditor['secao'], Number.isInteger(i) ? i : 0)) this.atualizar(true);
        return;
      }
      switch (alvo.dataset.acao) {
        case 'adicionar': {
          const s = sec as SecaoLista;
          if (LISTAS.includes(s)) this.adicionar(s, this.refs.tipos[s].value);
          break;
        }
        case 'desfazer': this.desfazer(); break;
        case 'refazer': this.refazer(); break;
        case 'salvar': this.salvar(); break;
        case 'subir': if (sel.secao !== 'geral') this.mover(sel.secao, sel.indice, -1); break;
        case 'descer': if (sel.secao !== 'geral') this.mover(sel.secao, sel.indice, 1); break;
        case 'duplicar': if (sel.secao !== 'geral') this.duplicar(sel.secao, sel.indice); break;
        case 'remover': if (sel.secao !== 'geral') this.remover(sel.secao, sel.indice); break;
        case 'alternar-json': {
          const aberto = this.refs.painelJson.hidden;
          this.refs.painelJson.hidden = !aberto;
          this.refs.alternarJson.setAttribute('aria-pressed', String(aberto));
          break;
        }
        case 'aplicar-json': if (!this.somenteLeitura) this.aplicarJson(this.refs.json.value); break;
      }
    } catch (erro) {
      console.error('[ui-editor-bloco] falha no clique', erro);
    }
  };

  /** Digitar: grava a cada tecla (sem refazer o formulário, para o foco não sair do campo). Id só vale ao confirmar. */
  private aoEntrada = (e: Event): void => {
    const ctl = e.target as HTMLInputElement | HTMLTextAreaElement | UIListaFlutuante | null;
    if (!ctl) return;
    if (ctl.dataset.parametro !== undefined) return void this.aoValorTeste(ctl);
    if (ctl.dataset.chave === undefined || ctl.dataset.chave === 'id' || ctl.type === 'checkbox' || ctl.tagName === 'UI-LISTA-FLUTUANTE') return;
    this.gravarCampo(ctl, true);
  };

  private aoMudar = (e: Event): void => {
    const ctl = e.target as HTMLInputElement | HTMLTextAreaElement | UIListaFlutuante | null;
    if (!ctl) return;
    if (ctl.dataset.parametro !== undefined) return void this.aoValorTeste(ctl);
    if (ctl.dataset.chave === undefined) return;
    this.gravarCampo(ctl, false);
  };

  private aoValorTeste(ctl: HTMLInputElement | HTMLTextAreaElement | UIListaFlutuante): void {
    const id = ctl.dataset.parametro as string;
    const entrada = ctl as HTMLInputElement;
    if (entrada.type === 'number' && (entrada.value.trim() === '' || !Number.isFinite(Number(entrada.value)))) delete this.valoresTeste[id];
    else this.valoresTeste[id] = entrada.type === 'checkbox' ? entrada.checked : entrada.type === 'number' ? Number(entrada.value) : entrada.value;
    this.atualizar(false);
  }

  private gravarCampo(ctl: HTMLInputElement | HTMLTextAreaElement | UIListaFlutuante, digitando: boolean): void {
    try {
      if (this.somenteLeitura) return;
      const sel = this.modelo.selecao;
      const chave = ctl.dataset.chave as string;
      const item = sel.secao === 'geral' ? this.modelo.definicao : this.modelo.itemSelecionado();
      const campo = camposDe(sel.secao, typeof item?.tipo === 'string' ? item.tipo : undefined).find((c) => c.chave === chave);
      if (!campo) return;
      const bruto = (ctl as HTMLInputElement).type === 'checkbox' ? (ctl as HTMLInputElement).checked : ctl.value;
      const conv = converterCampo(campo, bruto);
      if (!conv.ok) return void marcarErroDeCampo(ctl, conv.erro);
      marcarErroDeCampo(ctl, null);
      if (chave === 'id' && sel.secao !== 'geral' && sel.secao !== 'acoes') {
        if (typeof conv.valor === 'string' && this.modelo.renomear(sel.secao, sel.indice, conv.valor)) {
          this.atualizar(true);
          this.emitirAlterado();
        } else marcarErroDeCampo(ctl, 'id vazio ou já usado');
        return;
      }
      const ok = this.modelo.definirCampo(sel.secao, sel.indice, chave, conv.valor, digitando);
      if (!ok) return;
      // escolher outro tipo de geometria/guia muda a estrutura (campos e listas); digitar não
      this.atualizar(!digitando && (chave === 'tipo' || chave === 'guia'));
      this.emitirAlterado();
    } catch (erro) {
      console.error('[ui-editor-bloco] falha ao gravar o campo', erro);
    }
  }

  private aoTecla = (e: KeyboardEvent): void => {
    try {
      if (e.defaultPrevented) return; // a lista aberta já tratou as setas
      const origem = e.composedPath?.()[0];
      const emCampo = focoEmCampoDeTexto(e);
      const naLista = origem instanceof Element && origem.getAttribute('role') === 'option';
      const cmd = comandoDaTecla(e, { emCampo, naLista, somenteLeitura: this.somenteLeitura });
      if (!cmd) return;
      e.preventDefault();
      if (cmd === 'desfazer') this.desfazer();
      else if (cmd === 'refazer') this.refazer();
      else if (cmd === 'remover') {
        const s = this.modelo.selecao;
        if (s.secao !== 'geral') this.remover(s.secao, s.indice);
      } else this.moverSelecao(cmd === 'proximo' ? 1 : -1);
    } catch (erro) {
      console.error('[ui-editor-bloco] falha no atalho', erro);
    }
  };

  /** Seta cima/baixo na estrutura: percorre Geral + todas as listas em ordem. */
  private moverSelecao(delta: 1 | -1): void {
    const todos: SelecaoEditor[] = [{ secao: 'geral', indice: 0 }];
    for (const s of LISTAS) this.modelo.lista(s).forEach((_, i) => todos.push({ secao: s, indice: i }));
    const atual = this.modelo.selecao;
    const pos = todos.findIndex((t) => t.secao === atual.secao && t.indice === atual.indice);
    const novo = todos[Math.min(todos.length - 1, Math.max(0, pos + delta))];
    if (this.modelo.selecionar(novo.secao, novo.indice)) {
      this.atualizar(true);
      queueMicrotask(() => {
        this.shadow.querySelector<HTMLElement>('[role="option"][aria-selected="true"]')?.focus();
      });
    }
  }
}

definirCustomElement('ui-editor-bloco', UIEditorBloco);
