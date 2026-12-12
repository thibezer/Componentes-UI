# Lista de Revisão de Componentes (`ui-kit-autor`)

## Regras do Fluxo (seguro para paralelo)
- **Alterados desde o último publish no npm:** `2/4`
- **Ao iniciar (imediato):**
  1. Leia este arquivo, escolha 1 componente de **Pendentes** e **mova-o imediatamente para Em andamento** (salvando `componentes.md`).
  2. **Avise o usuário na hora** qual componente escolheu (para ele já poder abrir o próximo chat sem risco de repetir).
- **Ao concluir:**
  1. **Re-leia `componentes.md`** antes de salvar (outros chats podem tê-lo atualizado enquanto você trabalhava).
  2. Remova o componente de **Em andamento** e adicione o nome dele em **Prontos** (indicando se houve alteração no código ou não).
  3. Se houve alteração no código, incremente o contador acima (`Alterados desde o último publish no npm`).
  4. **Commit seletivo:** faça `git add` **apenas** dos arquivos do seu componente e de `componentes.md` (nunca use `git add .` ou `git add -A`, pois outros chats podem estar editando outros componentes).
  5. **Componentes 1, 2 e 3 alterados (ou sem alterações):** valide testes/tipos do seu componente, faça commit + `git push` e encerre deixando o chat pronto para ser excluído — **não** publique no npm.
  6. **4º componente alterado:** valide testes/tipos, faça commit + `git push`, publique no npm (seguindo `docs/protocolo-de-release-e-sincronizacao.md`), zere o contador para `0/4` marcando o lote como publicado em **Prontos** e deixe o chat pronto para ser excluído.

---

## Em andamento

<!-- Componentes sendo revisados neste momento -->

---

## Pendentes

### ui-alerta
```text
O componente ui-alerta é um banner de feedback inline usado para exibir mensagens informativas, de sucesso, aviso ou erro dentro do fluxo da página.

Quero que você inicie uma revisão com base no ui-kit-autor.

Ao iniciar (antes de tudo): mova este componente para "Em andamento" em `componentes.md` e me avise no chat qual você escolheu.

Ao concluir:
1. Atualize `componentes.md`: remova `ui-alerta` de Em andamento e mova para Prontos (re-leia `componentes.md` antes e faça `git add` apenas dos arquivos deste componente + `componentes.md`, nunca `git add .`) (marcando se foi alterado ou não).
2. Se houve alteração, incremente o contador "Alterados desde o último publish no npm" em `componentes.md`.
3. Se ainda não for o 4º componente alterado desde o último publish, apenas salve tudo (testes, commit e git push) e deixe o chat pronto para ser excluído.
4. Se este for o 4º componente alterado do lote, salve tudo (commit e git push), publique no npm seguindo o protocolo do projeto e zere o contador para 0/4.
```

### ui-toast
```text
O componente ui-toast é uma notificação flutuante temporária (integrada ao UIBus) para exibir alertas não bloqueantes no canto da tela.

Quero que você inicie uma revisão com base no ui-kit-autor.

Ao iniciar (antes de tudo): mova este componente para "Em andamento" em `componentes.md` e me avise no chat qual você escolheu.

Ao concluir:
1. Atualize `componentes.md`: remova `ui-toast` de Em andamento e mova para Prontos (re-leia `componentes.md` antes e faça `git add` apenas dos arquivos deste componente + `componentes.md`, nunca `git add .`) (marcando se foi alterado ou não).
2. Se houve alteração, incremente o contador "Alterados desde o último publish no npm" em `componentes.md`.
3. Se ainda não for o 4º componente alterado desde o último publish, apenas salve tudo (testes, commit e git push) e deixe o chat pronto para ser excluído.
4. Se este for o 4º componente alterado do lote, salve tudo (commit e git push), publique no npm seguindo o protocolo do projeto e zere o contador para 0/4.
```

### ui-area-texto (alias: `ui-textarea`)
```text
O componente ui-area-texto é um campo de entrada de texto multilinha associado a formulário, com suporte a rótulo, validação e redimensionamento.

Quero que você inicie uma revisão com base no ui-kit-autor.

Ao iniciar (antes de tudo): mova este componente para "Em andamento" em `componentes.md` e me avise no chat qual você escolheu.

Ao concluir:
1. Atualize `componentes.md`: remova `ui-area-texto` de Em andamento e mova para Prontos (re-leia `componentes.md` antes e faça `git add` apenas dos arquivos deste componente + `componentes.md`, nunca `git add .`) (marcando se foi alterado ou não).
2. Se houve alteração, incremente o contador "Alterados desde o último publish no npm" em `componentes.md`.
3. Se ainda não for o 4º componente alterado desde o último publish, apenas salve tudo (testes, commit e git push) e deixe o chat pronto para ser excluído.
4. Se este for o 4º componente alterado do lote, salve tudo (commit e git push), publique no npm seguindo o protocolo do projeto e zere o contador para 0/4.
```

