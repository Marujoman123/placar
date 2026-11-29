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
| `relogio-xadrez.html` | Relógio de xadrez e damas (FIDE art. 6): tela dividida em dois botões, quem joga com as pretas inicia o relógio das brancas, incremento Fischer, Bronstein, atraso simples ou tempo fixo por lance, queda de bandeira, tela sempre acesa |
| `simples.html` | Contador livre com cronômetro |

Todos têm **Desfazer**, **Trocar lados**, **Novo jogo**, **Tela cheia** e avisos automáticos (fim de set, troca de lado, bônus etc.). O placar fica salvo no navegador.

## Placar de jogo (OBS Studio)

Quando a janela tem até **300 px de altura**, ou quando a URL tem **`?obs`**, a página vira o **placar de jogo**: uma barra (nomes, pontos e relógio) com **fundo transparente** e sem botões.

O OBS tem um navegador próprio e não enxerga o que você marca no Chrome. A ponte é o **servidor WebSocket do próprio OBS** (vem no OBS 28 ou mais novo, sem custo e sem serviço externo):

1. No OBS: **Ferramentas > Configurações do servidor WebSocket**. Marque **Ativar servidor WebSocket** e copie a senha em **Mostrar informações de conexão**.
2. No placar (no Chrome do mesmo PC, ou numa doca do OBS em **Docas > Docas de navegador personalizadas**), clique em **📡 OBS**, cole a senha e marque **Enviar este placar para o OBS**.
3. Clique em **Copiar link** e crie no OBS uma fonte **Navegador** com esse link, tamanho **1200 × 200**.

O link da fonte fica assim: `https://SEU-USUARIO.github.io/placar/pickleball.html?obs&senha=SENHA` (com `&porta=N` se a porta não for 4455).

- Cada esporte tem seu próprio link. A fonte mostra o placar do esporte daquele link.
- Se a fonte for recarregada, ela pede o placar atual para a página de controle.
- Use **🔌 Testar conexão** no painel 📡 OBS: ele confere, passo a passo, a permissão do navegador, se o OBS foi encontrado, se a senha foi aceita e se a fonte do placar respondeu.
- **Chrome bloqueando:** sites da internet (como o github.io) precisam da permissão **Apps neste dispositivo** / **Rede local** para falar com o OBS. Quando o Chrome perguntar, escolha **Permitir**. Se já tiver bloqueado: ícone à esquerda do endereço › **Configurações do site** › **Apps neste dispositivo** › **Permitir**. Outra opção é abrir a página de controle numa doca do OBS (**Docas › Docas de navegador personalizadas**), que não tem esse bloqueio.
- **Senha:** se a senha do WebSocket mudar no OBS, copie o link da fonte de novo. Com a senha errada, a fonte mostra um aviso vermelho pequeno no canto.
- A senha fica salva só no seu navegador e no link da fonte. Não compartilhe o link.

Abas do mesmo placar abertas **no mesmo navegador** também ficam sincronizadas entre si.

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
