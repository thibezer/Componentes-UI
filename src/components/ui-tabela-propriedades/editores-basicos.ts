import { ItemPropriedade, ContextoEditorPropriedade, TEXTOS_PADRAO, TextosPropriedades, ValorPropriedade } from './tipos';
import { avaliarExpressaoMatematica } from './avaliador-expressao';
import { anexarAutocompleteFuncoes } from './editores-autocomplete';
import { marcarSelectMisto, registrarAtualizadorEditor, sincronizarSelect } from './propriedades-dom-utils';
import { isValorMisto, textoMistoDe, TEXTO_MISTO_PADRAO } from './propriedades-valor-misto';

export function obterCasasDecimais(prop: ItemPropriedade): number | undefined {
  if (typeof prop.casasDecimais === 'number' && prop.casasDecimais >= 0) return prop.casasDecimais;
  if (typeof prop.precisao === 'number' && prop.precisao >= 0) return prop.precisao;
  return undefined;
}

export function obterPassoNumerico(prop: ItemPropriedade, casas?: number): number {
  if (typeof prop.passo === 'number' && prop.passo > 0) return prop.passo;
  if (typeof prop.step === 'number' && prop.step > 0) return prop.step;
  return casas !== undefined ? Math.pow(10, -casas) : 1;
}

export function aplicarLimitesNumericos(valor: number, prop: ItemPropriedade): number {
  let res = valor;
  if (typeof prop.min === 'number' && Number.isFinite(prop.min)) {
    res = Math.max(prop.min, res);
  }
  if (typeof prop.max === 'number' && Number.isFinite(prop.max)) {
    res = Math.min(prop.max, res);
  }
  return res;
}

/**
 * Texto digitado num campo numérico → número final, ou `null` se inválido. Aceita a unidade
 * da propriedade no fim ("25 mm", "90°"), aplica min/max e as casas decimais e remove o ruído
 * de ponto flutuante (0.1 + 0.2 = 0.3).
 */
export function interpretarEntradaNumerica(texto: string, prop: ItemPropriedade): number | null {
  if (typeof texto !== 'string') return null;
  let s = texto.trim();
  const unidade = typeof prop.unidade === 'string' ? prop.unidade.trim() : '';
  if (unidade && s.length > unidade.length && s.toLowerCase().endsWith(unidade.toLowerCase())) {
    s = s.slice(0, s.length - unidade.length).trim();
  }
  if (!s) return null;
  const calculado = avaliarExpressaoMatematica(s);
  if (calculado === null || !Number.isFinite(calculado)) return null;
  const casas = obterCasasDecimais(prop);
  const limitado = aplicarLimitesNumericos(calculado, prop);
  return casas !== undefined ? Number(limitado.toFixed(casas)) : Number(limitado.toPrecision(15));
}

/** Campo de texto no estado misto: vazio, com "Varia" no placeholder (some ao digitar). */
function aplicarMistoNoInput(input: HTMLInputElement, prop: ItemPropriedade, misto: boolean, texto: string): void {
  input.classList.toggle('ui-prop__editor--misto', misto);
  if (misto) input.placeholder = texto;
  else if (prop.placeholder) input.placeholder = prop.placeholder;
  else input.removeAttribute('placeholder');
}

export function criarEditorReadonly(
  valorAtual: ValorPropriedade,
  obterTextoMisto?: () => string,
  prop?: ItemPropriedade,
  obterTexto?: (chave: keyof TextosPropriedades) => string
): HTMLElement {
  const span = document.createElement('span');
  const casas = prop ? obterCasasDecimais(prop) : undefined;

  const atualizar = (valor: ValorPropriedade) => {
    if (isValorMisto(valor)) {
      span.className = 'ui-prop__valor-readonly ui-prop__editor--misto';
      span.textContent = obterTextoMisto ? textoMistoDe({ obterTextoMisto }) : TEXTO_MISTO_PADRAO;
      return;
    }
    if (valor === undefined || valor === null) {
      span.className = 'ui-prop__valor-readonly';
      span.textContent = '—';
      return;
    }
    if (prop?.tipo === 'booleano' && typeof valor === 'boolean') {
      span.className = 'ui-prop__valor-readonly';
      span.textContent = valor ? (obterTexto?.('sim') || TEXTOS_PADRAO.sim) : (obterTexto?.('nao') || TEXTOS_PADRAO.nao);
      return;
    }
    if (prop?.opcoes && prop.opcoes.length > 0) {
      const op = prop.opcoes.find(o => o && String(o.id) === String(valor));
      if (op) {
        span.className = 'ui-prop__valor-readonly';
        span.textContent = op.rotulo;
        return;
      }
    }
    const isNumero = typeof valor === 'number' || (typeof valor === 'string' && /^-?\d+(\.\d+)?$/.test(valor.trim()));
    span.className = `ui-prop__valor-readonly ${isNumero ? 'ui-prop__valor-readonly--numero' : ''}`.trim();
    if (isNumero && casas !== undefined) {
      const n = Number(valor);
      span.textContent = Number.isFinite(n) ? n.toFixed(casas) : String(valor);
    } else {
      span.textContent = String(valor);
    }
  };
  atualizar(valorAtual);
  registrarAtualizadorEditor(span, atualizar);
  return span;
}

