# Princípios de UI Design & Espaçamento

Documento vivo de referência com princípios, proporções e métricas extraídos de lâminas visuais de UI/UX.

---

## Síntese Transversal (Regras que se repetem)

1. **Grid de 8px com base em 4px:** Espaçamentos estruturais e dimensões de contêineres seguem múltiplos de `8px` (`8, 16, 24, 32, 40, 48, 56`) ou `4px` (`4, 12, 20, 36, 44`), reservando `2px` apenas para micro-ajustes ópticos (ex.: `6px` de gap em botão pequeno, `14px`/`18px` de fonte).
2. **Lei da Proximidade como separador (sem excesso de divisórias):** Itens do mesmo grupo ficam próximos (`4px`–`16px`), enquanto grupos ou seções distintas recebem respiro maior (`24px`–`48px`).
3. **Padding horizontal > Padding vertical em controles:** Botões e barras crescem mais nas laterais do que na altura (`24px`/`8px`, `32px` lateral em botões), evitando rótulos espremidos.
4. **Ícones ligeiramente maiores que o texto:** Em botões e campos, o ícone costuma ser `2px` a `8px` maior que o `font-size` (`16/14`, `20/16`, `24/18`, `24/16`) para equilibrar o peso óptico.
5. **Áreas de toque e clique confortáveis:** Controles interativos mobile miram `48px` de altura (ou `56px` em CTAs grandes); itens de navegação/ação desktop ficam entre `36px` e `40px`.
6. **Dimensionamento orientado a conteúdo (*Auto Layout*):** Contêineres devem se adaptar ao conteúdo usando direção, alinhamento, padding e gap em vez de dimensões fixas rígidas.
7. **Cor guia a atenção, não decora:** Use apenas uma cor de destaque (*accent*) para a ação principal (deixando o resto neutro), mantenha significados fixos (vermelho = perigo/erro), use tons suaves (*tints*) em áreas grandes e garanta contraste alto também dentro de botões coloridos.
8. **Nunca depender só de cor ou abreviação ambígua:** Erros precisam de texto explicativo, links precisam de cor + sublinhado, modais destrutivos precisam de verbos explícitos (`Yes, Delete!` / `No, keep it.`), e ícones de métricas ganham rótulos claros (`2 beds`, `1 bath`).
9. **Hierarquia tipográfica coerente e leitura à esquerda:** Escala consistente (`Headline > Subheadline ≥ Body`), corpo legível (`14px+`), sem texto de botão maior que o subtítulo/hierarquia, evitando parágrafos centralizados e `CAIXA ALTA` excessiva.
10. **Estabilidade dimensional entre estados (Zero Layout Shift):** Inputs e controles devem preservar a mesma altura total entre estados (ex.: placeholder vs. preenchido com *floating label* mantendo `52px`), evitando saltos no layout ao interagir.

---

## 1. Round Buttons (Botões em formato pílula)

*Referência visual: `@its.dezinX` — Round buttons*

### Métricas observadas

| Variante | Altura | Padding horizontal | Gap (ícone ↔ texto) | Ícone | Fonte |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **Small** | `36px` | `12px` | `6px` | `16px` | `14px` |
| **Medium** | `40px` | `16px` | `8px` | `20px` | `16px` |
| **Large** | `56px` | `20px` | `8px` | `24px` | `18px` |

### Princípios extraídos

- **Escala harmônica acoplada:** Todos os parâmetros internos (altura, padding, ícone, fonte e gap) crescem juntos; não se altera só a altura ou só a fonte.
- **Progressão linear previsível:** Fonte sobe de `2px` em `2px` (`14 → 16 → 18`), enquanto ícone (`16 → 20 → 24`) e padding horizontal (`12 → 16 → 20`) sobem de `4px` em `4px`.
- **Compensação óptica das pontas arredondadas:** Em botões pílula (`border-radius: 9999px`), a curvatura consome espaço visual nas extremidades; por isso o padding horizontal (`12px`–`20px`) precisa ser generoso e simétrico.
- **Agrupamento interno:** O `gap` entre ícone e rótulo (`6px`–`8px`) é ~`2×` a `2,5×` menor que o `padding-inline`, unindo símbolo e texto como uma única unidade.
- **Alinhamento centralizado:** Ícone e texto compartilham o mesmo eixo horizontal central (`align-items: center`), não a linha de base.

