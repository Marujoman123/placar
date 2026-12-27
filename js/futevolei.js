// Futevôlei — regras usadas pela CBFv/FIFv nas competições
// - Duplas; vôlei com os pés (sem usar as mãos), em quadra de areia
// - Ponto por rally: quem vence o rally marca o ponto e ganha o saque
// - Set de 18 pontos com 2 de vantagem (sem limite: 18-17 continua até abrir 2)
// - Partida em set único ou em melhor de 3; na melhor de 3, o 3º set (desempate) vai até 15
// - Regulamentos de torneio variam: dá para escolher 12, 15 ou 21 pontos e desligar a vantagem de 2
//   (aí o set termina ao chegar nos pontos, mesmo em 18-17)

const CHAVE = 'placar_futevolei';

const PONTOS_DESEMPATE = 15;

const novaDupla = nome => ({ nome, pontos: 0, sets: 0 });

const PADRAO = {
  config: { melhorDe: 1, pontosSet: 18, vantagem: true },
  times: { a: novaDupla('Dupla A'), b: novaDupla('Dupla B') },
  set: 1,
  parciais: [],
  saque: 'a',
  saqueInicioSet: 'a',
  encerrado: false,
};

const estado = Placar.carregar(CHAVE, PADRAO);
const historico = Placar.criarHistorico();

const $ = id => document.getElementById(id);
const setsParaVencer = () => Math.ceil(estado.config.melhorDe / 2);
const ehDesempate = () => estado.config.melhorDe === 3 && estado.set === 3;
const alvo = () => (ehDesempate() ? Math.min(PONTOS_DESEMPATE, estado.config.pontosSet) : estado.config.pontosSet);
const diferencaMinima = () => (estado.config.vantagem ? 2 : 1);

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

    if (T.pontos >= alvo() && T.pontos - O.pontos >= diferencaMinima()) {
      estado.parciais.push([estado.times.a.pontos, estado.times.b.pontos]);
      T.sets++;
      if (T.sets === setsParaVencer()) {
        estado.encerrado = true;
        msg = `${T.nome} venceu a partida!`;
        return;
      }
      estado.set++;
      estado.times.a.pontos = 0;
      estado.times.b.pontos = 0;
      estado.saqueInicioSet = Placar.outro(estado.saqueInicioSet);
      estado.saque = estado.saqueInicioSet;
      msg = `Set para ${T.nome}! Trocar de lado.` + (ehDesempate() ? ` Desempate até ${alvo()}.` : '');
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
    return estado.config.melhorDe > 1 ? `${v.nome} venceu por ${v.sets} sets a ${p.sets}` : `${v.nome} venceu!`;
  }
  // Texto curto: aparece também no centro do placar de jogo (OBS)
  const pontosDeSet = [];
  for (const t of ['a', 'b']) {
    const T = estado.times[t];
    const O = estado.times[Placar.outro(t)];
    if (T.pontos >= alvo() - 1 && T.pontos - O.pontos >= diferencaMinima() - 1 && T.pontos >= O.pontos) {
      pontosDeSet.push((T.sets === setsParaVencer() - 1 ? 'Match point: ' : 'Set point: ') + T.nome);
    }
  }
  if (pontosDeSet.length) return pontosDeSet.join(' · ');
  return estado.config.melhorDe > 1 ? `Set ${estado.set} · até ${alvo()}` : `Até ${alvo()}`;
}

function render() {
  Placar.preencherTimes(estado.times);
  Placar.marcarIndicador('saque', estado.encerrado ? null : estado.saque);
  Placar.renderParciais($('parciais'), estado.parciais);
  Placar.mostrarConfig(estado);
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
    tirar: t => {
      if (estado.encerrado || estado.times[t].pontos === 0) return;
      alterar(() => { estado.times[t].pontos--; });
    },
    saque: definirSaque,
    desfazer,
    trocar: () => alterar(() => Placar.trocarLados(estado, ['saque', 'saqueInicioSet'])),
    novo: () => { if (Placar.confirmarNovo(estado, PADRAO, 'Começar uma nova partida?')) reiniciar(); },
    telaCheia: Placar.telaCheia,
  });
  render();
});
