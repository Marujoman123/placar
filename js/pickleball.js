// Pickleball — Regras Oficiais (USA Pickleball)
//
// Pontuação (side-out):
// - Só a equipe que está sacando marca ponto. Se a equipe que recebe vence o rally, ela não
//   pontua: o saque passa para o parceiro ou para a outra equipe
// - Game até 11 pontos com 2 de vantagem (também existem games de 15 e de 21)
// - Partida em 1 game ou em melhor de 3
//
// Duplas:
// - A chamada do placar tem 3 números: pontos de quem saca – pontos de quem recebe – nº do sacador (1 ou 2)
// - Cada equipe tem 2 sacadores por vez. Se o 1º sacador perde o rally, saca o parceiro (2º sacador);
//   se o 2º perde, é "side out" e o saque vai para a outra equipe
// - No início de cada game a equipe que saca tem só 1 sacador, por isso o game começa em "0-0-2"
// - Depois do side out, saca primeiro o jogador que está do lado direito
// - Quando a equipe que saca marca ponto, o sacador troca de lado com o parceiro e saca de novo
//
// Simples:
// - A chamada tem 2 números. Saca do lado direito com pontuação par e do esquerdo com ímpar
// - Perdeu o rally sacando → side out
//
// Lados e tempos:
// - Troca de lado ao fim de cada game. No game decisivo (ou no game único), troca quando a primeira
//   equipe chega a 6 pontos (game de 11), 8 (game de 15) ou 11 (game de 21)
// - Pedidos de tempo de 1 min: 2 por game (games de 11 e 15) ou 3 (games de 21)
// - Quem sacou primeiro num game recebe primeiro no seguinte

const CHAVE = 'placar_pickleball';

const TROCA_DE_LADO = { 11: 6, 15: 8, 21: 11 };
const TEMPOS_POR_GAME = { 11: 2, 15: 2, 21: 3 };

const novoTime = (nome, j1, j2) => ({
  nome,
  pontos: 0,
  games: 0,
  tempos: 2,
  jogadores: [j1, j2],
  direita: 0, // índice (em jogadores) de quem está do lado direito
});

const PADRAO = {
  config: { jogadores: 2, alvo: 11, melhorDe: 1 },
  times: {
    a: novoTime('Equipe A', 'Jogador 1', 'Jogador 2'),
    b: novoTime('Equipe B', 'Jogador 3', 'Jogador 4'),
  },
  game: 1,
  parciais: [],
  sacando: 'a',    // equipe que saca
  servidor: 2,     // 1º ou 2º sacador da vez (duplas)
  sacadorIdx: 0,   // índice do jogador que saca
  primeiroSaqueDoGame: 'a',
  trocouNoMeio: false,
  encerrado: false,
  sideOuts: 0,     // contador: quando aumenta, o placar de jogo mostra a animação de side out
};

const estado = Placar.carregar(CHAVE, PADRAO);
const historico = Placar.criarHistorico();

const $ = id => document.getElementById(id);
const duplas = () => estado.config.jogadores === 2;
const alvo = () => estado.config.alvo;
const gamesParaVencer = () => Math.ceil(estado.config.melhorDe / 2);
const ehDecisivo = () => estado.game === estado.config.melhorDe;

function atualizar() {
  Placar.salvar(CHAVE, estado);
  render();
}

function alterar(fn) {
  historico.guardar(estado);
  fn();
  atualizar();
}

// Prepara o início de um game: placar zerado e a regra do "0-0-2"
function iniciarGame(equipeQueSaca) {
  for (const time of Object.values(estado.times)) {
    time.pontos = 0;
    time.tempos = TEMPOS_POR_GAME[alvo()];
  }
  estado.sacando = equipeQueSaca;
  estado.servidor = duplas() ? 2 : 1;
  estado.sacadorIdx = estado.times[equipeQueSaca].direita;
  estado.trocouNoMeio = false;
}

// ---------- Regras ----------

