# Placar

Marcador de placar simples em HTML, CSS e JavaScript puro, sem dependências e sem build.

## Funções

- Pontos para dois times (botões **+** / **−**, ou toque no número para somar)
- Nomes dos times editáveis
- Cronômetro com iniciar, pausar e zerar
- Trocar lados, zerar placar, tela cheia
- O placar fica salvo no navegador (continua igual depois de recarregar a página)

### Atalhos de teclado

| Tecla | Ação |
|---|---|
| Q / A | +1 / −1 Time A |
| P / L | +1 / −1 Time B |
| Espaço | Iniciar/pausar cronômetro |

## Rodar localmente

Abra o `index.html` no navegador.

## Publicar no GitHub Pages

```bash
git init
git add .
git commit -m "feat: placar inicial"
git branch -M main
git remote add origin https://github.com/SEU-USUARIO/placar.git
git push -u origin main
```

Depois, no GitHub: **Settings > Pages > Source: Deploy from a branch > main / (root)**.

O site vai ficar em `https://SEU-USUARIO.github.io/placar/`.
