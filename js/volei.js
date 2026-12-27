// Vôlei — Regras Oficiais (FIVB)
// - Ponto por rally: quem vence o rally marca o ponto e ganha o saque
// - Set até 25 pontos com 2 de vantagem (sem limite); set decisivo (tie-break) até 15
// - Partida em melhor de 5 sets (ou melhor de 3)
// - Troca de lado ao fim de cada set e, no tie-break, quando uma equipe chega a 8 pontos
// - 2 pedidos de tempo por equipe em cada set
// - Quem sacou primeiro num set recebe primeiro no seguinte
//   (no tie-break há novo sorteio: toque em "Saque" antes do 1º ponto para escolher)

const CHAVE = 'placar_volei';

const PONTOS_SET = 25;
const PONTOS_TIE_BREAK = 15;
const TROCA_TIE_BREAK = 8;
const TEMPOS_POR_SET = 2;

const novoTime = nome => ({ nome, pontos: 0, sets: 0, tempos: TEMPOS_POR_SET });

const PADRAO = {
  config: { melhorDe: 5 },
  times: { a: novoTime('Time A'), b: novoTime('Time B') },
  set: 1,
  parciais: [],
  saque: 'a',
  saqueInicioSet: 'a',
  trocouNoTieBreak: false,
  encerrado: false,
};

const estado = Placar.carregar(CHAVE, PADRAO);
const historico = Placar.criarHistorico();

const $ = id => document.getElementById(id);
const setsParaVencer = () => Math.ceil(estado.config.melhorDe / 2);
const ehTieBreak = () => estado.set === estado.config.melhorDe;
const alvo = () => (ehTieBreak() ? PONTOS_TIE_BREAK : PONTOS_SET);

function atualizar() {
  Placar.salvar(CHAVE, estado);
  render();
}

function alterar(fn) {
  historico.guardar(estado);
  fn();
  atualizar();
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

    if (T.pontos >= alvo() && T.pontos - O.pontos >= 2) {
      estado.parciais.push([estado.times.a.pontos, estado.times.b.pontos]);
      T.sets++;
      if (T.sets === setsParaVencer()) {
        estado.encerrado = true;
        msg = `${T.nome} venceu a partida!`;
        return;
      }
      estado.set++;
      for (const time of Object.values(estado.times)) {
        time.pontos = 0;
        time.tempos = TEMPOS_POR_SET;
      }
      estado.saqueInicioSet = Placar.outro(estado.saqueInicioSet);
      estado.saque = estado.saqueInicioSet;
      estado.trocouNoTieBreak = false;
      msg = `Set para ${T.nome}! Trocar de lado.` + (ehTieBreak() ? ' Próximo: tie-break.' : '');
    } else if (ehTieBreak() && !estado.trocouNoTieBreak && T.pontos === TROCA_TIE_BREAK) {
      estado.trocouNoTieBreak = true;
      msg = `${TROCA_TIE_BREAK} pontos no tie-break: trocar de lado.`;
    }
  });
  Placar.pulsarTime(t);
  if (msg) Placar.aviso(msg, 4500);
}

function definirSaque(t) {
  if (estado.encerrado) return;
  alterar(() => {
    estado.saque = t;
    if (estado.times.a.pontos + estado.times.b.pontos === 0) estado.saqueInicioSet = t;
  });
}

function pedirTempo(t) {
  if (estado.encerrado) return;
  const time = estado.times[t];
  if (time.tempos <= 0) return Placar.aviso(`${time.nome} já usou os pedidos de tempo deste set.`);
  alterar(() => { time.tempos--; });
  Placar.aviso(`Tempo: ${time.nome} (30 segundos)`);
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
  return estado.parciais.length > 0 || a.pontos + b.pontos > 0;
}

// ---------- Tela ----------

function textoStatus() {
  const { a, b } = estado.times;
  if (estado.encerrado) {
    const [v, p] = a.sets > b.sets ? [a, b] : [b, a];
    return `${v.nome} venceu por ${v.sets} sets a ${p.sets}`;
  }
  let txt = `Set ${estado.set}` + (ehTieBreak() ? ` · Tie-break até ${PONTOS_TIE_BREAK}` : '');
  for (const t of ['a', 'b']) {
    const T = estado.times[t];
    const O = estado.times[Placar.outro(t)];
    if (T.pontos >= alvo() - 1 && T.pontos > O.pontos) {
      txt += T.sets === setsParaVencer() - 1 ? ` · Match point: ${T.nome}` : ` · Set point: ${T.nome}`;
    }
  }
  return txt;
}

function render() {
  Placar.preencherTimes(estado.times);
  Placar.marcarIndicador('saque', estado.encerrado ? null : estado.saque);
  Placar.renderParciais($('parciais'), estado.parciais);
  Placar.mostrarConfig(estado);

  for (const t of ['a', 'b']) {
    Placar.secao(t).querySelector('[data-acao="tempo"]').disabled = estado.encerrado || estado.times[t].tempos <= 0;
  }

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
    tempo: pedirTempo,
    desfazer,
    trocar: () => alterar(() => Placar.trocarLados(estado, ['saque', 'saqueInicioSet'])),
    novo: () => { if (Placar.confirmarNovo(estado, PADRAO, 'Começar uma nova partida?')) reiniciar(); },
    telaCheia: Placar.telaCheia,
  });
  render();
});