### ui-avatar
```text
O componente ui-avatar exibe a foto de perfil, iniciais ou ícone representativo de um usuário ou entidade, com suporte a tamanhos e indicador de status.

Quero que você inicie uma revisão com base no ui-kit-autor.

Ao iniciar (antes de tudo): mova este componente para "Em andamento" em `componentes.md` e me avise no chat qual você escolheu.

Ao concluir:
1. Atualize `componentes.md`: remova `ui-avatar` de Em andamento e mova para Prontos (re-leia `componentes.md` antes e faça `git add` apenas dos arquivos deste componente + `componentes.md`, nunca `git add .`) (marcando se foi alterado ou não).
2. Se houve alteração, incremente o contador "Alterados desde o último publish no npm" em `componentes.md`.
3. Se ainda não for o 4º componente alterado desde o último publish, apenas salve tudo (testes, commit e git push) e deixe o chat pronto para ser excluído.
4. Se este for o 4º componente alterado do lote, salve tudo (commit e git push), publique no npm seguindo o protocolo do projeto e zere o contador para 0/4.
```

### ui-badge (aliases: `ui-chip`, `ui-tag`)
```text
O componente ui-badge é um rótulo compacto usado para destacar status, categorias, contadores ou etiquetas removíveis.

Quero que você inicie uma revisão com base no ui-kit-autor.

Ao iniciar (antes de tudo): mova este componente para "Em andamento" em `componentes.md` e me avise no chat qual você escolheu.

Ao concluir:
1. Atualize `componentes.md`: remova `ui-badge` de Em andamento e mova para Prontos (re-leia `componentes.md` antes e faça `git add` apenas dos arquivos deste componente + `componentes.md`, nunca `git add .`) (marcando se foi alterado ou não).
2. Se houve alteração, incremente o contador "Alterados desde o último publish no npm" em `componentes.md`.
3. Se ainda não for o 4º componente alterado desde o último publish, apenas salve tudo (testes, commit e git push) e deixe o chat pronto para ser excluído.
4. Se este for o 4º componente alterado do lote, salve tudo (commit e git push), publique no npm seguindo o protocolo do projeto e zere o contador para 0/4.
```

### ui-botao (alias: `ui-botao-primario`)
```text
O componente ui-botao é o botão de ação padrão da biblioteca, com suporte a variantes visuais, estados de carregamento/desabilitado e submissão de formulários.

Quero que você inicie uma revisão com base no ui-kit-autor.

Ao iniciar (antes de tudo): mova este componente para "Em andamento" em `componentes.md` e me avise no chat qual você escolheu.

Ao concluir:
1. Atualize `componentes.md`: remova `ui-botao` de Em andamento e mova para Prontos (re-leia `componentes.md` antes e faça `git add` apenas dos arquivos deste componente + `componentes.md`, nunca `git add .`) (marcando se foi alterado ou não).
2. Se houve alteração, incremente o contador "Alterados desde o último publish no npm" em `componentes.md`.
3. Se ainda não for o 4º componente alterado desde o último publish, apenas salve tudo (testes, commit e git push) e deixe o chat pronto para ser excluído.
4. Se este for o 4º componente alterado do lote, salve tudo (commit e git push), publique no npm seguindo o protocolo do projeto e zere o contador para 0/4.
```

### ui-camadas (aliases: `ui-painel-camadas`, `ui-layer-panel`)
```text
O componente ui-camadas é um mostrador e gerenciador da estrutura hierárquica de camadas e objetos (estilo QGIS/CAD), normalmente ligado a um canvas ou mapa.

Quero que você inicie uma revisão com base no ui-kit-autor.

Ao iniciar (antes de tudo): mova este componente para "Em andamento" em `componentes.md` e me avise no chat qual você escolheu.

Ao concluir:
1. Atualize `componentes.md`: remova `ui-camadas` de Em andamento e mova para Prontos (re-leia `componentes.md` antes e faça `git add` apenas dos arquivos deste componente + `componentes.md`, nunca `git add .`) (marcando se foi alterado ou não).
2. Se houve alteração, incremente o contador "Alterados desde o último publish no npm" em `componentes.md`.
3. Se ainda não for o 4º componente alterado desde o último publish, apenas salve tudo (testes, commit e git push) e deixe o chat pronto para ser excluído.
4. Se este for o 4º componente alterado do lote, salve tudo (commit e git push), publique no npm seguindo o protocolo do projeto e zere o contador para 0/4.
```

