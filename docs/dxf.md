# DXF: importar e exportar

Módulo puro em `src/gerencigeo-canvas/dxf/` (sem DOM nem Leaflet) e dois métodos no `<ui-canvas-cad>`. **DWG não é suportado.**

## No canvas

```ts
const sistema = { tipo: 'utm', fuso: 22, hemisferio: 'S' } as const;

const texto = decodificarDxf(await arquivo.arrayBuffer()); // UTF-8 ou Windows-1252
const r = canvas.importarDxf(texto, { sistema });          // camadas `dxf:<nome>`
canvas.ajustarTudo();

const { texto: saida } = canvas.exportarDxf({ sistema });  // ou { somenteSelecao: true }, { camadas: [...] }
```

Importar **acrescenta**: nada do que já está no canvas é sobrescrito. Feições ocultas não são exportadas.

## Sistema de coordenadas

| `sistema.tipo` | X / Y do desenho |
|---|---|
| `utm` | Este / Norte em metros (SIRGAS 2000; SAD69 com `datum: 'SAD69'`, convertido pela translação do IBGE). `$INSUNITS` é ignorado (vem errado com frequência); use `escala` se preciso |
| `geografico` | longitude / latitude |
| `local` | desenho sem georreferência: (0, 0) em `origem`, unidades de `$INSUNITS` |

Na importação o `sistema` é obrigatório. Na exportação, o padrão é UTM no fuso da primeira coordenada.

Desenho com X/Y pequenos (sem georreferência) lido como `utm` não é importado: volta `erro: 'coordenadas-fora-do-sistema'`.

## Outros recursos

- `importarDxf` aceita texto ou bytes (UTF-8 ou Windows-1252); `importarDxfAsync` converte em fatias, sem travar a tela.
- DWG é recusado com `erro: 'dwg-nao-suportado'` e `versaoDwg`; salve como DXF no CAD.
- Camada desligada ou congelada chega oculta; a altura (Z) fica em `propriedades.elevacao` e volta na exportação.

## O que é convertido

| DXF (entrada) | Feição |
|---|---|
| `POINT` | Point |
| `LINE`, `LWPOLYLINE`, `POLYLINE` (com bulge) | LineString, ou Polygon quando fechada |
| `ARC`, `ELLIPSE`, `SPLINE` | amostrados em linha/polígono |
| `CIRCLE` | Circle |
| `TEXT`, `MTEXT` | Text (sem a formatação) |
| `INSERT` | bloco expandido (escala, rotação, camada `0` herdada) |

`HATCH`, `DIMENSION`, sólidos 3D e DXF binário não são lidos; as entidades puladas são contadas em `ignoradas`.

A saída é **R12 (AC1009)** em ASCII: `POINT`, `POLYLINE`, `CIRCLE` e `TEXT`, com as camadas e a cor do traço (ACI mais
próxima). Limitações: curvas saem como polilinhas; furos de polígono saem como polilinhas fechadas separadas (voltam como
polígonos independentes); nomes de camada perdem acentos e espaços (máx. 31 caracteres).
