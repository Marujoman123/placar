// Handebol — Regras do Jogo (IHF)
// - 2 tempos de 30 min (relógio progressivo: 0→30 no 1º tempo, 30→60 no 2º), intervalo de 15 min.
//   Categorias de base usam tempos menores (25 ou 20 min)
// - Gol vale 1
// - Exclusão de 2 minutos: a equipe joga com um a menos até o tempo acabar. As exclusões correm
//   junto com o relógio do jogo (param quando o relógio para). Cartão vermelho (desqualificação)
//   também deixa a equipe com um a menos por 2 minutos. 3ª exclusão do mesmo jogador = vermelho
// - Pedido de tempo da equipe (1 min): até 3 por jogo, no máximo 2 em cada tempo e só 1 nos
//   últimos 5 minutos do tempo normal. Não há pedido de tempo na prorrogação
// - Empate quando precisa de vencedor: prorrogação de 2×5 min; persistindo o empate, nova
//   prorrogação de 2×5 min; depois, tiros de 7 metros (5 por equipe e, se empatar, alternados)

const CHAVE = 'placar_handebol';

const SEG_EXCLUSAO = 2 * 60;
const TEMPOS_POR_JOGO = 3;
const TEMPOS_POR_TEMPO = 2;
const ULTIMOS_MINUTOS = 5;

// duracao em minutos; "inicio" = minuto mostrado no relógio no começo do período
const periodos = () => {
  const d = estado.config.duracao;
  return [
    { nome: '1º tempo', duracao: d, inicio: 0, tempos: 1 },
    { nome: 'Intervalo' },
    { nome: '2º tempo', duracao: d, inicio: d, tempos: 2, final: true },
    { nome: 'Prorrogação 1 · 1º tempo', duracao: 5, inicio: 2 * d },
    { nome: 'Prorrogação 1 · 2º tempo', duracao: 5, inicio: 2 * d + 5 },
    { nome: 'Prorrogação 2 · 1º tempo', duracao: 5, inicio: 2 * d + 10 },
    { nome: 'Prorrogação 2 · 2º tempo', duracao: 5, inicio: 2 * d + 15 },
    { nome: 'Tiros de 7 metros', setes: true },
    { nome: 'Fim de jogo', fim: true },
  ];
};

const novoTime = nome => ({
  nome, gols: 0, setes: 0, exclusoes: [], totalExclusoes: 0, vermelhos: 0,
  temposUsados: 0, temposNoTempo: 0, temposNosUltimos: 0,
  emQuadra: 7, mostrarExclusao: '',
});

const PADRAO = {
  config: { duracao: 30 },
  times: { a: novoTime('Time A'), b: novoTime('Time B') },
  periodo: 0,
  segundos: 0, // segundos jogados no período
};

const estado = Placar.carregar(CHAVE, PADRAO);
const historico = Placar.criarHistorico();
const cronometro = Placar.criarCronometro({
  obter: () => estado.segundos,
  definir: s => {
    const p = periodo();
    estado.segundos = Math.min(s, (p.duracao || 0) * 60);
    // As exclusões correm junto com o relógio do jogo
    for (const time of Object.values(estado.times)) {
      const antes = time.exclusoes.length;
      time.exclusoes = time.exclusoes.map(r => r - 1).filter(r => r > 0);
      if (time.exclusoes.length < antes) Placar.aviso(`${time.nome}: fim da exclusão, o jogador pode voltar.`);
    }
    if (p.duracao && estado.segundos >= p.duracao * 60) {
      cronometro.pausar();
      const { a, b } = estado.times;
      let msg = `Fim do ${p.nome}`;
      if (p.final && a.gols === b.gols) msg += ' — empate: se precisar de vencedor, prorrogação de 2×5 min';
      Placar.aviso(msg, 5000);
    }
  },
  aoAtualizar: atualizar,
});

const $ = id => document.getElementById(id);
const periodo = () => periodos()[estado.periodo];
const emJogo = () => periodo().duracao !== undefined;
const FIM = () => periodos().length - 1;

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

function gol(t, delta) {
  const p = periodo();
  if (p.fim) return Placar.aviso('Jogo encerrado. Use "Novo jogo".');
  if (!emJogo() && !p.setes) return Placar.aviso('Bola parada: avance para o próximo período.');
  const campo = p.setes ? 'setes' : 'gols';
  const time = estado.times[t];
  if (time[campo] + delta < 0) return;
  alterar(() => { time[campo] += delta; });
  if (delta > 0) Placar.pulsarTime(t);
}

function exclusao(t, vermelho = false) {
  if (!emJogo()) return Placar.aviso('Exclusões só durante o tempo de jogo.');
  const time = estado.times[t];
  alterar(() => {
    time.exclusoes.push(SEG_EXCLUSAO);
    if (vermelho) time.vermelhos++;
    else time.totalExclusoes++;
  });
  Placar.aviso(`${time.nome}: ${vermelho ? 'cartão vermelho' : 'exclusão de 2 min'} → ${7 - time.exclusoes.length} em quadra.`);
}

