# Placar

Placares de vários esportes, seguindo as regras oficiais. Feito em HTML, CSS e JavaScript puro, sem dependências e sem build. Roda direto no GitHub Pages.

## Esportes

| Página | Regras implementadas |
|---|---|
| `futebol.html` | 2×45 min com acréscimos, prorrogação 2×15, pênaltis, cartões amarelos e vermelhos (IFAB) |
| `futsal.html` | 2×20 min regressivos, faltas acumuladas (tiro livre direto a partir da 6ª), tempo técnico, prorrogação 2×5 (FIFA) |
| `basquete.html` | 4×10 min, +1/+2/+3, faltas coletivas com bônus, pedidos de tempo, prorrogação de 5 min, posse alternada (FIBA) |
| `volei.html` | Sets de 25, tie-break de 15, 2 de vantagem, saque, 2 tempos por set, melhor de 3 ou 5 (FIVB) |
| `tenis.html` | 0-15-30-40, iguais/vantagem, games, sets, tie-break (e super tie-break opcional), ordem de saque (ITF) |
| `tenis-de-mesa.html` | Sets de 11, saque a cada 2 pontos (a cada 1 em 10-10), melhor de 3, 5 ou 7 (ITTF) |
| `badminton.html` | Games de 21 (limite 30), melhor de 3, lado do saque, intervalo aos 11 (BWF) |
| `pickleball.html` | Side-out (só quem saca pontua), chamada de 3 números nas duplas, 1º/2º sacador, início em 0-0-2, posições e lado do saque, games de 11/15/21, troca de lado no meio do game decisivo (USA Pickleball) |
| `simples.html` | Contador livre com cronômetro |

Todos têm **Desfazer**, **Trocar lados**, **Novo jogo**, **Tela cheia** e avisos automáticos (fim de set, troca de lado, bônus etc.). O placar fica salvo no navegador.

## Placar na transmissão (OBS Studio)

Quando a janela tem até **300 px de altura**, ou quando a URL termina em **`?obs`**, a página vira uma barra compacta (nomes, pontos e relógio) com **fundo transparente** e sem botões.

1. No OBS: **Fontes > + > Navegador**.
2. URL: `https://SEU-USUARIO.github.io/placar/volei.html?obs` (troque pelo esporte).
3. Largura e altura: por exemplo **800 × 100**.

Abas do mesmo placar abertas **no mesmo navegador** ficam sincronizadas: o que você marca em uma aparece na outra.

> O OBS usa um navegador próprio. Para controlar o placar e ver o resultado na fonte do OBS, abra a página de controle (sem `?obs`) em **Exibir > Docas > Docas de navegador personalizadas** dentro do próprio OBS. *A sincronização entre a doca e a fonte ainda precisa ser testada no OBS.*

## Estrutura

```
index.html            Menu de esportes
<esporte>.html        Tela de cada esporte
js/<esporte>.js       Regras de cada esporte (um arquivo por esporte)
js/comum.js           Funções compartilhadas: salvar, desfazer, cronômetro, avisos
css/comum.css         Visual compartilhado
```

Cada esporte é independente: mexer em `js/volei.js` não afeta os outros. As regras ficam descritas no comentário do topo de cada arquivo, e os números (pontos por set, minutos etc.) ficam em constantes no começo.

### Adicionar um esporte

1. Copie o par mais parecido (ex.: `volei.html` + `js/volei.js`).
2. Troque `CHAVE`, as constantes e as regras na função `ponto`.
3. Adicione um card em `index.html`.

No HTML, `data-acao="x"` chama a função `x` ao clicar, e `data-campo="y"` mostra `estado.times.<a|b>.y`.

## Rodar localmente

Abra o `index.html` no navegador.

## Publicar no GitHub Pages

```bash
git remote add origin https://github.com/SEU-USUARIO/placar.git
git push -u origin main
```

Depois, no GitHub: **Settings > Pages > Source: Deploy from a branch > main / (root)**.

O site vai ficar em `https://SEU-USUARIO.github.io/placar/`.
