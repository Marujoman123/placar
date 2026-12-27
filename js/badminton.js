// Badminton — Leis do Badminton (BWF)
// - Ponto por rally; game até 21 pontos com 2 de vantagem
//   Em 29-29, quem fizer o 30º ponto vence o game
// - Partida em melhor de 3 games
// - Quem vence o rally saca. Nas simples, saca do lado direito com pontuação par e do esquerdo com ímpar
// - Quem vence um game saca primeiro no seguinte
// - Intervalo de até 60 s quando um lado chega a 11 pontos
// - Troca de lado ao fim de cada game e, no 3º game, quando um lado chega a 11

const CHAVE = 'placar_badminton';

const PONTOS_GAME = 21;
const PONTOS_MAXIMO = 30;
const PONTOS_INTERVALO = 11;
const GAMES_PARA_VENCER = 2;

const novoJogador = nome => ({ nome, pontos: 0, games: 0 });

const PADRAO = {
  times: { a: novoJogador('Jogador A'), b: novoJogador('Jogador B') },
  game: 1,
  parciais: [],
  saque: 'a',
  intervaloFeito: false,
  encerrado: false,
};

const estado = Placar.carregar(CHAVE, PADRAO);
const historico = Placar.criarHistorico();

const $ = id => document.getElementById(id);

function atualizar() {
  Placar.salvar(CHAVE, estado);
  render();
}

function alterar(fn) {
  historico.guardar(estado);
  fn();
  atualizar();
}

function venceuGame(T, O) {
  return (T.pontos >= PONTOS_GAME && T.pontos - O.pontos >= 2) || T.pontos === PONTOS_MAXIMO;
}

// ---------- Ações ----------

function ponto(t) {
  if (estado.encerrado) return Placar.aviso('Partida encerrada. Use "Novo jogo".');
  let msg = '';
  alterar(() => {
    const T = estado.times[t];
    const O = estado.times[Placar.outro(t)];
    T.pontos++;
    estado.saque = t;

    if (venceuGame(T, O)) {
      estado.parciais.push([estado.times.a.pontos, estado.times.b.pontos]);
      T.games++;
      if (T.games === GAMES_PARA_VENCER) {
        estado.encerrado = true;
        msg = `${T.nome} venceu a partida!`;
        return;
      }
      estado.game++;
      estado.times.a.pontos = estado.times.b.pontos = 0;
      estado.intervaloFeito = false;
      msg = `Game para ${T.nome}! Trocar de lado.`;
    } else if (!estado.intervaloFeito && T.pontos === PONTOS_INTERVALO) {
      estado.intervaloFeito = true;
      msg = 'Intervalo de 60 segundos' + (estado.game === 3 ? ' e troca de lado.' : '.');
    }
  });
  Placar.pulsarTime(t);
  if (msg) Placar.aviso(msg, 4500);
}

function definirSaque(t) {
  if (estado.encerrado) return;
  alterar(() => { estado.saque = t; });
}

function desfazer() {
  if (!historico.desfazer(estado)) return Placar.aviso('Nada para desfazer');
  atualizar();
}

function reiniciar() {
  historico.limpar();
  Placar.reiniciar(estado, PADRAO);
  atualizar();
}

// ---------- Tela ----------

function textoStatus() {
  const { a, b } = estado.times;
  if (estado.encerrado) {
    const [v, p] = a.games > b.games ? [a, b] : [b, a];
    return `${v.nome} venceu por ${v.games} games a ${p.games}`;
  }
  let txt = `Game ${estado.game}`;
  if (a.pontos === PONTOS_MAXIMO - 1 && b.pontos === PONTOS_MAXIMO - 1) {
    return txt + ' · Ponto decisivo: quem fizer o 30º vence';
  }
  for (const t of ['a', 'b']) {
    const T = estado.times[t];
    const O = estado.times[Placar.outro(t)];
    if ((T.pontos >= PONTOS_GAME - 1 && T.pontos > O.pontos) || T.pontos === PONTOS_MAXIMO - 1) {
      txt += T.games === GAMES_PARA_VENCER - 1 ? ` · Match point: ${T.nome}` : ` · Game point: ${T.nome}`;
    }
  }
  return txt;
}

function render() {
  Placar.preencherTimes(estado.times);
  Placar.marcarIndicador('saque', estado.encerrado ? null : estado.saque);

  // Lado do saque (simples): pontuação do sacador par → direita, ímpar → esquerda
  for (const t of ['a', 'b']) {
    const el = Placar.secao(t).querySelector('.saque');
    const lado = estado.times[t].pontos % 2 === 0 ? 'direita' : 'esquerda';
    el.textContent = t === estado.saque && !estado.encerrado ? `Saque · ${lado}` : 'Saque';
  }

  Placar.renderParciais($('parciais'), estado.parciais);
  $('status').textContent = textoStatus();
}

// ---------- Início ----------

document.addEventListener('DOMContentLoaded', () => {
  Placar.ligarNomes(estado, () => Placar.salvar(CHAVE, estado));
  Placar.ligarCores(estado, atualizar);
  Placar.ligarSincronizacao(CHAVE, estado, render);
  Placar.ligarAcoes({
    ponto,
    saque: definirSaque,
    desfazer,
    trocar: () => alterar(() => Placar.trocarLados(estado, ['saque'])),
    novo: () => { if (Placar.confirmarNovo(estado, PADRAO, 'Começar uma nova partida?')) reiniciar(); },
    telaCheia: Placar.telaCheia,
  });
  render();
});