---

## 2. Padding Horizontal em Botões (*Submit*)

*Referência visual: Comparação ✗ `14px` vs ✓ `32px`*

### Métricas observadas

- **Evitar (✗):** Padding horizontal de `14px` em ambos os lados.
- **Recomendado (✓):** Padding horizontal de `32px` em ambos os lados.

### Princípios extraídos

- **Respiro lateral generoso:** Rótulos curtos (como *Submit*) ficam visualmente apertados quando o padding lateral é estreito (`14px`). Ampliar para `32px` cria equilíbrio visual e reforça a percepção de área clicável.
- **Alinhamento à escala de 8px:** `32px` (`4 × 8px`) substitui o valor arbitrário `14px`, mantendo simetria e consistência com o sistema de espaçamento.

---

## 3. Hierarquia de Espaçamento em Cabeçalho de Card & Filtros

*Referência visual: `Zee (@zeeuiux)` — Dashboard header card*

### Métricas observadas

| Relação entre elementos | Eixo | Espaçamento |
| :--- | :---: | :---: |
| `← Back` → Título (`Welcome back, Zee`) | Vertical | `20px` |
| Título → Subtítulo (`Your current sales summary...`) | Vertical | `16px` |
| Subtítulo → Controle segmentado (`12m \| 30d \| 7d \| 24h`) | Vertical | `24px` |
| Controle segmentado → Barra de ações (`Select dates`, `Filters`, busca) | Vertical | `16px` |
| Entre botões na barra de ações (`Select dates` ↔ `Filters` ↔ `🔍`) | Horizontal | `12px` |

### Princípios extraídos

- **Separação por função sem bordas extras:**
  - `20px` distancia a navegação de saída (`← Back`) do título principal para que não pareçam o mesmo bloco.
  - `16px` mantém título e subtítulo coesos como cabeçalho textual.
  - `24px` marca a transição clara entre bloco informacional (texto) e bloco interativo (controles).
  - `16px` agrupa os dois níveis de filtragem (período + filtros/busca) em uma mesma zona funcional.
- **Gap uniforme em barras de ação:** Controles irmãos lado a lado usam espaçamento horizontal compacto e idêntico (`12px`).

---

## 4. Auto Layout & Estrutura de Fluxo

*Referência visual: `learning.atheros.ai` — #4 Auto layout*

### Métricas observadas (exemplo ilustrativo do painel)

- **Direção de fluxo (*Sorting direction*):** Vertical, Horizontal ou Wrap.
- **Alinhamento do conteúdo (*Content alignment*):** Matriz 3×3 (ex.: centralizado).
- **Padding horizontal:** `24`
- **Padding vertical:** `8`
- **Espaçamento entre itens (*gap*):** `16`

### Princípios extraídos

- **Layout adaptativo ao conteúdo:** Botões e componentes compostos não devem depender de tamanhos fixos; o contêiner deve crescer ou encolher automaticamente conforme o texto, idioma ou presença de ícones.
- **Proporção retangular por padding assimétrico entre eixos:** Em botões e faixas horizontais, o padding horizontal (`24`) tende a ser significativamente maior que o vertical (`8` — proporção `3:1` no exemplo), enquanto o `gap` interno (`16`) organiza os elementos filhos ao longo do eixo principal.

---

## 5. Desktop Sidebar (Expandida e Recolhida)

*Referência visual: `Jan Mráz (@janm_ux)` / `learning.atheros.ai` — Ultimate Spacing Cheat Sheet*

### Métricas observadas

- **Larguras da sidebar:**
  - Expandida: `240px`
  - Recolhida (*icon rail*): `80px`
- **Alturas de elementos:**
  - Campo de busca / Cabeçalho logo / Botão CTA interno (`Upgrade plan`): `32px`
  - Rótulos de seção (`Main`, `Communication`): `16px`
  - Itens de navegação (`Home`, `Orders`, etc.), utilitários (`Settings`, `Help`) e bloco de perfil: `40px`
  - Card informativo (`Used capacity`): `208px` de altura total (anel de progresso `56px`)
