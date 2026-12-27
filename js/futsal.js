// Futsal — Regras do Jogo de Futsal (FIFA)
// - 2 tempos de 20 min cronometrados (relógio regressivo, parado quando a bola não está em jogo)
// - Faltas acumuladas por tempo: a partir da 6ª, tiro livre direto sem barreira
//   (as faltas do 2º tempo continuam contando na prorrogação)
// - 1 pedido de tempo (1 min) por equipe em cada tempo; não há pedido de tempo na prorrogação
// - Prorrogação: 2 tempos de 5 min; depois, pênaltis

const CHAVE = 'placar_futsal';

const PERIODOS = [
  { nome: '1º tempo', duracao: 20, zeraFaltas: true, tempoTecnico: true },
  { nome: 'Intervalo' },
  { nome: '2º tempo', duracao: 20, zeraFaltas: true, tempoTecnico: true },
  { nome: 'Prorrogação · 1º tempo', duracao: 5 },
  { nome: 'Prorrogação · 2º tempo', duracao: 5 },
  { nome: 'Pênaltis', penaltis: true },
  { nome: 'Fim de jogo', fim: true },
];
const FIM = PERIODOS.length - 1;
const FALTA_TIRO_LIVRE = 6; // a partir desta falta acumulada

const novoTime = nome => ({ nome, gols: 0, penaltis: 0, faltas: 0, pediuTempo: false });

const PADRAO = {
  times: { a: novoTime('Time A'), b: novoTime('Time B') },
  periodo: 0,
  segundos: PERIODOS[0].duracao * 60,
};

const estado = Placar.carregar(CHAVE, PADRAO);
const historico = Placar.criarHistorico();
const cronometro = Placar.criarCronometro({
  regressivo: true,
  obter: () => estado.segundos,
  definir: s => { estado.segundos = s; },
  aoAtualizar: atualizar,
  aoTerminar: () => Placar.aviso(`Fim do ${periodo().nome}`),
});

const $ = id => document.getElementById(id);
const periodo = () => PERIODOS[estado.periodo];
const emJogo = () => periodo().duracao !== undefined;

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
  if (!emJogo() && !p.penaltis) return Placar.aviso('Bola parada: avance para o próximo período.');

  const campo = p.penaltis ? 'penaltis' : 'gols';
  const time = estado.times[t];
  if (time[campo] + delta < 0) return;
  alterar(() => { time[campo] += delta; });
  if (delta > 0) Placar.pulsarTime(t);
}

function falta(t) {
  if (!emJogo()) return Placar.aviso('Faltas só contam durante o tempo de jogo.');
  alterar(() => { estado.times[t].faltas++; });
  const { nome, faltas } = estado.times[t];
  if (faltas === FALTA_TIRO_LIVRE - 1) {
    Placar.aviso(`${nome}: ${faltas} faltas. A próxima será tiro livre direto sem barreira.`);
  } else if (faltas >= FALTA_TIRO_LIVRE) {
    Placar.aviso(`${nome}: ${faltas}ª falta → tiro livre direto sem barreira.`);
  }
}

function tempoTecnico(t) {
  const time = estado.times[t];
  if (!periodo().tempoTecnico) return Placar.aviso('Não há pedido de tempo neste período.');
  if (time.pediuTempo) return Placar.aviso(`${time.nome} já pediu tempo neste período.`);
  cronometro.pausar();
  alterar(() => { time.pediuTempo = true; });
  Placar.aviso(`Tempo técnico: ${time.nome} (1 minuto)`);
}

function proximoPeriodo() {
  if (periodo().fim) return;
  if (!confirm(`Encerrar "${periodo().nome}"?`)) return;
  cronometro.pausar();
  alterar(() => {
    estado.periodo++;
    const p = periodo();
    estado.segundos = p.duracao ? p.duracao * 60 : 0;
    for (const time of Object.values(estado.times)) {
      if (p.zeraFaltas) time.faltas = 0;
      if (p.tempoTecnico) time.pediuTempo = false;
    }
  });
}

function encerrarJogo() {
  if (periodo().fim) return;
  if (!confirm('Encerrar o jogo agora?')) return;
  cronometro.pausar();
  alterar(() => {
    estado.periodo = FIM;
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

function novoJogo() {
  if (!Placar.confirmarNovo(estado, PADRAO, 'Começar um novo jogo?')) return;
  cronometro.pausar();
  historico.limpar();
  Placar.reiniciar(estado, PADRAO);
  atualizar();
}

// ---------- Tela ----------

function textoStatus() {
  const p = periodo();
  const { a, b } = estado.times;
  if (p.penaltis) return 'Disputa de pênaltis: + e − contam os pênaltis convertidos.';
  if (p.fim) {
    if (a.gols !== b.gols) return `${a.gols > b.gols ? a.nome : b.nome} venceu!`;
    if (a.penaltis !== b.penaltis) return `${a.penaltis > b.penaltis ? a.nome : b.nome} venceu nos pênaltis!`;
    return 'Empate.';
  }
  const tiroLivre = [a, b].filter(time => time.faltas >= FALTA_TIRO_LIVRE - 1).map(time => time.nome);
  return tiroLivre.length ? `Próxima falta = tiro livre direto: ${tiroLivre.join(' e ')}` : '';
}

function render() {
  const p = periodo();
  Placar.preencherTimes(estado.times);

  $('periodo').textContent = p.nome;
  $('tempo').textContent = emJogo() ? Placar.formatarTempo(estado.segundos) : '--:--';
  $('btnCronometro').textContent = cronometro.rodando ? 'Pausar' : 'Iniciar';
  $('btnCronometro').disabled = !emJogo() || estado.segundos === 0;

  const proximo = PERIODOS[estado.periodo + 1];
  $('btnProximo').textContent = proximo ? `Ir para: ${proximo.nome}` : 'Encerrado';
  $('btnProximo').disabled = !proximo;

  const { a, b } = estado.times;
  const mostrarPenaltis = p.penaltis || a.penaltis + b.penaltis > 0;
  document.querySelectorAll('.stat-penaltis').forEach(el => el.classList.toggle('oculto', !mostrarPenaltis));

  for (const t of ['a', 'b']) {
    const time = estado.times[t];
    const sec = Placar.secao(t);
    sec.querySelector('.stat-faltas').classList.toggle('alerta', time.faltas >= FALTA_TIRO_LIVRE - 1);
    const btn = sec.querySelector('[data-acao="tempoTecnico"]');
    btn.disabled = !p.tempoTecnico || time.pediuTempo;
    btn.textContent = time.pediuTempo ? 'Tempo usado' : 'Tempo técnico';
  }

  $('status').textContent = textoStatus();
}

// ---------- Início ----------

document.addEventListener('DOMContentLoaded', () => {
  Placar.ligarNomes(estado, () => Placar.salvar(CHAVE, estado));
  Placar.ligarCores(estado, atualizar);
  Placar.ligarSincronizacao(CHAVE, estado, render);
  Placar.ligarAcoes({
    gol: t => gol(t, +1),
    tirarGol: t => gol(t, -1),
    falta,
    tempoTecnico,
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