### ui-campo-texto (alias: `ui-input`)
```text
O componente ui-campo-texto é um campo de entrada de texto de linha única associado a formulário, com suporte a rótulo, validação, máscara/tipos e ações internas.

Quero que você inicie uma revisão com base no ui-kit-autor.

Ao iniciar (antes de tudo): mova este componente para "Em andamento" em `componentes.md` e me avise no chat qual você escolheu.

Ao concluir:
1. Atualize `componentes.md`: remova `ui-campo-texto` de Em andamento e mova para Prontos (re-leia `componentes.md` antes e faça `git add` apenas dos arquivos deste componente + `componentes.md`, nunca `git add .`) (marcando se foi alterado ou não).
2. Se houve alteração, incremente o contador "Alterados desde o último publish no npm" em `componentes.md`.
3. Se ainda não for o 4º componente alterado desde o último publish, apenas salve tudo (testes, commit e git push) e deixe o chat pronto para ser excluído.
4. Se este for o 4º componente alterado do lote, salve tudo (commit e git push), publique no npm seguindo o protocolo do projeto e zere o contador para 0/4.
```

### ui-canvas-cad
```text
O componente ui-canvas-cad é um canvas vetorial interativo para desenho, edição geométrica, snapping, histórico (undo/redo) e visualização de feições CAD/GIS.

Quero que você inicie uma revisão com base no ui-kit-autor.

Ao iniciar (antes de tudo): mova este componente para "Em andamento" em `componentes.md` e me avise no chat qual você escolheu.

Ao concluir:
1. Atualize `componentes.md`: remova `ui-canvas-cad` de Em andamento e mova para Prontos (re-leia `componentes.md` antes e faça `git add` apenas dos arquivos deste componente + `componentes.md`, nunca `git add .`) (marcando se foi alterado ou não).
2. Se houve alteração, incremente o contador "Alterados desde o último publish no npm" em `componentes.md`.
3. Se ainda não for o 4º componente alterado desde o último publish, apenas salve tudo (testes, commit e git push) e deixe o chat pronto para ser excluído.
4. Se este for o 4º componente alterado do lote, salve tudo (commit e git push), publique no npm seguindo o protocolo do projeto e zere o contador para 0/4.
```

### ui-canvas-prancha
```text
O componente ui-canvas-prancha é um canvas de diagramação em milímetros (sem Leaflet) voltado para composição e visualização de pranchas técnicas e impressão.

Quero que você inicie uma revisão com base no ui-kit-autor.

Ao iniciar (antes de tudo): mova este componente para "Em andamento" em `componentes.md` e me avise no chat qual você escolheu.

Ao concluir:
1. Atualize `componentes.md`: remova `ui-canvas-prancha` de Em andamento e mova para Prontos (re-leia `componentes.md` antes e faça `git add` apenas dos arquivos deste componente + `componentes.md`, nunca `git add .`) (marcando se foi alterado ou não).
2. Se houve alteração, incremente o contador "Alterados desde o último publish no npm" em `componentes.md`.
3. Se ainda não for o 4º componente alterado desde o último publish, apenas salve tudo (testes, commit e git push) e deixe o chat pronto para ser excluído.
4. Se este for o 4º componente alterado do lote, salve tudo (commit e git push), publique no npm seguindo o protocolo do projeto e zere o contador para 0/4.
```

### ui-card
```text
O componente ui-card é um contêiner estrutural de superfície usado para agrupar conteúdos, cabeçalhos, corpos e ações relacionadas.

Quero que você inicie uma revisão com base no ui-kit-autor.

Ao iniciar (antes de tudo): mova este componente para "Em andamento" em `componentes.md` e me avise no chat qual você escolheu.

Ao concluir:
1. Atualize `componentes.md`: remova `ui-card` de Em andamento e mova para Prontos (re-leia `componentes.md` antes e faça `git add` apenas dos arquivos deste componente + `componentes.md`, nunca `git add .`) (marcando se foi alterado ou não).
2. Se houve alteração, incremente o contador "Alterados desde o último publish no npm" em `componentes.md`.
3. Se ainda não for o 4º componente alterado desde o último publish, apenas salve tudo (testes, commit e git push) e deixe o chat pronto para ser excluído.
4. Se este for o 4º componente alterado do lote, salve tudo (commit e git push), publique no npm seguindo o protocolo do projeto e zere o contador para 0/4.
```

### ui-checkbox
```text
O componente ui-checkbox é uma caixa de seleção booleana ou indeterminada associada a formulário, com suporte a rótulo e acessibilidade por teclado.

Quero que você inicie uma revisão com base no ui-kit-autor.

Ao iniciar (antes de tudo): mova este componente para "Em andamento" em `componentes.md` e me avise no chat qual você escolheu.

Ao concluir:
1. Atualize `componentes.md`: remova `ui-checkbox` de Em andamento e mova para Prontos (re-leia `componentes.md` antes e faça `git add` apenas dos arquivos deste componente + `componentes.md`, nunca `git add .`) (marcando se foi alterado ou não).
2. Se houve alteração, incremente o contador "Alterados desde o último publish no npm" em `componentes.md`.
3. Se ainda não for o 4º componente alterado desde o último publish, apenas salve tudo (testes, commit e git push) e deixe o chat pronto para ser excluído.
4. Se este for o 4º componente alterado do lote, salve tudo (commit e git push), publique no npm seguindo o protocolo do projeto e zere o contador para 0/4.
```

