# Plano: liberdade do app consumidor nos canvas

Base: versão 2.67.0 (auditoria de 2026-12-27). Objetivo: o app mostra, oculta e customiza o que quiser, sem CSS de remendo.

Regras para todas as fases:

- Nada muda para quem não usar os recursos novos (os padrões continuam os de hoje).
- Cada correção começa por um teste que falha (AGENTS.md, Camada C).
- Cada fase fecha com `npm run gate`, manifesto, tipos React/Vue, docs e `CHANGELOG.md`.

## Fase 1: falhas (versão patch, 2.68.1) — feita

| # | Falha | Correção | Onde | Teste |
|---|---|---|---|---|
| 1.1 | `sem-barra-rapida` esconde também a barra de desenho | O seletor passa a ignorar `.cad-draw-toolbar` | `ui-canvas-cad.css` | a barra de desenho continua visível |
| 1.2 | `fitBounds` pré-carrega imagens do Google com qualquer mapa base | Pré-carregar só com a camada `satelite` visível, usando a URL dela | `tile_preloader.ts`, `mapa_controller.ts` | sem a camada, nenhuma requisição |
| 1.3 | Trocar `data-tema` no HTML não repinta a prancha | O `UIBus` observa `data-tema`, `data-theme` e `class` do `<html>` e emite `tema:alterado` uma vez por mudança | `core/ui-bus.ts` | mudar o atributo repinta; `definirTema` não emite em dobro |

## Fase 2: mostrar e ocultar no CAD (2.69.0) — feita

- `::part()` novos: `barra-rapida`, `botao-camadas`, `botao-enquadrar`, `botao-limpar-selecao`, `botao-snap`, `barra-desenho`, `botao-ferramenta`, `hud-coordenadas`, `hud-fuso`, `hud-utm`, `hud-geo`, `hud-zoom`, `aviso`.
- Atributos `sem-escala` e `sem-creditos`. Os créditos continuam ligados por padrão (Google e OSM exigem atribuição).
- Atributos `centro="lat,lon"` e `zoom` para a vista inicial. Valor inválido usa a vista atual.

Arquivos: `cad-template.ts`, `cad-ferramentas-barra.ts`, `mapa_core.ts`, `ui-canvas-cad.ts`, `cad-atributos-sync.ts`.

## Fase 3: cores e tema do CAD (2.70.0) — feita

**3a. Painéis, barras, coordenadas e popups.** Trocar as cores fixas do `ui-canvas-cad.css` por variáveis `--ui-cad-*`, ligadas aos tokens `--ui-cor-*`. O tema claro passa a funcionar.

Atenção: a aparência padrão escura pode mudar um pouco. Conferir com capturas antes e depois, nos dois temas.

**3b. Cores desenhadas no mapa.** Variáveis para seleção, snap, vértices, prévia de desenho, offset e caixa de seleção.

- Leitura uma vez por `getComputedStyle`, como em `prancha-cores.ts`, refeita em `tema:alterado`.
- Os módulos L2 recebem as cores pelo contexto de desenho (como `qualidade()`), sem ler o componente.
- Sem leitura de estilo (testes, SSR), valem as cores de hoje.

Arquivos: `motor/estilo.ts`, `feature_snap.ts`, `feature_editor_vertices.ts`, `feature_desenho_controle.ts`, `feature_offset_controle.ts`, `canvas_selecao_box.ts`, novo `cad-cores.ts`.

## Fase 4: editor de prancha e barra de desenho (2.71.0) — feita

- `ui-editor-prancha`: atributos `sem-paleta`, `sem-camadas`, `sem-propriedades`, `sem-barra`, `sem-acoes`.
- `ferramentas="selecao retangulo texto"` no editor: limita a paleta **e** os atalhos de teclado.
- `::part()` novos: `paleta`, `camadas`, `propriedades`, `cancelar`, `concluir`.
- CAD: propriedade `rotulosFerramentas` (texto e ícone por ferramenta; ícone passa por `svg-seguro.ts`) e ordem da barra igual à ordem escrita no atributo.

A ordem da barra muda para quem escreve as ferramentas fora da ordem atual: registrar no `CHANGELOG.md`.

## Fora deste plano (decidir depois)

Mudam o comportamento padrão, então pedem versão major:

- Deixar de criar as camadas do GerenciGeo (SIGEF, vértices etc.) por padrão.
- Trocar o satélite padrão do Google, usado sem chave.

Recursos novos, não correções:

- Exportar imagem do CAD.
- Resolução acima de 2x no celular (medir o desempenho antes).

## Como conferir no fim

No playground: ocultar cada item, alternar claro e escuro, trocar as cores por CSS e testar em largura de celular. Depois, atualizar a versão no GerenciGeo.