- **Espaçamentos verticais (4 níveis de hierarquia):**
  - **Entre itens irmãos no mesmo grupo:** `4px`
  - **Interno fino / separação local:** `8px` (ícone ↔ texto e subtítulo interno), `12px` (anel ↔ título), `16px` (logo ↔ busca, título ↔ parágrafo, parágrafo ↔ botão CTA, espaçamentos do rodapé)
  - **Entre grupos de navegação:** `24px` (ex.: fim de `Main` → título `Communication`; também padding interno do card `Used capacity`)
  - **Entre busca e navegação:** `32px`
  - **Entre blocos funcionais distintos:** `48px` (isolando o card `Used capacity` acima e abaixo)
  - **Margens extremas (topo / base da janela):** `44px`

### Princípios extraídos

- **Paridade entre estado expandido (`240px`) e recolhido (`80px`):** A coluna recolhida preserva exatamente a mesma cadência vertical da expandida e compensa a ausência de texto exibindo *tooltips* ao lado do item ativo/focado.
- **Escala de proximidade em 4 degraus (`4px → 16px → 24px/32px → 48px`):** Quanto mais fraco o vínculo semântico entre dois elementos, maior o espaço entre eles.
- **Alvos consistentes por papel:** Itens clicáveis de navegação têm altura uniforme (`40px`), enquanto entradas compactas e CTAs secundários dentro de cards usam `32px`.

---

## 6. Grid de 8 Pontos (*8-Point Grid*) em Fluxo de Checkout

*Referência visual: Grid 8 point — Checkout*

### Métricas observadas

- **Escala de tokens usada na tela:** `16`, `24`, `32`, `40` (todos múltiplos de `8px`).
- **Raio do contêiner externo:** `52` (`52px`).
- **Aplicação dos espaçamentos:**
  - Margens externas do card (topo, esquerda, direita, base): `24px`
  - Entre opções irmãs lado a lado (`Apple Pay` ↔ `Paypal` ↔ `CARD`): `16px`
  - Entre título de seção (`Choose payment method`) e opções, e entre opções e bloco seguinte (`Promo code`): `24px`
  - Entre título principal (`Checkout`) e subtítulo/seção, e ao redor da linha de resumo (`Total / $410`): `32px`
  - Entre o resumo (`Total`) e o botão principal (`Confirm payment`): `40px`

### Princípios extraídos

- **Vocabulário enxuto de tokens:** Uma tela inteira de fluxo transacional funciona com apenas 4 degraus (`16, 24, 32, 40`), eliminando números arbitrários.
- **Ênfase por isolamento no CTA final:** O maior respiro vertical da tela (`40px`) fica imediatamente antes do botão `Confirm payment`, destacando a ação irreversível/principal e reduzindo toques acidentais.

---

## 7. Search Bar Mobile (*360×640px*)

*Referência visual: `@its.dezinx` — Search bar size (guide for beginners)*

### Métricas observadas

- **Largura de tela de referência:** `360×640px` (com margens laterais de conteúdo de `24px`).
- **Altura / Área de toque da barra de busca:** `48px` (`Touch area - 48px`).
- **Elementos internos da barra:**
  - Padding externo da linha de toque (topo e base): `4px`
  - Padding horizontal nas pontas da barra: `8px` (esquerda da lupa e direita do avatar)
  - Ícone de lupa: `24px`
  - Espaço entre lupa e texto: `4px`
  - Texto placeholder (`Search for apps &...`): `Font - 16px`
  - Ícone de microfone: `24px`
  - Avatar de perfil: `32px`

### Princípios extraídos

- **Área de toque mínima em mobile (`48px`):** A barra ocupa `48px` de altura total para garantir interação confortável com o polegar.
- **Tipografia legível (`16px`):** Garante leitura rápida em telas pequenas e evita *zoom* automático em navegadores móveis ao focar o campo.
- **Economia horizontal em telas estreitas (`360px`):** Paddings laterais internos enxutos (`8px`) e `4px` entre ícone e texto maximizam o espaço útil para digitação sem sacrificar a distinção entre lupa (`24px`), microfone (`24px`) e avatar (`32px`).
- **Hierarquia de tamanho entre ícones e avatar:** Ícones monocromáticos ficam em `24px`, enquanto o avatar circular sobe para `32px` para manter nitidez facial dentro dos `48px` de altura.

---