### ui-controle-cores
```text
O componente ui-controle-cores é um controle compacto de cor (amostra + entrada/atalho) que abre ou integra a seleção de cores em painéis e formulários.

Quero que você inicie uma revisão com base no ui-kit-autor.

Ao iniciar (antes de tudo): mova este componente para "Em andamento" em `componentes.md` e me avise no chat qual você escolheu.

Ao concluir:
1. Atualize `componentes.md`: remova `ui-controle-cores` de Em andamento e mova para Prontos (re-leia `componentes.md` antes e faça `git add` apenas dos arquivos deste componente + `componentes.md`, nunca `git add .`) (marcando se foi alterado ou não).
2. Se houve alteração, incremente o contador "Alterados desde o último publish no npm" em `componentes.md`.
3. Se ainda não for o 4º componente alterado desde o último publish, apenas salve tudo (testes, commit e git push) e deixe o chat pronto para ser excluído.
4. Se este for o 4º componente alterado do lote, salve tudo (commit e git push), publique no npm seguindo o protocolo do projeto e zere o contador para 0/4.
```

### ui-seletor-cor
```text
O componente ui-seletor-cor é um seletor visual completo de cores (paleta, espectro/sliders e formatos como HEX/RGB/HSL).

Quero que você inicie uma revisão com base no ui-kit-autor.

Ao iniciar (antes de tudo): mova este componente para "Em andamento" em `componentes.md` e me avise no chat qual você escolheu.

Ao concluir:
1. Atualize `componentes.md`: remova `ui-seletor-cor` de Em andamento e mova para Prontos (re-leia `componentes.md` antes e faça `git add` apenas dos arquivos deste componente + `componentes.md`, nunca `git add .`) (marcando se foi alterado ou não).
2. Se houve alteração, incremente o contador "Alterados desde o último publish no npm" em `componentes.md`.
3. Se ainda não for o 4º componente alterado desde o último publish, apenas salve tudo (testes, commit e git push) e deixe o chat pronto para ser excluído.
4. Se este for o 4º componente alterado do lote, salve tudo (commit e git push), publique no npm seguindo o protocolo do projeto e zere o contador para 0/4.
```

### ui-editor-bloco
```text
O componente ui-editor-bloco é um editor visual de blocos paramétricos e suas definições geométricas para uso integrado ao canvas CAD.

Quero que você inicie uma revisão com base no ui-kit-autor.

Ao iniciar (antes de tudo): mova este componente para "Em andamento" em `componentes.md` e me avise no chat qual você escolheu.

Ao concluir:
1. Atualize `componentes.md`: remova `ui-editor-bloco` de Em andamento e mova para Prontos (re-leia `componentes.md` antes e faça `git add` apenas dos arquivos deste componente + `componentes.md`, nunca `git add .`) (marcando se foi alterado ou não).
2. Se houve alteração, incremente o contador "Alterados desde o último publish no npm" em `componentes.md`.
3. Se ainda não for o 4º componente alterado desde o último publish, apenas salve tudo (testes, commit e git push) e deixe o chat pronto para ser excluído.
4. Se este for o 4º componente alterado do lote, salve tudo (commit e git push), publique no npm seguindo o protocolo do projeto e zere o contador para 0/4.
```

### ui-icone
```text
O componente ui-icone é um renderizador seguro de ícones SVG com sanitização contra XSS e controle de tamanho e cor via tokens.

Quero que você inicie uma revisão com base no ui-kit-autor.

Ao iniciar (antes de tudo): mova este componente para "Em andamento" em `componentes.md` e me avise no chat qual você escolheu.

Ao concluir:
1. Atualize `componentes.md`: remova `ui-icone` de Em andamento e mova para Prontos (re-leia `componentes.md` antes e faça `git add` apenas dos arquivos deste componente + `componentes.md`, nunca `git add .`) (marcando se foi alterado ou não).
2. Se houve alteração, incremente o contador "Alterados desde o último publish no npm" em `componentes.md`.
3. Se ainda não for o 4º componente alterado desde o último publish, apenas salve tudo (testes, commit e git push) e deixe o chat pronto para ser excluído.
4. Se este for o 4º componente alterado do lote, salve tudo (commit e git push), publique no npm seguindo o protocolo do projeto e zere o contador para 0/4.
```

