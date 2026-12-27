// Tênis — Regras do Tênis (ITF)
// - Pontos no game: 0, 15, 30, 40, game. Em 40-40 ("iguais"), é preciso vantagem + 1 ponto
// - Set: 6 games com 2 de vantagem; em 6-6, tie-break até 7 pontos com 2 de vantagem
//   Opcional: no set decisivo, tie-break de 10 pontos em 6-6 (regra dos Grand Slams)
// - Partida em melhor de 3 ou de 5 sets
// - O saque alterna a cada game. No tie-break: quem seria o próximo a sacar faz o 1º ponto,
//   depois o saque alterna a cada 2 pontos. Quem sacou primeiro no tie-break recebe no game seguinte
// - Troca de lado após o 1º, 3º, 5º... game de cada set e a cada 6 pontos no tie-break

const CHAVE = 'placar_tenis';

const NOMES_PONTOS = ['0', '15', '30', '40'];

const novoJogador = nome => ({ nome, pontos: 0, games: 0, sets: 0 });

const PADRAO = {
  config: { melhorDe: 3, superTB: false },
  times: { a: novoJogador('Jogador A'), b: novoJogador('Jogador B') },
  set: 1,
  parciais: [], // [gamesA, gamesB, pontosDoPerdedorNoTieBreak | null]
  saque: 'a',
  tiebreak: false,
  saqueInicioTB: null,
  encerrado: false,
};

const estado = Placar.carregar(CHAVE, PADRAO);
const historico = Placar.criarHistorico();

const $ = id => document.getElementById(id);
const setsParaVencer = () => Math.ceil(estado.config.melhorDe / 2);
const superTieBreak = () => estado.config.superTB && estado.set === estado.config.melhorDe;
const alvoTieBreak = () => (superTieBreak() ? 10 : 7);

function atualizar() {
  Placar.salvar(CHAVE, estado);
  render();
}

function alterar(fn) {
  historico.guardar(estado);
  fn();
  atualizar();
}

// No tie-break: ponto 0 → quem começou; pontos 1-2 → o outro; 3-4 → quem começou...
function sacadorTieBreak(pontosJogados) {
  const primeiro = estado.saqueInicioTB;
  return Math.floor((pontosJogados + 1) / 2) % 2 === 0 ? primeiro : Placar.outro(primeiro);
}

function zerarPontos() {
  estado.times.a.pontos = 0;
  estado.times.b.pontos = 0;
}

// ---------- Regras ----------

function ponto(t) {
  if (estado.encerrado) return Placar.aviso('Partida encerrada. Use "Novo jogo".');
  const msgs = [];
  alterar(() => {
    const T = estado.times[t];
    const O = estado.times[Placar.outro(t)];
    T.pontos++;

    if (estado.tiebreak) {
      if (T.pontos >= alvoTieBreak() && T.pontos - O.pontos >= 2) {
        const pontosPerdedor = O.pontos;
        T.games++;
        zerarPontos();
        estado.tiebreak = false;
        estado.saque = Placar.outro(estado.saqueInicioTB);
        fecharSet(t, pontosPerdedor, msgs);
      } else {
        const jogados = T.pontos + O.pontos;
        estado.saque = sacadorTieBreak(jogados);
        if (jogados % 6 === 0) msgs.push('Trocar de lado');
      }
      return;
    }

    // Iguais (40-40): mantém os números pequenos
    if (T.pontos >= 3 && T.pontos === O.pontos) {
      T.pontos = O.pontos = 3;
      return;
    }
    if (T.pontos >= 4 && T.pontos - O.pontos >= 2) ganharGame(t, msgs);
  });
  Placar.pulsarTime(t);
  if (msgs.length) Placar.aviso(msgs.join(' · '), 4000);
}

function ganharGame(t, msgs) {
  const T = estado.times[t];
  const O = estado.times[Placar.outro(t)];
  T.games++;
  zerarPontos();
  estado.saque = Placar.outro(estado.saque);

  if (T.games >= 6 && T.games - O.games >= 2) {
    fecharSet(t, null, msgs);
    return;
  }
  if (T.games === 6 && O.games === 6) {
    estado.tiebreak = true;
    estado.saqueInicioTB = estado.saque;
    msgs.push(superTieBreak() ? 'Super tie-break (10 pontos)' : 'Tie-break');
  }
  if ((T.games + O.games) % 2 === 1) msgs.push('Trocar de lado');
}

function fecharSet(t, pontosPerdedorTB, msgs) {
  const { a, b } = estado.times;
  const totalGames = a.games + b.games;
  estado.parciais.push([a.games, b.games, pontosPerdedorTB]);
  a.games = b.games = 0;

  const T = estado.times[t];
  T.sets++;
  if (T.sets === setsParaVencer()) {
    estado.encerrado = true;
    msgs.push(`${T.nome} venceu a partida!`);
    return;
  }
  estado.set++;
  msgs.push(`Set para ${T.nome}!` + (totalGames % 2 === 1 ? ' Trocar de lado.' : ''));
}

// ---------- Ações ----------

function definirSaque(t) {
  if (estado.encerrado) return;
  alterar(() => {
    estado.saque = t;
    if (estado.tiebreak && estado.times.a.pontos + estado.times.b.pontos === 0) estado.saqueInicioTB = t;
  });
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

function emAndamento() {
  const { a, b } = estado.times;
  return estado.parciais.length > 0 || a.games + b.games + a.pontos + b.pontos > 0;
}

// ---------- Tela ----------

function textoPontos(t) {
  const T = estado.times[t].pontos;
  const O = estado.times[Placar.outro(t)].pontos;
  if (estado.tiebreak) return String(T);
  if (T >= 3 && O >= 3) return T > O ? 'AD' : '40';
  return NOMES_PONTOS[T];
}

function textoStatus() {
  const { a, b } = estado.times;
  if (estado.encerrado) return `${a.sets > b.sets ? a.nome : b.nome} venceu a partida!`;

  let txt = `Set ${estado.set}`;
  if (estado.tiebreak) txt += superTieBreak() ? ' · Super tie-break (10)' : ' · Tie-break';
  else if (a.pontos >= 3 && b.pontos >= 3) {
    txt += a.pontos === b.pontos ? ' · Iguais' : ` · Vantagem: ${a.pontos > b.pontos ? a.nome : b.nome}`;
  }
  return txt;
}

function render() {
  Placar.preencherTimes(estado.times);
  for (const t of ['a', 'b']) Placar.secao(t).querySelector('.pontos').textContent = textoPontos(t);
  Placar.marcarIndicador('saque', estado.encerrado ? null : estado.saque);
  Placar.renderParciais($('parciais'), estado.parciais);
  Placar.mostrarConfig(estado);
  $('status').textContent = textoStatus();
}

// ---------- Início ----------

document.addEventListener('DOMContentLoaded', () => {
  Placar.ligarNomes(estado, () => Placar.salvar(CHAVE, estado));
  Placar.ligarCores(estado, atualizar);
  Placar.ligarSincronizacao(CHAVE, estado, render);
  Placar.ligarConfig(estado, { emAndamento, reiniciar });
  Placar.ligarAcoes({
    ponto,
    saque: definirSaque,
    desfazer,
    trocar: () => alterar(() => Placar.trocarLados(estado, ['saque', 'saqueInicioTB'])),
    novo: () => { if (Placar.confirmarNovo(estado, PADRAO, 'Começar uma nova partida?')) reiniciar(); },
    telaCheia: Placar.telaCheia,
  });
  render();
});
