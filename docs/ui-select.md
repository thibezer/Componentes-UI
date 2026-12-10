# `ui-select` / `ui-lista-flutuante`: contrato do `<select>` nativo

## `<optgroup label="...">`

```html
<ui-select>
  <optgroup label="Frutas"><option value="a">Maçã</option></optgroup>
  <optgroup label="Legumes" disabled><option value="c">Cenoura</option></optgroup>
</ui-select>
```

- Cada item guarda `grupo` (rótulo) e `grupoId` (índice do `<optgroup>`, então dois grupos com o mesmo rótulo seguem distintos). Sem `<optgroup>` ambos ficam ausentes e a lista é plana, como antes.
- O cabeçalho é um `li[role="group"]` com `aria-labelledby` para o rótulo (`::part(grupo)` e `::part(grupo-rotulo)`). A ordem do DOM é preservada.
- O teclado (setas, Home, End, Enter) só para em opções habilitadas; cabeçalhos e itens desabilitados são pulados.
- `optgroup[disabled]` e `option[disabled]` marcam o item `desabilitado` (`aria-disabled`, sem clique e sem foco).
- O rótulo do grupo entra por `textContent` (nunca vira marcação).

## Valor inicial

Sem `selected`, sem atributo `value` e sem `texto-padrao`/`placeholder`, vale a **1ª opção habilitada**, como no `<select>` nativo. Precedência: `value` no host > `option[selected]` > 1ª opção. Com `texto-padrao`/`placeholder` o valor começa `''` e o texto aparece (uso de placeholder). Uma `<option value="">` explícita é uma opção normal.

- O valor inicial **não** dispara `input`, `change` nem `ui-selecionar`.
- Vale também para opções que chegam depois e para `.itens = [...]`.
- `form.reset()` volta a essa opção inicial.
- Mudança de comportamento: um `ui-select` `obrigatorio` sem `texto-padrao` já nasce válido (como `<select required>` sem opção vazia). Para exigir escolha, use `texto-padrao`.