function pedirTempo(t) {
  const p = periodo();
  const time = estado.times[t];
  if (!p.tempos) return Placar.aviso('Não há pedido de tempo neste período.');
  if (time.temposUsados >= TEMPOS_POR_JOGO) return Placar.aviso(`${time.nome} já usou os ${TEMPOS_POR_JOGO} pedidos de tempo do jogo.`);
  if (time.temposNoTempo >= TEMPOS_POR_TEMPO) return Placar.aviso(`${time.nome} já usou ${TEMPOS_POR_TEMPO} pedidos de tempo neste tempo.`);
  if (ultimosMinutos() && time.temposNosUltimos >= 1) return Placar.aviso(`Nos últimos ${ULTIMOS_MINUTOS} minutos só é permitido 1 pedido de tempo.`);
  cronometro.pausar();
  alterar(() => {
    time.temposUsados++;
    time.temposNoTempo++;
    if (ultimosMinutos()) time.temposNosUltimos++;
  });
  Placar.aviso(`Tempo: ${time.nome} (1 minuto)`);
}

// Últimos 5 minutos do 2º tempo (tempo normal)
function ultimosMinutos() {
  const p = periodo();
  return Boolean(p.final) && p.duracao * 60 - estado.segundos <= ULTIMOS_MINUTOS * 60;
}

function proximoPeriodo() {
  if (periodo().fim) return;
  if (!confirm(`Encerrar "${periodo().nome}"?`)) return;
  cronometro.pausar();
  alterar(() => {
    estado.periodo++;
    estado.segundos = 0;
    for (const time of Object.values(estado.times)) {
      time.temposNoTempo = 0;
      if (!emJogo()) time.exclusoes = []; // intervalo/fim: exclusões não passam para os 7 metros
    }
  });
}

function encerrarJogo() {
  if (periodo().fim) return;
  if (!confirm('Encerrar o jogo agora?')) return;
  cronometro.pausar();
  alterar(() => {
    estado.periodo = FIM();
    estado.segundos = 0;
  });
}

function desfazer() {
  const { periodo: p, segundos: s } = estado;
  if (!historico.desfazer(estado)) return Placar.aviso('Nada para desfazer');
  if (estado.periodo === p) estado.segundos = s;
  else cronometro.pausar();
  atualizar();
}

function reiniciar() {
  cronometro.pausar();
  historico.limpar();
  Placar.reiniciar(estado, PADRAO);
  atualizar();
}

function novoJogo() {
  if (!Placar.confirmarNovo(estado, PADRAO, 'Começar um novo jogo?')) return;
  reiniciar();
}

function emAndamento() {
  const { a, b } = estado.times;
  return estado.periodo > 0 || estado.segundos > 0 || a.gols + b.gols > 0;
}

// ---------- Tela ----------

function textoStatus() {
  const p = periodo();
  const { a, b } = estado.times;
  if (p.setes) return 'Tiros de 7 metros: + e − contam os tiros convertidos (5 por equipe; empatou, alternados).';
  if (p.fim) {
    if (a.gols !== b.gols) return `${a.gols > b.gols ? a.nome : b.nome} venceu!`;
    if (a.setes !== b.setes) return `${a.setes > b.setes ? a.nome : b.nome} venceu nos tiros de 7 metros!`;
    return 'Empate.';
  }
  const partes = [];
  for (const time of [a, b]) {
    if (time.exclusoes.length) partes.push(`${time.nome} com ${7 - time.exclusoes.length} em quadra`);
  }
  if (ultimosMinutos()) partes.push(`Últimos ${ULTIMOS_MINUTOS} min: no máximo 1 pedido de tempo`);
  return partes.join(' · ');
}

function render() {
  const p = periodo();
  for (const time of Object.values(estado.times)) {
    time.emQuadra = 7 - time.exclusoes.length;
    time.mostrarExclusao = time.exclusoes.length ? Placar.formatarTempo(Math.min(...time.exclusoes)) : '–';
  }
  Placar.preencherTimes(estado.times);
  Placar.mostrarConfig(estado);

  $('periodo').textContent = p.nome;
  $('tempo').textContent = emJogo() ? Placar.formatarTempo(p.inicio * 60 + estado.segundos) : '--:--';
  $('btnCronometro').textContent = cronometro.rodando ? 'Pausar' : 'Iniciar';
  $('btnCronometro').disabled = !emJogo() || estado.segundos >= p.duracao * 60;

  const proximo = periodos()[estado.periodo + 1];
  $('btnProximo').textContent = proximo ? `Ir para: ${proximo.nome}` : 'Encerrado';
  $('btnProximo').disabled = !proximo;

  const { a, b } = estado.times;
  const mostrarSetes = p.setes || a.setes + b.setes > 0;
  document.querySelectorAll('.stat-setes').forEach(el => el.classList.toggle('oculto', !mostrarSetes));

  for (const t of ['a', 'b']) {
    const time = estado.times[t];
    const sec = Placar.secao(t);
    sec.querySelector('.stat-exclusao').classList.toggle('alerta', time.exclusoes.length > 0);
    sec.querySelector('.stat-exclusao').classList.toggle('oculto-compacto', time.exclusoes.length === 0);
    const btn = sec.querySelector('[data-acao="tempo"]');
    const restantes = TEMPOS_POR_JOGO - time.temposUsados;
    btn.textContent = `Tempo (${restantes})`;
    btn.disabled = !p.tempos || restantes <= 0 || time.temposNoTempo >= TEMPOS_POR_TEMPO;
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
    gol: t => gol(t, +1),
    tirarGol: t => gol(t, -1),
    exclusao: t => exclusao(t),
    vermelho: t => exclusao(t, true),
    tempo: pedirTempo,
    cronometro: () => { if (emJogo()) cronometro.alternar(); },
    proximo: proximoPeriodo,
    encerrar: encerrarJogo,
    desfazer,
    trocar: () => alterar(() => Placar.trocarLados(estado)),
    novo: novoJogo,
    telaCheia: Placar.telaCheia,
  });
  render();
});