export function criarEditorBooleano(
  categoriaId: string,
  prop: ItemPropriedade,
  valorAtual: ValorPropriedade,
  ctx: ContextoEditorPropriedade
): HTMLElement {
  const container = document.createElement('label');
  container.className = 'ui-prop__editor-booleano';
  // Checkbox customizado: precisa de papel, foco e teclado próprios
  container.setAttribute('role', 'checkbox');
  container.tabIndex = 0;
  container.setAttribute('aria-label', String(prop.rotulo ?? prop.id));

  const customCheck = document.createElement('div');
  customCheck.className = 'ui-prop__checkbox-custom';

  const rotulo = document.createElement('span');
  rotulo.className = 'ui-prop__booleano-rotulo';

  const atualizar = (valor: ValorPropriedade) => {
    const misto = isValorMisto(valor);
    const marcado = !misto && Boolean(valor);
    container.classList.toggle('ui-prop__editor--misto', misto);
    customCheck.classList.toggle('ui-prop__checkbox-custom--marcado', marcado);
    customCheck.classList.toggle('ui-prop__checkbox-custom--misto', misto);
    customCheck.textContent = misto ? '–' : marcado ? '✓' : '';
    rotulo.textContent = misto
      ? textoMistoDe(ctx)
      : marcado ? (ctx.obterTexto?.('sim') || TEXTOS_PADRAO.sim) : (ctx.obterTexto?.('nao') || TEXTOS_PADRAO.nao);
    container.setAttribute('aria-checked', misto ? 'mixed' : String(marcado));
  };
  atualizar(valorAtual);
  registrarAtualizadorEditor(container, atualizar);

  container.appendChild(customCheck);
  container.appendChild(rotulo);

  const alternar = () => {
    // Do estado misto, o primeiro clique marca todos (como o checkbox indeterminado nativo)
    const atual = ctx.obterValorAtual(prop.id);
    const novoValor = isValorMisto(atual) ? true : !Boolean(atual);
    ctx.registrarAlteracao(categoriaId, prop.id, novoValor);
    atualizar(novoValor);
  };

  container.addEventListener('click', (e) => {
    e.preventDefault();
    alternar();
  });

  container.addEventListener('keydown', (e) => {
    if (e.key === ' ') {
      e.preventDefault();
      alternar();
    } else if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      if (e.shiftKey && ctx.focarEditorAnterior) ctx.focarEditorAnterior(container);
      else ctx.focarProximoEditor(container);
    }
  });

  return container;
}

export function criarEditorSelecao(
  categoriaId: string,
  prop: ItemPropriedade,
  valorAtual: ValorPropriedade,
  ctx: ContextoEditorPropriedade
): HTMLElement {
  const select = document.createElement('select');
  select.className = 'ui-prop__editor-select';
  select.setAttribute('aria-label', String(prop.rotulo ?? prop.id));

  (Array.isArray(prop.opcoes) ? prop.opcoes : []).forEach(op => {
    if (!op || typeof op !== 'object') return;
    const opt = document.createElement('option');
    opt.value = String(op.id);
    opt.textContent = String(op.rotulo ?? op.id);
    select.appendChild(opt);
  });

  const atualizar = (valor: ValorPropriedade) => {
    select.classList.toggle('ui-prop__editor--misto', isValorMisto(valor));
    if (isValorMisto(valor)) marcarSelectMisto(select, textoMistoDe(ctx));
    else sincronizarSelect(select, valor);
  };
  atualizar(valorAtual);
  registrarAtualizadorEditor(select, atualizar);

  select.addEventListener('change', () => {
    // Devolve o id no tipo original da opção (número continua número)
    const opcao = (prop.opcoes || []).find(op => op && String(op.id) === select.value);
    ctx.registrarAlteracao(categoriaId, prop.id, opcao ? opcao.id : select.value);
    atualizar(ctx.obterValorAtual(prop.id));
  });

  select.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey) {
      if (e.shiftKey && ctx.focarEditorAnterior) ctx.focarEditorAnterior(select);
      else ctx.focarProximoEditor(select);
    }
  });

  return select;
}

