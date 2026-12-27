// Tênis de mesa — Regras (ITTF)
// - Set (game) até 11 pontos com 2 de vantagem
// - Partida em melhor de 3, 5 ou 7 sets
// - O saque muda a cada 2 pontos; a partir de 10-10, muda a cada ponto
// - Quem sacou primeiro num set recebe primeiro no seguinte
// - Troca de lado ao fim de cada set e, no set decisivo, quando alguém chega a 5 pontos

const CHAVE = 'placar_tenis_de_mesa';

const PONTOS_SET = 11;
const TROCA_SET_DECISIVO = 5;

const novoJogador = nome => ({ nome, pontos: 0, sets: 0 });

const PADRAO = {
  config: { melhorDe: 5 },
  times: { a: novoJogador('Jogador A'), b: novoJogador('Jogador B') },
  set: 1,
  parciais: [],
  saqueInicioSet: 'a',
  trocouNoDecisivo: false,
  encerrado: false,
};

const estado = Placar.carregar(CHAVE, PADRAO);
const historico = Placar.criarHistorico();

const $ = id => document.getElementById(id);
const setsParaVencer = () => Math.ceil(estado.config.melhorDe / 2);
const ehDecisivo = () => estado.set === estado.config.melhorDe;

function atualizar() {
  Placar.salvar(CHAVE, estado);
  render();
}

function alterar(fn) {
  historico.guardar(estado);
  fn();
  atualizar();
}

// Quem saca agora, calculado pelos pontos já jogados no set
function sacador() {
  const { a, b } = estado.times;
  const jogados = a.pontos + b.pontos;
  const vez = a.pontos >= 10 && b.pontos >= 10 ? jogados % 2 : Math.floor(jogados / 2) % 2;
  return vez === 0 ? estado.saqueInicioSet : Placar.outro(estado.saqueInicioSet);
}

// Saques restantes do sacador antes de trocar (1 ou 2)
function saquesRestantes() {
  const { a, b } = estado.times;
  if (a.pontos >= 10 && b.pontos >= 10) return 1;
  return 2 - ((a.pontos + b.pontos) % 2);
}

// ---------- Ações ----------

function ponto(t) {
  if (estado.encerrado) return Placar.aviso('Partida encerrada. Use "Novo jogo".');
  let msg = '';
  alterar(() => {
    const T = estado.times[t];
    const O = estado.times[Placar.outro(t)];
    T.pontos++;

    if (T.pontos >= PONTOS_SET && T.pontos - O.pontos >= 2) {
      estado.parciais.push([estado.times.a.pontos, estado.times.b.pontos]);
      T.sets++;
      if (T.sets === setsParaVencer()) {
        estado.encerrado = true;
        msg = `${T.nome} venceu a partida!`;
        return;
      }
      estado.set++;
      estado.times.a.pontos = estado.times.b.pontos = 0;
      estado.saqueInicioSet = Placar.outro(estado.saqueInicioSet);
      estado.trocouNoDecisivo = false;
      msg = `Set para ${T.nome}! Trocar de lado.`;
    } else if (ehDecisivo() && !estado.trocouNoDecisivo && T.pontos === TROCA_SET_DECISIVO) {
      estado.trocouNoDecisivo = true;
      msg = `${TROCA_SET_DECISIVO} pontos no set decisivo: trocar de lado.`;
    }
  });
  Placar.pulsarTime(t);
  if (msg) Placar.aviso(msg, 4500);
}

function definirSaque(t) {
  if (estado.encerrado) return;
  const { a, b } = estado.times;
  if (a.pontos + b.pontos > 0) {
    return Placar.aviso('O saque segue a regra automaticamente. Só dá para escolher no início do set.');
  }
  alterar(() => { estado.saqueInicioSet = t; });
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
  let txt = `Set ${estado.set}` + (ehDecisivo() ? ' · Decisivo' : '');
  const s = saquesRestantes();
  txt += ` · Saque: ${estado.times[sacador()].nome} (${s} ${s === 1 ? 'saque' : 'saques'})`;
  for (const t of ['a', 'b']) {
    const T = estado.times[t];
    const O = estado.times[Placar.outro(t)];
    if (T.pontos >= PONTOS_SET - 1 && T.pontos > O.pontos) {
      txt += T.sets === setsParaVencer() - 1 ? ` · Match point: ${T.nome}` : ` · Set point: ${T.nome}`;
    }
  }
  return txt;
}

function render() {
  Placar.preencherTimes(estado.times);
  Placar.marcarIndicador('saque', estado.encerrado ? null : sacador());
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
    trocar: () => alterar(() => Placar.trocarLados(estado, ['saqueInicioSet'])),
    novo: () => { if (Placar.confirmarNovo(estado, PADRAO, 'Começar uma nova partida?')) reiniciar(); },
    telaCheia: Placar.telaCheia,
  });
  render();
});