### ui-linha
```text
O componente ui-linha é um divisor visual horizontal ou vertical usado para separar seções, grupos de ferramentas ou itens de layout.

Quero que você inicie uma revisão com base no ui-kit-autor.

Ao iniciar (antes de tudo): mova este componente para "Em andamento" em `componentes.md` e me avise no chat qual você escolheu.

Ao concluir:
1. Atualize `componentes.md`: remova `ui-linha` de Em andamento e mova para Prontos (re-leia `componentes.md` antes e faça `git add` apenas dos arquivos deste componente + `componentes.md`, nunca `git add .`) (marcando se foi alterado ou não).
2. Se houve alteração, incremente o contador "Alterados desde o último publish no npm" em `componentes.md`.
3. Se ainda não for o 4º componente alterado desde o último publish, apenas salve tudo (testes, commit e git push) e deixe o chat pronto para ser excluído.
4. Se este for o 4º componente alterado do lote, salve tudo (commit e git push), publique no npm seguindo o protocolo do projeto e zere o contador para 0/4.
```

### ui-lista-flutuante (alias: `ui-select`)
```text
O componente ui-lista-flutuante é um seletor suspenso (dropdown/select) acessível, com suporte a busca, navegação por teclado e associação a formulários.

Quero que você inicie uma revisão com base no ui-kit-autor.

Ao iniciar (antes de tudo): mova este componente para "Em andamento" em `componentes.md` e me avise no chat qual você escolheu.

Ao concluir:
1. Atualize `componentes.md`: remova `ui-lista-flutuante` de Em andamento e mova para Prontos (re-leia `componentes.md` antes e faça `git add` apenas dos arquivos deste componente + `componentes.md`, nunca `git add .`) (marcando se foi alterado ou não).
2. Se houve alteração, incremente o contador "Alterados desde o último publish no npm" em `componentes.md`.
3. Se ainda não for o 4º componente alterado desde o último publish, apenas salve tudo (testes, commit e git push) e deixe o chat pronto para ser excluído.
4. Se este for o 4º componente alterado do lote, salve tudo (commit e git push), publique no npm seguindo o protocolo do projeto e zere o contador para 0/4.
```

### ui-mapa
```text
O componente ui-mapa é um componente geoespacial baseado em Leaflet para exibição e interação com mapas, camadas base e elementos georreferenciados.

Quero que você inicie uma revisão com base no ui-kit-autor.

Ao iniciar (antes de tudo): mova este componente para "Em andamento" em `componentes.md` e me avise no chat qual você escolheu.

Ao concluir:
1. Atualize `componentes.md`: remova `ui-mapa` de Em andamento e mova para Prontos (re-leia `componentes.md` antes e faça `git add` apenas dos arquivos deste componente + `componentes.md`, nunca `git add .`) (marcando se foi alterado ou não).
2. Se houve alteração, incremente o contador "Alterados desde o último publish no npm" em `componentes.md`.
3. Se ainda não for o 4º componente alterado desde o último publish, apenas salve tudo (testes, commit e git push) e deixe o chat pronto para ser excluído.
4. Se este for o 4º componente alterado do lote, salve tudo (commit e git push), publique no npm seguindo o protocolo do projeto e zere o contador para 0/4.
```

### ui-mapa-linha
```text
O componente ui-mapa-linha é um elemento declarativo filho de ui-mapa que representa polilinhas e trajetos geográficos sobre o mapa.

Quero que você inicie uma revisão com base no ui-kit-autor.

Ao iniciar (antes de tudo): mova este componente para "Em andamento" em `componentes.md` e me avise no chat qual você escolheu.

Ao concluir:
1. Atualize `componentes.md`: remova `ui-mapa-linha` de Em andamento e mova para Prontos (re-leia `componentes.md` antes e faça `git add` apenas dos arquivos deste componente + `componentes.md`, nunca `git add .`) (marcando se foi alterado ou não).
2. Se houve alteração, incremente o contador "Alterados desde o último publish no npm" em `componentes.md`.
3. Se ainda não for o 4º componente alterado desde o último publish, apenas salve tudo (testes, commit e git push) e deixe o chat pronto para ser excluído.
4. Se este for o 4º componente alterado do lote, salve tudo (commit e git push), publique no npm seguindo o protocolo do projeto e zere o contador para 0/4.
```

### ui-modal (alias: `ui-dialog`)
```text
O componente ui-modal é uma janela de diálogo sobreposta com pilha de modais, focus trap, fechamento por Escape e suporte a gatilhos declarativos.

Quero que você inicie uma revisão com base no ui-kit-autor.

Ao iniciar (antes de tudo): mova este componente para "Em andamento" em `componentes.md` e me avise no chat qual você escolheu.

Ao concluir:
1. Atualize `componentes.md`: remova `ui-modal` de Em andamento e mova para Prontos (re-leia `componentes.md` antes e faça `git add` apenas dos arquivos deste componente + `componentes.md`, nunca `git add .`) (marcando se foi alterado ou não).
2. Se houve alteração, incremente o contador "Alterados desde o último publish no npm" em `componentes.md`.
3. Se ainda não for o 4º componente alterado desde o último publish, apenas salve tudo (testes, commit e git push) e deixe o chat pronto para ser excluído.
4. Se este for o 4º componente alterado do lote, salve tudo (commit e git push), publique no npm seguindo o protocolo do projeto e zere o contador para 0/4.
```