export function criarEditorAcao(
  categoriaId: string,
  prop: ItemPropriedade,
  ctx: ContextoEditorPropriedade
): HTMLElement {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'ui-prop__btn-acao-inline';
  btn.textContent = prop.rotuloAcao || ctx.obterTexto?.('editarAcao') || TEXTOS_PADRAO.editarAcao;

  // Botão nativo já dispara click com Enter/Espaço; não repetir no keydown
  btn.addEventListener('click', () => {
    if (typeof prop.onClickAcao === 'function') {
      prop.onClickAcao(prop);
    }
    ctx.despacharEventoAcao(prop, categoriaId);
  });

  return btn;
}

export function criarEditorNumero(
  categoriaId: string,
  prop: ItemPropriedade,
  valorAtual: ValorPropriedade,
  ctx: ContextoEditorPropriedade
): HTMLElement {
  const input = document.createElement('input');
  input.type = 'text';
  input.inputMode = 'decimal';
  input.autocomplete = 'off';
  input.spellcheck = false;
  input.className = 'ui-prop__editor-input ui-prop__editor-input--numero';
  input.setAttribute('aria-label', String(prop.rotulo ?? prop.id));
  if (prop.placeholder) input.placeholder = prop.placeholder;

  const casas = obterCasasDecimais(prop);

  const formatarValor = (val: ValorPropriedade) => {
    if (val === undefined || val === null || val === '' || isValorMisto(val)) return '';
    const n = Number(val);
    if (isNaN(n)) return String(val);
    if (casas !== undefined) {
      return n.toFixed(casas);
    }
    return String(n);
  };

  const atualizar = (valor: ValorPropriedade) => {
    input.value = formatarValor(valor);
    aplicarMistoNoInput(input, prop, isValorMisto(valor), textoMistoDe(ctx));
  };
  atualizar(valorAtual);
  registrarAtualizadorEditor(input, atualizar);

  /** Prévia visível do resultado ("= 15") ao lado do campo, criada sob demanda. */
  let previa: HTMLSpanElement | null = null;
  const esconderPrevia = () => {
    input.classList.remove('ui-prop__editor-input--calculando');
    input.title = '';
    if (previa) previa.hidden = true;
  };
  const mostrarPrevia = (texto: string) => {
    if (!previa) {
      if (!input.parentElement) return;
      previa = document.createElement('span');
      previa.className = 'ui-prop__previa-calculo';
      previa.setAttribute('aria-hidden', 'true');
      input.parentElement.appendChild(previa);
    }
    previa.textContent = texto;
    previa.hidden = false;
  };

  const guia = anexarAutocompleteFuncoes(input);

  input.addEventListener('focus', () => {
    input.classList.remove('ui-prop__editor-input--invalido');
    input.select();
  });
  input.addEventListener('animationend', () => input.classList.remove('ui-prop__editor-input--invalido'));

  input.addEventListener('input', () => {
    input.classList.remove('ui-prop__editor-input--invalido');
    const val = input.value.trim();
    const ehNumeroSimples = /^[+-]?[0-9]*[.,]?[0-9]*$/.test(val);
    const contemOperadores = !ehNumeroSimples && (val.startsWith('=') || /[\+\-\*\/\^\%\(\);]|^[a-zA-Z_π]/.test(val));
    input.classList.toggle('ui-prop__editor-input--calculando', contemOperadores);
    if (contemOperadores) {
      const resultado = interpretarEntradaNumerica(val, prop);
      const texto = resultado !== null ? `= ${formatarValor(resultado)}` : '= ?';
      input.title = resultado !== null ? texto : '';
      mostrarPrevia(texto);
    } else {
      esconderPrevia();
    }
  });

  const commitNumero = () => {
    esconderPrevia();
    const raw = input.value.trim();
    const vAtual = ctx.obterValorAtual(prop.id);
    // Texto igual ao exibido: nada foi digitado. Sem isto, só passar pelo campo arredondaria
    // o valor às casas decimais ou trocaria "10" (texto) por 10 (número).
    if (raw === formatarValor(vAtual)) return;
    if (raw === '') {
      // Sair de "Varia" sem digitar mantém o valor de cada objeto
      if (isValorMisto(vAtual)) return;
      // O gerenciador ignora valor igual: change + blur não registram null duas vezes
      ctx.registrarAlteracao(categoriaId, prop.id, null);
      return;
    }

    const finalVal = interpretarEntradaNumerica(raw, prop);
    if (finalVal !== null) {
      ctx.registrarAlteracao(categoriaId, prop.id, finalVal);
      atualizar(ctx.obterValorAtual(prop.id));
    } else {
      // Expressão inválida: volta ao valor e o campo pisca (some ao digitar de novo)
      atualizar(vAtual);
      input.classList.add('ui-prop__editor-input--invalido');
    }
  };

  input.addEventListener('change', commitNumero);
  input.addEventListener('blur', commitNumero);

  input.addEventListener('keydown', (e) => {
    // Com o guia de funções aberto, setas/Enter/Tab/Esc pertencem à lista
    if (guia.tratarTecla(e)) return;
    if (e.key === 'Enter') {
      commitNumero();
      if (e.ctrlKey || e.metaKey) return;
      if (e.shiftKey && ctx.focarEditorAnterior) ctx.focarEditorAnterior(input);
      else ctx.focarProximoEditor(input);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      esconderPrevia();
      atualizar(ctx.obterValorAtual(prop.id));
      input.blur();
    } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      esconderPrevia();
      // Expressão em edição ("10+5") é resolvida antes de incrementar
      const avaliado = interpretarEntradaNumerica(input.value, prop);
      const vAtual = ctx.obterValorAtual(prop.id);
      // "Varia" não tem valor de partida: só incrementa o que o usuário já digitou
      if (avaliado === null && isValorMisto(vAtual)) return;
      const atual = avaliado ?? (Number(vAtual) || 0);
      let passo = obterPassoNumerico(prop, casas);
      if (e.shiftKey) passo *= 10;
      else if (e.altKey && casas === undefined) passo *= 0.1;

      let novo = e.key === 'ArrowUp' ? atual + passo : atual - passo;
      novo = aplicarLimitesNumericos(novo, prop);
      if (casas !== undefined) {
        novo = Number(novo.toFixed(casas));
      } else {
        novo = Number(novo.toPrecision(15));
      }

      ctx.registrarAlteracao(categoriaId, prop.id, novo);
      atualizar(novo);
    }
  });

  return input;
}

