# Rede de corredores (`@thibezer/ui-components-kit/blocos`)

Une as faixas de **vários eixos**, resolve os cruzamentos e concorda as esquinas. É o "objeto interseção" de um CAD viário: cada eixo continua sendo o dado (com as suas larguras) e a superfície contínua é **calculada** a partir de todos eles. O kit não sabe o que é rua: quem chama dá os papéis (`'pista'`, `'calcada'`, `'ciclovia'`...).

L2 puro (sem DOM, roda em Node/Worker), em **metros num plano local** (x leste, y norte): o app projeta as coordenadas antes e desprojeta o resultado.

## Uso

```ts
import { montarRedeCorredores } from '@thibezer/ui-components-kit/blocos';

const r = montarRedeCorredores(
  [
    { id: 'rua-a', pontos: [[-50, 0], [50, 0]], faixas: [{ papel: 'pista', largura: 9 }, { papel: 'calcada', largura: 14 }] },
    { id: 'rua-b', pontos: [[0, -50], [0, 50]], faixas: [{ papel: 'pista', largura: 7 }, { papel: 'calcada', largura: 11 }] }
  ],
  {
    papeis: [{ papel: 'pista', raio: 6 }, { papel: 'calcada', raio: 3, canto: 'chanfro' }],
    ajustes: [{ ponto: [4.5, 3.5], raio: 9, papel: 'pista' }]   // esta esquina com 9 m
  }
);
if (r.ok) {
  r.superficies;  // [{ papel, poligonos: [{ exterior, furos }], area }]
  r.cantos;       // esquinas: { papel, ponto, raio, raioPedido, canto, ajuste? }
  r.nos;          // cruzamentos/entroncamentos: { ponto, eixos, ramos: [{ eixoId, direcao, angulo, distancia, sentido }] }
}
```

## Como funciona

1. **Pontas coladas:** cada ponta de eixo que parou antes do eixo vizinho (até `colarPontas` m, padrão 3) é alongada até ele; a que passou um pouco é aparada. Assim T e cruzamentos fecham sem precisar de snap perfeito.
2. **Por papel, na ordem dada:** as faixas do papel viram corredores (a mesma geometria da ação `corredor`), são **unidas** e os **cantos reentrantes** (esquinas) recebem arco tangente (`'arco'`), chanfro (`'chanfro'`, a reta entre os mesmos pontos de tangência) ou nada (`'vivo'`).
3. **Descontos:** cada papel perde a cobertura dos anteriores. Por isso a calçada é passada com a largura **total** (pista + calçadas): o resultado é só o passeio, com o meio-fio acompanhando o raio da pista.
4. **Nós:** onde dois ou mais eixos se tocam, com um braço por sentido (ponta = 1, meio = 2), ordenados por ângulo. Servem para o app pôr faixa de pedestres, linha de retenção etc.

## Esquinas e ajustes

- Só os cantos **côncavos** da união são tratados (a região fica à esquerda do anel; virada à direita = esquina). Os furos (miolo de um quarteirão fechado) também.
- O raio é encolhido quando o lado não comporta (dois cantos no mesmo lado dividem o comprimento). `raio` traz o aplicado; `raioPedido`, o pedido.
- **Ajuste por esquina:** `ajustes[i]` vale para o canto cujo vértice (antes de concordar) fica mais perto de `ponto`, até `toleranciaAjuste` m (padrão 4). Com `papel`, só naquele papel. O vértice original é a chave estável: o app grava o `ponto` de `r.cantos[k]` e ele continua achando a esquina quando a rua muda um pouco.
- **`acompanha`:** `{ papel: 'calcada', acompanha: 'pista' }` deriva o raio da calçada em cada esquina: raio aplicado da pista menos a largura entre as bordas ali. Os arcos ficam concêntricos e a calçada mantém a largura na curva (qualquer ângulo, larguras diferentes entre ruas). `raio` vira um acréscimo (padrão 0) e um `ajuste` da esquina continua vencendo. Sem `acompanha`, os raios são independentes e o passeio engrossa/afina quando não casam.
- Esquinas com raio 0 ou `'vivo'` também aparecem em `cantos` (com `raio: 0`), para o app poder oferecer o ajuste.

## Fim da esquina de cada braço (`recuos`)

Cada braço de `r.nos[i].ramos` traz `recuos`: um por papel que o eixo tem. É o ponto do eixo, a partir do nó, em que a
seção transversal da superfície desse papel volta a ser só a faixa do próprio eixo, sem a rua transversal e sem o arco
da esquina, e continua assim por pelo menos 1 m. É onde o app põe faixa de pedestres, linha de retenção ou o início de uma
ciclofaixa.

- `distancia`: m do nó, ao longo do eixo. `posicao`: m do início do eixo (já colado), para recortar com `trechoDaLinha`.
- `ponto` e `direcao`: o ponto do eixo e a direção dele ali, saindo do nó.
- `limites: [min, max]`: bordas da faixa do papel, em m na normal ESQUERDA de `direcao`. No braço `'atras'`, esquerda e
  direita do eixo se invertem, e os limites já vêm trocados.
- O braço que não sai da esquina em `recuoMaximo` m (padrão 60) ou antes do fim do eixo fica sem recuo naquele papel.

```ts
import { trechoDaLinha, faixaDeLinha } from '@thibezer/ui-components-kit/blocos';
// trecho do eixo entre 10 e 40 m do início, e uma faixa de 1,5 m à direita dele
const trecho = trechoDaLinha(eixo.pontos, 10, 40);
const anel = trecho && faixaDeLinha(trecho, -5.25, 1.5);
```

## Opções

| Opção | Padrão | O que faz |
| :--- | :--- | :--- |
| `papeis` | obrigatório | `[{ papel, raio?, canto?, acompanha? }]`, de dentro para fora |
| `colarPontas` | 3 | m, de 0 a 50 |
| `ajustes` | `[]` | `[{ ponto, raio?, canto?, papel? }]` |
| `toleranciaAjuste` | 4 | m |
| `passoArcoGraus` | 5 | passo angular dos arcos, de 1 a 45 |
| `maxEixos` | 2000 | acima disso, `{ ok: false, motivo: 'limite-eixos' }` |
| `recuoMaximo` | 60 | m, de 1 a 500: até onde procurar o fim da esquina de cada braço |

## Garantias

Nunca lança: entrada que não é lista, sem papéis válidos ou acima do teto devolve `{ ok: false, motivo }` (`entrada-invalida`, `sem-papeis`, `limite-eixos`, `erro-inesperado`); eixo degenerado ou faixa sem largura vira aviso e é ignorado. Determinístico. Peças soltas também exportadas: `concordarAnel`, `limparAnel`, `colarPontas`, `limparEixo`, `nosDaRede`.

Testes: `tests/rede-corredores.test.ts`.