### ui-paleta-ferramentas
```text
O componente ui-paleta-ferramentas é uma barra ou grade responsiva de ferramentas (com navegação roving tabindex) usada em editores CAD e pranchas.

Quero que você inicie uma revisão com base no ui-kit-autor.

Ao iniciar (antes de tudo): mova este componente para "Em andamento" em `componentes.md` e me avise no chat qual você escolheu.

Ao concluir:
1. Atualize `componentes.md`: remova `ui-paleta-ferramentas` de Em andamento e mova para Prontos (re-leia `componentes.md` antes e faça `git add` apenas dos arquivos deste componente + `componentes.md`, nunca `git add .`) (marcando se foi alterado ou não).
2. Se houve alteração, incremente o contador "Alterados desde o último publish no npm" em `componentes.md`.
3. Se ainda não for o 4º componente alterado desde o último publish, apenas salve tudo (testes, commit e git push) e deixe o chat pronto para ser excluído.
4. Se este for o 4º componente alterado do lote, salve tudo (commit e git push), publique no npm seguindo o protocolo do projeto e zere o contador para 0/4.
```

### ui-radio
```text
O componente ui-radio é um botão de seleção exclusiva em grupo, integrado ao registro de grupos e à validação nativa de formulários.

Quero que você inicie uma revisão com base no ui-kit-autor.

Ao iniciar (antes de tudo): mova este componente para "Em andamento" em `componentes.md` e me avise no chat qual você escolheu.

Ao concluir:
1. Atualize `componentes.md`: remova `ui-radio` de Em andamento e mova para Prontos (re-leia `componentes.md` antes e faça `git add` apenas dos arquivos deste componente + `componentes.md`, nunca `git add .`) (marcando se foi alterado ou não).
2. Se houve alteração, incremente o contador "Alterados desde o último publish no npm" em `componentes.md`.
3. Se ainda não for o 4º componente alterado desde o último publish, apenas salve tudo (testes, commit e git push) e deixe o chat pronto para ser excluído.
4. Se este for o 4º componente alterado do lote, salve tudo (commit e git push), publique no npm seguindo o protocolo do projeto e zere o contador para 0/4.
```

### ui-ribbon
```text
O componente ui-ribbon é uma barra de ferramentas em abas (incluindo abas contextuais e adaptação responsiva) para aplicações de alta densidade.

Quero que você inicie uma revisão com base no ui-kit-autor.

Ao iniciar (antes de tudo): mova este componente para "Em andamento" em `componentes.md` e me avise no chat qual você escolheu.

Ao concluir:
1. Atualize `componentes.md`: remova `ui-ribbon` de Em andamento e mova para Prontos (re-leia `componentes.md` antes e faça `git add` apenas dos arquivos deste componente + `componentes.md`, nunca `git add .`) (marcando se foi alterado ou não).
2. Se houve alteração, incremente o contador "Alterados desde o último publish no npm" em `componentes.md`.
3. Se ainda não for o 4º componente alterado desde o último publish, apenas salve tudo (testes, commit e git push) e deixe o chat pronto para ser excluído.
4. Se este for o 4º componente alterado do lote, salve tudo (commit e git push), publique no npm seguindo o protocolo do projeto e zere o contador para 0/4.
```

### ui-segmented (alias: `ui-segmento`)
```text
O componente ui-segmented é um controle segmentado de seleção única ou múltipla para alternar modos ou visões de forma compacta.

Quero que você inicie uma revisão com base no ui-kit-autor.

Ao iniciar (antes de tudo): mova este componente para "Em andamento" em `componentes.md` e me avise no chat qual você escolheu.

Ao concluir:
1. Atualize `componentes.md`: remova `ui-segmented` de Em andamento e mova para Prontos (re-leia `componentes.md` antes e faça `git add` apenas dos arquivos deste componente + `componentes.md`, nunca `git add .`) (marcando se foi alterado ou não).
2. Se houve alteração, incremente o contador "Alterados desde o último publish no npm" em `componentes.md`.
3. Se ainda não for o 4º componente alterado desde o último publish, apenas salve tudo (testes, commit e git push) e deixe o chat pronto para ser excluído.
4. Se este for o 4º componente alterado do lote, salve tudo (commit e git push), publique no npm seguindo o protocolo do projeto e zere o contador para 0/4.
```