## 8. Delete Modal — Clareza em Ações Destrutivas

*Referência visual: `UXRishi` — Delete Modal*

### Comparação observada

| Aspecto | ✗ Evitar | ✓ Recomendado |
| :--- | :--- | :--- |
| **Botão cancelar** | `No` | `No, keep it.` |
| **Botão confirmar** | `Yes` | `Yes, Delete!` |

### Princípios extraídos

- **Rótulos explícitos orientados à consequência:** Em modais de confirmação crítica (como excluir conta), respostas genéricas (`Yes` / `No`) geram dúvida ou cliques automáticos errados (*"Not Clear Message can make user confuse"*).
- **Verbos que espelham a ação real:** O botão deve declarar exatamente o que vai acontecer (`No, keep it.` preserva o item; `Yes, Delete!` executa a exclusão), combinando cor de alerta (vermelho) com texto inequívoco.

---

## 9. Do's and Don'ts of Color in UI

*Referência visual: `perspecto.io` — COLOR CHEAT SHEET: "Color should guide the eye, not decorate. 6 rules for UI color."*

### As 6 regras observadas

1. **Accent color (*One accent for actions. The rest neutral.*):**
   - **✗:** Três botões vizinhos em cores vibrantes diferentes (`Save` azul, `Share` verde, `Export` laranja) competindo pela atenção.
   - **✓:** Botões secundários neutros (`Save`, `Share`) e apenas **uma cor de destaque** na ação principal (`Export`).
2. **Errors (*Never rely on color alone. Add words.*):**
   - **✗:** Campo inválido apenas com borda vermelha.
   - **✓:** Borda vermelha + ícone de erro + mensagem instrutiva logo abaixo (*"Add the end, like .com"*), garantindo acessibilidade (inclusive para daltonismo) e orientação acionável.
3. **Meaning (*Keep meanings steady: red means danger.*):**
   - **✗:** Inverter semântica de cores (`Keep` vermelho e `Delete` verde).
   - **✓:** Manter convenção estável: opção segura neutra (`Keep`) e ação destrutiva em vermelho (`Delete`).
4. **Text on color (*Check contrast on colored buttons too.*):**
   - **✗:** Texto branco sobre botão amarelo (`1.6:1 contrast` — ilegível).
   - **✓:** Texto escuro sobre botão amarelo (`10.7:1 contrast` — alta legibilidade).
5. **Saturation (*Tint big areas. Strong color for details.*):**
   - **✗:** Preencher um card inteiro com azul altamente saturado e texto branco (*"Bright blue behind every line tires the eye"*).
   - **✓:** Usar fundo suave/dessaturado (*soft tint*) com texto escuro e reservar cores fortes apenas para detalhes pontuais.
6. **Links (*Links need color and an underline.*):**
   - **✗:** Link inline indistinguível do restante do parágrafo.
   - **✓:** Link destacado com **cor + sublinhado**, sinalizando interatividade sem depender só da cor.

---

## 10. Bad vs Good Typography

*Referência visual: `uxdam_` — Bad vs Good Typography*

### Métricas comparadas

| Elemento no card | ✗ Bad | ✓ Good |
| :--- | :---: | :---: |
| **Headline** | `26px` | `24px` |
| **Subheadline** | `11px` | `16px` |
| **Body (parágrafo)** | `12px` | `14px` |
| **Texto dos botões** | `18px` | `16px` |

### Princípios extraídos

- **Definir hierarquia clara (*Set a Clear Font Hierarchy*):** O tamanho precisa seguir a importância estrutural (`Headline 24px > Subheadline 16px > Body 14px`). No exemplo ruim, o subheadline (`11px`) era menor que o próprio corpo (`12px`).
- **Equilibrar texto de botão (*Balance Button Text*):** Rótulos de botões (`16px`) ficam alinhados ao nível do subheadline/corpo, sem ficarem desproporcionalmente maiores que o conteúdo do card (`18px` no exemplo ruim).
- **Garantir legibilidade (*Keep It Readable*):** Evitar corpo de texto muito pequeno (`11px`–`12px`); `14px` para parágrafos e `16px` para subtítulos/botões oferece leitura confortável.
- **Escala consistente (*Use Consistent Scaling*):** Progressão suave entre os níveis (`14px → 16px → 24px`) em vez de saltos erráticos (`26px → 11px → 12px → 18px`).

