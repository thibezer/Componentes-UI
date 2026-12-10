# `<ui-campo-texto>` / `<ui-input>`

Campo de texto de uma linha, form-associated (FACE). Compartilha a base `src/core/campo-texto-base.ts` com `<ui-area-texto>`.

## Arquivos

| Arquivo | Papel |
| :-- | :-- |
| `ui-campo-texto.ts` | Casca do Custom Element: tipo, senha, ícones, Enter que envia o formulário |
| `campo-texto-template.ts` | Template, CSS e `ATRIBUTOS_OBSERVADOS_CAMPO_TEXTO` |
| `campo-texto-estados.ts` | Rótulo (fixo/flutuante) + placeholder e ícone de senha |
| `campo-texto-senha.ts` | Ícone padrão (olho SVG) e troca dos emojis 👁️/🙈 |
| `ui-campo-texto.css` | Estilos baseados em `src/tokens/` |
| `src/core/campo-texto-base.ts` | Valor, API nativa, eventos, validação, erro/ajuda acessíveis |
| `src/core/campo-feedback.ts` | Erro e ajuda no rodapé (texto puro) |

## Atributos

`label`, `placeholder`, `value` (valor inicial), `name`, `tipo`/`type`, `obrigatorio`/`required`, `minlength`, `maxlength`, `pattern`, `min`, `max`, `step`, `disabled`, `readonly`, `helper-text`, `erro`, `mensagem-erro`, `mensagem-validacao`, `mostrar-validacao`, `label-flutuante`, `alternar-senha`, `variante="linha"`, `tamanho`/`altura`/`densidade`, `autocomplete`, `inputmode`, `enterkeyhint`, `spellcheck`, `autocapitalize`.

## Propriedades e métodos

`value`, `defaultValue`, `name`, `type`, `placeholder`, `readOnly`, `disabled`, `required`, `minLength`, `maxLength`, `pattern`, `autocomplete`, `valueAsNumber`, `labels`, `form`, `validity`, `validationMessage`, `focus()`, `blur()`, `select()`, `setSelectionRange()`, `selectionStart`, `selectionEnd`, `checkValidity()`, `reportValidity()`, `setCustomValidity()`, `alternarVisibilidadeSenha()`.

## Eventos

`ui-input` e `ui-change` (`detail: { value }`), `input` e `change` nativos reemitidos no host, `ui-toggle-senha` (`detail: { visivel }`).

## Partes (`::part`)

`rotulo`, `campo`, `input`, `icone`, `icone-esquerda`, `icone-direita`, `ajuda`.

## Acessibilidade

- O erro é anunciado por uma região `role="status"` própria; o `⚠️` é decorativo.
- Sem `label`, o nome vem de `aria-label`, `<label for>` ou `<label>` envolvente.
- Limitação: `aria-describedby` do host não atravessa o Shadow DOM; use `helper-text`.
- Alto contraste (`forced-colors`) e `prefers-reduced-motion` respeitados.