### ui-seletor-mapa-base (alias: `ui-mapa-base`)
```text
O componente ui-seletor-mapa-base permite escolher e alternar o provedor/estilo de mapa base (satélite, ruas, terreno etc.) em aplicações geoespaciais.

Quero que você inicie uma revisão com base no ui-kit-autor.

Ao iniciar (antes de tudo): mova este componente para "Em andamento" em `componentes.md` e me avise no chat qual você escolheu.

Ao concluir:
1. Atualize `componentes.md`: remova `ui-seletor-mapa-base` de Em andamento e mova para Prontos (re-leia `componentes.md` antes e faça `git add` apenas dos arquivos deste componente + `componentes.md`, nunca `git add .`) (marcando se foi alterado ou não).
2. Se houve alteração, incremente o contador "Alterados desde o último publish no npm" em `componentes.md`.
3. Se ainda não for o 4º componente alterado desde o último publish, apenas salve tudo (testes, commit e git push) e deixe o chat pronto para ser excluído.
4. Se este for o 4º componente alterado do lote, salve tudo (commit e git push), publique no npm seguindo o protocolo do projeto e zere o contador para 0/4.
```

### ui-skeleton (alias: `ui-esqueleto`)
```text
O componente ui-skeleton é um placeholder animado de carregamento usado para representar a estrutura da interface enquanto os dados são carregados.

Quero que você inicie uma revisão com base no ui-kit-autor.

Ao iniciar (antes de tudo): mova este componente para "Em andamento" em `componentes.md` e me avise no chat qual você escolheu.

Ao concluir:
1. Atualize `componentes.md`: remova `ui-skeleton` de Em andamento e mova para Prontos (re-leia `componentes.md` antes e faça `git add` apenas dos arquivos deste componente + `componentes.md`, nunca `git add .`) (marcando se foi alterado ou não).
2. Se houve alteração, incremente o contador "Alterados desde o último publish no npm" em `componentes.md`.
3. Se ainda não for o 4º componente alterado desde o último publish, apenas salve tudo (testes, commit e git push) e deixe o chat pronto para ser excluído.
4. Se este for o 4º componente alterado do lote, salve tudo (commit e git push), publique no npm seguindo o protocolo do projeto e zere o contador para 0/4.
```

### ui-stat (aliases: `ui-kpi`, `ui-metrica`)
```text
O componente ui-stat exibe indicadores numéricos e KPIs com rótulo, valor principal e variação/tendência.

Quero que você inicie uma revisão com base no ui-kit-autor.

Ao iniciar (antes de tudo): mova este componente para "Em andamento" em `componentes.md` e me avise no chat qual você escolheu.

Ao concluir:
1. Atualize `componentes.md`: remova `ui-stat` de Em andamento e mova para Prontos (re-leia `componentes.md` antes e faça `git add` apenas dos arquivos deste componente + `componentes.md`, nunca `git add .`) (marcando se foi alterado ou não).
2. Se houve alteração, incremente o contador "Alterados desde o último publish no npm" em `componentes.md`.
3. Se ainda não for o 4º componente alterado desde o último publish, apenas salve tudo (testes, commit e git push) e deixe o chat pronto para ser excluído.
4. Se este for o 4º componente alterado do lote, salve tudo (commit e git push), publique no npm seguindo o protocolo do projeto e zere o contador para 0/4.
```

### ui-switch (alias: `ui-toggle`)
```text
O componente ui-switch é um interruptor liga/desliga acessível e associado a formulários para alternar configurações booleanas.

Quero que você inicie uma revisão com base no ui-kit-autor.

Ao iniciar (antes de tudo): mova este componente para "Em andamento" em `componentes.md` e me avise no chat qual você escolheu.

Ao concluir:
1. Atualize `componentes.md`: remova `ui-switch` de Em andamento e mova para Prontos (re-leia `componentes.md` antes e faça `git add` apenas dos arquivos deste componente + `componentes.md`, nunca `git add .`) (marcando se foi alterado ou não).
2. Se houve alteração, incremente o contador "Alterados desde o último publish no npm" em `componentes.md`.
3. Se ainda não for o 4º componente alterado desde o último publish, apenas salve tudo (testes, commit e git push) e deixe o chat pronto para ser excluído.
4. Se este for o 4º componente alterado do lote, salve tudo (commit e git push), publique no npm seguindo o protocolo do projeto e zere o contador para 0/4.
```