// A equipe t venceu o rally
function rally(t) {
  if (estado.encerrado) return Placar.aviso('Partida encerrada. Use "Novo jogo".');
  let msg = '';
  let pontuou = false;

  alterar(() => {
    const S = estado.times[estado.sacando];

    if (t === estado.sacando) {
      // Equipe que saca marca ponto; nas duplas o sacador troca de lado com o parceiro
      S.pontos++;
      pontuou = true;
      if (duplas()) S.direita = 1 - S.direita;

      const R = estado.times[Placar.outro(t)];
      if (S.pontos >= alvo() && S.pontos - R.pontos >= 2) {
        msg = fecharGame(t);
      } else if (ehDecisivo() && !estado.trocouNoMeio && S.pontos === TROCA_DE_LADO[alvo()]) {
        estado.trocouNoMeio = true;
        msg = `${S.pontos} pontos: trocar de lado.`;
      }
      return;
    }

    // Equipe que recebe venceu o rally: não pontua, só muda o saque
    if (duplas() && estado.servidor === 1) {
      estado.servidor = 2;
      estado.sacadorIdx = 1 - estado.sacadorIdx;
      msg = `2º sacador: ${S.jogadores[estado.sacadorIdx]}`;
    } else {
      estado.sacando = t;
      estado.servidor = 1;
      estado.sacadorIdx = estado.times[t].direita;
      estado.sideOuts = (estado.sideOuts || 0) + 1;
      msg = `Side out! Saque para ${estado.times[t].nome}`;
    }
  });

  if (pontuou) Placar.pulsarTime(t);
  if (msg) Placar.aviso(msg, pontuou ? 4500 : 2000);
}

function fecharGame(t) {
  const { a, b } = estado.times;
  estado.parciais.push([a.pontos, b.pontos]);
  const T = estado.times[t];
  T.games++;
  if (T.games === gamesParaVencer()) {
    estado.encerrado = true;
    return `${T.nome} venceu a partida!`;
  }
  estado.game++;
  estado.primeiroSaqueDoGame = Placar.outro(estado.primeiroSaqueDoGame);
  iniciarGame(estado.primeiroSaqueDoGame);
  return `Game para ${T.nome}! Trocar de lado.`;
}

// ---------- Ações ----------

// Escolhe a equipe que saca (para o início do jogo ou para corrigir)
function definirSaque(t) {
  if (estado.encerrado || t === estado.sacando) return;
  const { a, b } = estado.times;
  alterar(() => {
    if (a.pontos + b.pontos === 0 && estado.parciais.length === 0) {
      estado.primeiroSaqueDoGame = t;
      iniciarGame(t);
    } else {
      estado.sacando = t;
      estado.servidor = 1;
      estado.sacadorIdx = estado.times[t].direita;
    }
  });
}

// Corrige quem está em cada lado: troca os jogadores de lugar sem mudar a regra do saque
function trocarPosicoes(t) {
  if (!duplas()) return;
  alterar(() => {
    const j = estado.times[t].jogadores;
    [j[0], j[1]] = [j[1], j[0]];
  });
}

function pedirTempo(t) {
  if (estado.encerrado) return;
  const time = estado.times[t];
  if (time.tempos <= 0) return Placar.aviso(`${time.nome} já usou os pedidos de tempo deste game.`);
  alterar(() => { time.tempos--; });
  Placar.aviso(`Tempo: ${time.nome} (1 minuto)`);
}

function desfazer() {
  if (!historico.desfazer(estado)) return Placar.aviso('Nada para desfazer');
  atualizar();
}

// Recomeça mantendo nomes de equipes, jogadores e configurações (o "Novo jogo" já voltou os nomes ao padrão)
function reiniciar() {
  const jogadores = { a: estado.times.a.jogadores, b: estado.times.b.jogadores };
  historico.limpar();
  Placar.reiniciar(estado, PADRAO);
  estado.times.a.jogadores = jogadores.a;
  estado.times.b.jogadores = jogadores.b;
  iniciarGame('a');
  atualizar();
}

function emAndamento() {
  const { a, b } = estado.times;
  return estado.parciais.length > 0 || a.pontos + b.pontos > 0;
}

// ---------- Tela ----------

function ladoDoSacador() {
  const S = estado.times[estado.sacando];
  if (duplas()) return estado.sacadorIdx === S.direita ? 'direita' : 'esquerda';
  return S.pontos % 2 === 0 ? 'direita' : 'esquerda';
}

function nomeDoSacador() {
  const S = estado.times[estado.sacando];
  return duplas() ? S.jogadores[estado.sacadorIdx] : S.nome;
}

function chamada() {
  const S = estado.times[estado.sacando];
  const R = estado.times[Placar.outro(estado.sacando)];
  return `${S.pontos}-${R.pontos}` + (duplas() ? `-${estado.servidor}` : '');
}