export function criarEditorTexto(
  categoriaId: string,
  prop: ItemPropriedade,
  valorAtual: ValorPropriedade,
  ctx: ContextoEditorPropriedade
): HTMLElement {
  const input = document.createElement('input');
  input.type = 'text';
  input.className = 'ui-prop__editor-input';
  input.setAttribute('aria-label', String(prop.rotulo ?? prop.id));
  if (prop.placeholder) input.placeholder = prop.placeholder;
  const atualizar = (valor: ValorPropriedade) => {
    const misto = isValorMisto(valor);
    input.value = misto || valor == null ? '' : String(valor);
    aplicarMistoNoInput(input, prop, misto, textoMistoDe(ctx));
  };
  atualizar(valorAtual);
  registrarAtualizadorEditor(input, atualizar);

  input.addEventListener('focus', () => {
    input.select();
  });

  const commitTexto = () => {
    const vAtual = ctx.obterValorAtual(prop.id);
    // Campo vazio a partir de null/undefined ou "Varia" não altera o valor original nem suja o painel
    if (input.value === '' && (vAtual == null || isValorMisto(vAtual))) return;
    ctx.registrarAlteracao(categoriaId, prop.id, input.value);
    atualizar(ctx.obterValorAtual(prop.id));
  };

  input.addEventListener('change', commitTexto);
  input.addEventListener('blur', commitTexto);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      commitTexto();
      if (e.ctrlKey || e.metaKey) return;
      if (e.shiftKey && ctx.focarEditorAnterior) ctx.focarEditorAnterior(input);
      else ctx.focarProximoEditor(input);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      atualizar(ctx.obterValorAtual(prop.id));
      input.blur();
    }
  });

  return input;
}
