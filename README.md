# Pal Breeding — grafo de combinações

Ferramenta web para descobrir **como chegar de um Pal a outro cruzando**. Você
informa o pal que já tem (semente) e o que quer (alvo); o site calcula a linhagem
mais curta e desenha o grafo dos cruzamentos.

Tudo roda no navegador, sem backend e sem dependências — os dados do jogo vão
junto no bundle (~45 KB).

```mermaid
flowchart TD
    A["Lamball<br/><i>semente</i>"] --> J1(("+"))
    P1["Prixter Lux"] --> J1
    J1 --> B["Chillet Ignis"]
    B --> J2(("+"))
    P2["Whalaska"] --> J2
    J2 --> C["Whalaska Ignis"]
    C --> J3(("+"))
    P3["Jormuntide"] --> J3
    J3 --> D["Anubis<br/><i>alvo</i>"]
```

## Rodando

Não precisa instalar nada — só Node para o servidor estático:

```bash
node tools/serve.js
```

Abra <http://localhost:5174>.

A pasta `web/` é estática pura e não usa `fetch` nem ES modules (os dados vêm
como script comum), então abrir `web/index.html` direto pelo `file://` também
funciona. A verificação deste repositório foi feita servindo por HTTP.

## Funcionalidades

- **Grafo da linhagem** — espinha vertical com os pals que passam pela sua mão
  (semente → … → alvo) e os parceiros entrando por cada junção de cruzamento.
- **Troca de parceiro** — quando vários parceiros produzem o mesmo filhote, o nó
  fica clicável e abre um seletor com todas as opções, com filtro por nome.
- **Passo a passo** em texto, com botão de copiar o roteiro.
- **Todos os pares que geram o alvo**, ordenados pelos pais de tier mais baixo.
- **Combos especiais destacados** — os cruzamentos com receita fixa aparecem
  marcados, no grafo e na lista.
- **Busca tolerante a erro de digitação** — `Frostalion` acha `Frostallion`.
- **Link compartilhável** — o estado vai no hash: `#Lamball/Anubis`.

## Como funciona

### O algoritmo de cruzamento

É o mesmo do jogo, reproduzido a partir dos dados de `data/pals-core.json`:

1. Se o par tem uma **combinação especial** cadastrada (respeitando o gênero
   exigido, quando houver), o filho é o dessa receita.
2. Senão, se os dois pais são da **mesma espécie**, o filho é a própria espécie.
3. Senão, o filho é o pal cujo `combiRank` é o mais próximo da média dos pais —
   `Y[(rankA + rankB + 1) >> 1]` —, desempatando por `combiPriority`.

### A busca de caminho

O caminho assume que você mantém **um** pal na mão: cruza com um parceiro, fica
com o filhote, repete. Isso é um BFS no grafo dirigido `X --(parceiro Y)--> breed(X,Y)`.

Como existem vários caminhos do mesmo tamanho, a busca roda em **duas fases**:

1. O BFS marca a profundidade de cada pal e guarda *todas* as arestas de nível
   (de profundidade `k` para `k+1`), com os parceiros de cada uma.
2. A reconstrução volta do alvo até a semente escolhendo, a cada passo, o
   antecessor cujo melhor parceiro tem o `combiRank` mais alto.

Sem a fase 2 o BFS devolveria um caminho arbitrário entre os de mesmo tamanho.

## Estrutura

| Arquivo | Papel |
|---|---|
| `web/index.html` | Página |
| `web/engine.js` | Engine de cruzamento (`breed`, `resolve`, `suggest`, `parentPairsFor`) |
| `web/pathfinder.js` | BFS em duas fases |
| `web/graph.js` | Renderização do grafo em SVG |
| `web/app.js` | Formulário, painéis, seletor de parceiro, deep link |
| `web/style.css` | Estilos |
| `web/pal-data.js` | **Gerado** — não edite à mão |
| `data/pals-core.json` | Dados do jogo: 297 pals, 250 combos especiais |
| `breeding.js` | Engine de referência em Node, com CLI |
| `path-finder.js` | Busca de caminho em Node, com CLI |
| `tools/build-data.js` | Gera `web/pal-data.js` a partir do JSON |
| `tools/verify.js` | Confere o engine do browser contra `breeding.js` |
| `tools/serve.js` | Servidor estático da pasta `web/` |

As duas CLIs funcionam sozinhas:

```bash
node breeding.js Lamball Cattiva
node path-finder.js Lamball Anubis
```

Depois de mexer em `data/pals-core.json`, regenere o bundle:

```bash
node tools/build-data.js
```

`node breeding.js --tree` gera `data/all-combinations.json` com todos os pares de
pais de cada filho. É um artefato de 1,8 MB que nada no projeto consome, então
fica fora do repositório.

## Verificação

```bash
node tools/verify.js
```

Carrega os scripts do browser num shim de `window` e checa:

- os **44.253** pares de `breed()` contra o engine de referência — 0 divergências;
- `resolve()` por id, nome exato, prefixo e substring;
- `suggest()` corrigindo erros de digitação;
- caminhos de exemplo: encadeamento correto e cada parceiro listado realmente
  gerando o filhote declarado;
- alcançabilidade a partir de uma semente comum.

## Dados

`data/pals-core.json` traz 297 pals e 250 combinações especiais, extraídos dos
dados de jogo publicados pelo [palworld.gg](https://palworld.gg). Palworld é da
Pocketpair — este é um projeto de fã, sem qualquer vínculo com a desenvolvedora.

## Ressalvas

- Os dados são da versão atual do jogo, já com as variantes elementais. Como o
  algoritmo interpola por `combiRank` sobre **todos** os pals existentes, vários
  resultados divergem de guias antigos (ex.: Quivern + Rushoar não dá mais Anubis,
  dá Robinquill Terra).
- `combiRank` é índice de tier, não de raridade real. A ordenação por "mais
  fácil" é heurística — não mede quão fácil é achar o pal no mapa.
- Os 11 colabs da Terraria (slimes, Eye of Cthulhu, etc.) não são criáveis por
  cruzamento e aparecem corretamente como inalcançáveis.
- A busca não modela gênero nem custo de tempo: ela minimiza o **número de
  cruzamentos**, não o esforço real.