function textoStatus() {
  const { a, b } = estado.times;
  if (estado.encerrado) {
    const [v, p] = a.games > b.games ? [a, b] : [b, a];
    return estado.config.melhorDe > 1
      ? `${v.nome} venceu por ${v.games} games a ${p.games}`
      : `${v.nome} venceu!`;
  }
  let txt = estado.config.melhorDe > 1 ? `Game ${estado.game} · ` : '';
  txt += `Saque: ${nomeDoSacador()} (${ladoDoSacador()})`;

  // Só quem saca pode fechar o game
  const S = estado.times[estado.sacando];
  const R = estado.times[Placar.outro(estado.sacando)];
  if (S.pontos >= alvo() - 1 && S.pontos > R.pontos) {
    txt += S.games === gamesParaVencer() - 1 ? ` · Match point: ${S.nome}` : ` · Game point: ${S.nome}`;
  }
  return txt;
}

// Animação de side out no placar de jogo. Só anima quando o contador AUMENTA
// (não anima ao abrir a página, ao desfazer nem ao começar um jogo novo).
let sideOutsVistos = null;

function reiniciarAnimacao(el, classe) {
  el.classList.remove(classe);
  void el.offsetWidth; // força o navegador a recomeçar a animação
  el.classList.add(classe);
}

function animarSideOut(t) {
  reiniciarAnimacao($('faixaSideOut'), 'ativa');
  reiniciarAnimacao(Placar.secao(t), 'sideout');
}

function verificarSideOut() {
  const n = estado.sideOuts || 0;
  if (sideOutsVistos !== null && n > sideOutsVistos && !estado.encerrado) animarSideOut(estado.sacando);
  sideOutsVistos = n;
}

function render() {
  Placar.preencherTimes(estado.times);
  Placar.marcarIndicador('saque', estado.encerrado ? null : estado.sacando);
  Placar.renderParciais($('parciais'), estado.parciais);
  Placar.mostrarConfig(estado);

  $('chamada').textContent = estado.encerrado ? 'Fim' : chamada();
  $('chamadaRotulo').textContent = duplas()
    ? 'quem saca · quem recebe · nº do sacador'
    : 'quem saca · quem recebe';

  for (const t of ['a', 'b']) {
    const time = estado.times[t];
    const sec = Placar.secao(t);

    // Quadra: quem está em cada lado e quem está sacando
    sec.querySelector('.quadra').classList.toggle('oculto', !duplas());
    sec.querySelector('.btn-posicoes').classList.toggle('oculto', !duplas());
    for (const linha of sec.querySelectorAll('.posicao')) {
      const idx = linha.dataset.lado === 'direita' ? time.direita : 1 - time.direita;
      const input = linha.querySelector('.jogador');
      input.dataset.idx = idx;
      if (document.activeElement !== input) input.value = time.jogadores[idx];
      const saca = !estado.encerrado && t === estado.sacando && idx === estado.sacadorIdx;
      linha.classList.toggle('sacando', saca);
    }

    // Placar de jogo (OBS): nome de quem saca e "Saque" abaixo do nome da equipe
    const saca = !estado.encerrado && t === estado.sacando;
    sec.querySelector('.sacador-compacto').textContent = saca && duplas() ? nomeDoSacador() : '';
    sec.querySelector('.saque-compacto').classList.toggle('visivel', saca);

    sec.querySelector('.stat-games').classList.toggle('oculto', estado.config.melhorDe === 1);
    sec.querySelector('[data-acao="tempo"]').disabled = estado.encerrado || time.tempos <= 0;
  }

  $('status').textContent = textoStatus();
  verificarSideOut();
}

// ---------- Início ----------

function ligarJogadores() {
  document.querySelectorAll('.time .jogador').forEach(input => {
    input.addEventListener('input', () => {
      const t = input.closest('.time').dataset.time;
      estado.times[t].jogadores[Number(input.dataset.idx)] = input.value;
      Placar.salvar(CHAVE, estado);
      $('status').textContent = textoStatus();
    });
  });
}

document.addEventListener('DOMContentLoaded', () => {
  Placar.ligarNomes(estado, () => Placar.salvar(CHAVE, estado));
  Placar.ligarCores(estado, atualizar);
  Placar.ligarSincronizacao(CHAVE, estado, render);
  ligarJogadores();
  Placar.ligarConfig(estado, { emAndamento, reiniciar });
  Placar.ligarAcoes({
    rally,
    saque: definirSaque,
    tempo: pedirTempo,
    posicoes: trocarPosicoes,
    desfazer,
    trocar: () => alterar(() => Placar.trocarLados(estado, ['sacando', 'primeiroSaqueDoGame'])),
    novo: () => { if (Placar.confirmarNovo(estado, PADRAO, 'Começar um novo jogo?')) reiniciar(); },
    telaCheia: Placar.telaCheia,
  });
  render();
});