---

## 11. Estudo de Caso: Refinamento Visual em Card Mobile (*Mountain retreat*)

*Referência visual: `Practical UI` (`practical-ui.com`) — "16 little UI design rules that make a big impact"*

### Melhorias aplicadas do exemplo ✗ para o ✓

1. **Contraste sobre fotos com *scrim* escuro:** Adiciona gradiente escuro no topo da imagem para que o ícone branco `←` fique legível sobre áreas claras/nuvens.
2. **Badge de imagem legível (`1/8`):** Troca o selo translúcido claro sobre a neve por fundo escuro sólido com texto branco de alto contraste.
3. **Tipografia limpa e *Sentence Case*:** Substitui título serifado azul e localização em `CAIXA ALTA` (`SNOWY PEAKS, NSW, AUSTRALIA`) por tipografia sem-serifa escura e capitalização natural (`Snowy Peaks, NSW, Australia`).
4. **Cor reservada a elementos interativos:** Remove o azul do título e das estrelas (deixando-os neutros/escuros) e aplica estilo de link sublinhado explícito em `(38 reviews)`.
5. **Alinhamento à esquerda para leitura e varredura:** Troca blocos de comodidades e parágrafos centralizados por alinhamento consistente à esquerda, facilitando a leitura de múltiplas linhas.
6. **Menos ruído decorativo, mais clareza estrutural:** Remove as caixas azuis ao redor de cada ícone de comodidade, usando ícones lineares leves delimitados por linhas divisórias sutis.
7. **Rótulos autoexplicativos nos ícones:** Substitui números soltos (`2`, `1`, `1`) por descrições claras (`2 beds`, `1 bath`, `1 garage`).
8. **Densidade textual controlada:** Melhora a legibilidade e evita excesso de blocos de texto comprimidos na pré-visualização.
9. **CTA primário inequívoco (`Book now`):** Substitui o botão lavado/apagado por botão preenchido em cor primária forte e texto branco em alto contraste ao lado do preço (`$299.00 / night`).

---

## 12. Input Sizes — Campo com Label Flutuante (`Style 1`)

*Referência visual: `Marina Budarina (@marina_uiux)` — UI short series: Input Sizes (Style 1)*

### Métricas observadas

| Propriedade | Estado vazio (Placeholder) | Estado preenchido (Floating Label) |
| :--- | :---: | :---: |
| **Largura** | `343px` | `343px` *(mesmo grid)* |
| **Altura total** | `52px` (`18 + 16 + 18`) | `52px` |
| **Padding horizontal** | `16px` (esquerda / direita) | `16px` (esquerda / direita) |
| **Padding vertical inferior** | `18px` | `18px` |
| **Fonte do valor / placeholder** | `16px` | `16px` |
| **Fonte do label na borda** | — | `12px` |
| **Gap vertical (label na borda ↔ texto)** | — | `10px` |
| **Folga lateral no recorte do label (*notch*)** | — | `4px` |
| **Ícone de ação (olho)** | `20px` | `20px` *(implícito na mesma caixa)* |

### Princípios extraídos

- **Zero *layout shift* entre estados:** Tanto no estado vazio quanto no preenchido/focado, o campo mantém exatamente `52px` de altura e `18px` de base, impedindo que elementos abaixo saltem na tela durante a digitação.
- **Largura derivada das margens da tela (`343px`):** Em um viewport mobile de `375px`, aplicar `16px` de margem de cada lado define naturalmente uma largura útil de `343px`.
- **Hierarquia entre dado e rótulo (`16px` vs `12px`):** O texto digitado/placeholder permanece em `16px` (legibilidade confortável e prevenção de *zoom* automático em inputs mobile), enquanto o label que sobe para a borda reduz para `12px` para dar protagonismo ao dado do usuário.
- **Respiro fino no recorte (*notch*) do label:** O label `12px` na borda recebe `4px` de folga lateral para não encostar na linha do contorno e `10px` de distância vertical até o texto digitado.
- **Ícone proporcional à fonte (`20px` vs `16px`):** O ícone de alternância de senha (`20px`) segue a regra óptica de ser `4px` maior que o texto (`16px`), com `16px` de margem direita até a borda do campo.
