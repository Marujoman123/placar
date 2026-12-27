// Beach tennis — Regras do Beach Tennis (ITF)
// - Jogado em duplas. Contagem do game igual à do tênis: 0, 15, 30, 40, game
// - SEM vantagem: em 40-40 ("iguais") joga-se um único ponto decisivo; quem vence, leva o game
// - Set: 6 games com 2 de vantagem; em 6-6, tie-break até 7 pontos com 2 de vantagem
// - Partida em set único ou em melhor de 3. Na melhor de 3, o 3º set pode ser substituído por um
//   match tie-break de 10 pontos (com 2 de vantagem), formato usado no circuito da ITF desde 2020
// - Não há segundo saque nem "let" no saque (não muda a contagem)
// - O saque alterna entre as duplas a cada game. No tie-break: quem seria o próximo a sacar faz
//   o 1º ponto, depois o saque alterna a cada 2 pontos
// - Troca de lado após o 1º, 3º, 5º... game de cada set e a cada 6 pontos no tie-break

const CHAVE = 'placar_beach_tenis';

const NOMES_PONTOS = ['0', '15', '30', '40'];
const GAMES_SET = 6;
const PONTOS_TIE_BREAK = 7;
const PONTOS_MATCH_TIE_BREAK = 10;

const novaDupla = nome => ({ nome, pontos: 0, games: 0, sets: 0 });

const PADRAO = {
  config: { melhorDe: 3, matchTB: true },
  times: { a: novaDupla('Dupla A'), b: novaDupla('Dupla B') },
  set: 1,
  parciais: [], // [gamesA, gamesB, pontosDoPerdedorNoTieBreak | null]; no match tie-break: [pontosA, pontosB]
  saque: 'a',
  tiebreak: false,
  saqueInicioTB: null,
  encerrado: false,
};

const estado = Placar.carregar(CHAVE, PADRAO);
const historico = Placar.criarHistorico();

const $ = id => document.getElementById(id);
const setsParaVencer = () => Math.ceil(estado.config.melhorDe / 2);
// O 3º set vira um match tie-break de 10 pontos
const matchTieBreak = () => estado.config.matchTB && estado.config.melhorDe === 3 && estado.set === 3;
const alvoTieBreak = () => (matchTieBreak() ? PONTOS_MATCH_TIE_BREAK : PONTOS_TIE_BREAK);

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

function comecarTieBreak(msgs) {
  estado.tiebreak = true;
  estado.saqueInicioTB = estado.saque;
  msgs.push(matchTieBreak() ? `Match tie-break (${PONTOS_MATCH_TIE_BREAK} pontos)` : 'Tie-break');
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
        if (matchTieBreak()) {
          // O match tie-break vale como o 3º set: guarda os pontos como parcial
          estado.parciais.push([estado.times.a.pontos, estado.times.b.pontos, null]);
          zerarPontos();
          estado.tiebreak = false;
          T.sets++;
          estado.encerrado = true;
          msgs.push(`${T.nome} venceu a partida!`);
          return;
        }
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

    // Sem vantagem: o 4º ponto sempre fecha o game (em 40-40, o ponto decisivo)
    if (T.pontos >= 4) ganharGame(t, msgs);
    else if (T.pontos === 3 && O.pontos === 3) msgs.push('Iguais: ponto decisivo');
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

  if (T.games >= GAMES_SET && T.games - O.games >= 2) {
    fecharSet(t, null, msgs);
    return;
  }
  if (T.games === GAMES_SET && O.games === GAMES_SET) comecarTieBreak(msgs);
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
  if (matchTieBreak()) comecarTieBreak(msgs);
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
  if (estado.tiebreak) return String(T);
  return NOMES_PONTOS[Math.min(T, 3)];
}

function textoStatus() {
  const { a, b } = estado.times;
  if (estado.encerrado) return `${a.sets > b.sets ? a.nome : b.nome} venceu a partida!`;

  // Texto curto: aparece também no centro do placar de jogo (OBS)
  if (matchTieBreak()) return `Match tie-break (${PONTOS_MATCH_TIE_BREAK})`;
  if (estado.tiebreak) return 'Tie-break';
  if (a.pontos === 3 && b.pontos === 3) return 'Ponto decisivo';
  return estado.config.melhorDe > 1 ? `Set ${estado.set}` : 'Set único';
}

function render() {
  Placar.preencherTimes(estado.times);
  for (const t of ['a', 'b']) Placar.secao(t).querySelector('.pontos').textContent = textoPontos(t);
  Placar.marcarIndicador('saque', estado.encerrado ? null : estado.saque);
  Placar.renderParciais($('parciais'), estado.parciais);
  Placar.mostrarConfig(estado);
  $('opcaoMatchTB').classList.toggle('oculto', estado.config.melhorDe !== 3);
  document.querySelectorAll('.stat-sets').forEach(el => el.classList.toggle('oculto', estado.config.melhorDe === 1));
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