### ui-tabela
```text
O componente ui-tabela é um grid de dados de alta densidade estilo planilha, com suporte a ordenação, seleção, foco por célula, paginação remota e impressão.

Quero que você inicie uma revisão com base no ui-kit-autor.

Ao iniciar (antes de tudo): mova este componente para "Em andamento" em `componentes.md` e me avise no chat qual você escolheu.

Ao concluir:
1. Atualize `componentes.md`: remova `ui-tabela` de Em andamento e mova para Prontos (re-leia `componentes.md` antes e faça `git add` apenas dos arquivos deste componente + `componentes.md`, nunca `git add .`) (marcando se foi alterado ou não).
2. Se houve alteração, incremente o contador "Alterados desde o último publish no npm" em `componentes.md`.
3. Se ainda não for o 4º componente alterado desde o último publish, apenas salve tudo (testes, commit e git push) e deixe o chat pronto para ser excluído.
4. Se este for o 4º componente alterado do lote, salve tudo (commit e git push), publique no npm seguindo o protocolo do projeto e zere o contador para 0/4.
```

### ui-tabela-propriedades (aliases: `ui-painel-propriedades`, `ui-propriedades`)
```text
O componente ui-tabela-propriedades é um inspetor de propriedades em árvore/categorias (com expressões matemáticas e editores tipados) para objetos CAD/GIS.

Quero que você inicie uma revisão com base no ui-kit-autor.

Ao iniciar (antes de tudo): mova este componente para "Em andamento" em `componentes.md` e me avise no chat qual você escolheu.

Ao concluir:
1. Atualize `componentes.md`: remova `ui-tabela-propriedades` de Em andamento e mova para Prontos (re-leia `componentes.md` antes e faça `git add` apenas dos arquivos deste componente + `componentes.md`, nunca `git add .`) (marcando se foi alterado ou não).
2. Se houve alteração, incremente o contador "Alterados desde o último publish no npm" em `componentes.md`.
3. Se ainda não for o 4º componente alterado desde o último publish, apenas salve tudo (testes, commit e git push) e deixe o chat pronto para ser excluído.
4. Se este for o 4º componente alterado do lote, salve tudo (commit e git push), publique no npm seguindo o protocolo do projeto e zere o contador para 0/4.
```

### ui-texto
```text
O componente ui-texto é o componente tipográfico da biblioteca para renderizar títulos, parágrafos e rótulos seguindo os tokens de tipografia.

Quero que você inicie uma revisão com base no ui-kit-autor.

Ao iniciar (antes de tudo): mova este componente para "Em andamento" em `componentes.md` e me avise no chat qual você escolheu.

Ao concluir:
1. Atualize `componentes.md`: remova `ui-texto` de Em andamento e mova para Prontos (re-leia `componentes.md` antes e faça `git add` apenas dos arquivos deste componente + `componentes.md`, nunca `git add .`) (marcando se foi alterado ou não).
2. Se houve alteração, incremente o contador "Alterados desde o último publish no npm" em `componentes.md`.
3. Se ainda não for o 4º componente alterado desde o último publish, apenas salve tudo (testes, commit e git push) e deixe o chat pronto para ser excluído.
4. Se este for o 4º componente alterado do lote, salve tudo (commit e git push), publique no npm seguindo o protocolo do projeto e zere o contador para 0/4.
```

### ui-tooltip (alias: `ui-popover`)
```text
O componente ui-tooltip é um balão flutuante contextual usado para exibir dicas rápidas ou pequenos conteúdos ancorados a um elemento alvo.

Quero que você inicie uma revisão com base no ui-kit-autor.

Ao iniciar (antes de tudo): mova este componente para "Em andamento" em `componentes.md` e me avise no chat qual você escolheu.

Ao concluir:
1. Atualize `componentes.md`: remova `ui-tooltip` de Em andamento e mova para Prontos (re-leia `componentes.md` antes e faça `git add` apenas dos arquivos deste componente + `componentes.md`, nunca `git add .`) (marcando se foi alterado ou não).
2. Se houve alteração, incremente o contador "Alterados desde o último publish no npm" em `componentes.md`.
3. Se ainda não for o 4º componente alterado desde o último publish, apenas salve tudo (testes, commit e git push) e deixe o chat pronto para ser excluído.
4. Se este for o 4º componente alterado do lote, salve tudo (commit e git push), publique no npm seguindo o protocolo do projeto e zere o contador para 0/4.
```

---

## Prontos

- [x] `ui-calendario` — alterado (aguardando lote)
- [x] `ui-editor-prancha` — alterado (aguardando lote)
- [x] `ui-texto-editavel` — alterado (publicado na v2.61.0)
- [x] `ui-camadas` (aliases: `ui-painel-camadas`, `ui-layer-panel`) — alterado (publicado na v2.60.1)
- [x] `ui-drawer` (aliases: `ui-sheet`, `ui-painel-lateral`, `ui-gaveta`) — alterado (publicado na v2.61.0)
- [x] `ui-mapa-marcador` — alterado (publicado na v2.61.0)

<!-- Exemplo após concluir:
- [x] `ui-alerta` — alterado (aguardando lote)
- [x] `ui-avatar` — sem alterações
-->
