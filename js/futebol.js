// Futebol — Regras do Jogo (IFAB)
// - 2 tempos de 45 min com relógio progressivo; acréscimos aparecem como "45:00 +02:13"
// - Prorrogação opcional: 2 tempos de 15 min; depois, disputa de pênaltis
// - Cartões contados por equipe; com 5 expulsões a equipe fica com menos de 7 jogadores
//   e a partida não pode continuar

const CHAVE = 'placar_futebol';

const PERIODOS = [
  { nome: '1º tempo', inicio: 0, duracao: 45 },
  { nome: 'Intervalo' },
  { nome: '2º tempo', inicio: 45, duracao: 45 },
  { nome: 'Prorrogação · 1º tempo', inicio: 90, duracao: 15 },
  { nome: 'Prorrogação · 2º tempo', inicio: 105, duracao: 15 },
  { nome: 'Pênaltis', penaltis: true },
  { nome: 'Fim de jogo', fim: true },
];
const FIM = PERIODOS.length - 1;
const MAX_EXPULSOES = 5;

const novoTime = nome => ({ nome, gols: 0, penaltis: 0, amarelos: 0, vermelhos: 0 });

const PADRAO = {
  times: { a: novoTime('Time A'), b: novoTime('Time B') },
  periodo: 0,
  segundos: 0,
};

const estado = Placar.carregar(CHAVE, PADRAO);
const historico = Placar.criarHistorico();
const cronometro = Placar.criarCronometro({
  obter: () => estado.segundos,
  definir: s => {
    estado.segundos = s;
    if (emJogo() && s === periodo().duracao * 60) {
      Placar.aviso(`${periodo().duracao} minutos do ${periodo().nome}: acréscimos a critério do árbitro.`);
    }
  },
  aoAtualizar: atualizar,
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

function cartao(t, campo) {
  if (periodo().fim) return;
  alterar(() => { estado.times[t][campo]++; });
  const time = estado.times[t];
  if (campo === 'vermelhos' && time.vermelhos >= MAX_EXPULSOES) {
    Placar.aviso(`${time.nome} ficou com menos de 7 jogadores: a partida não pode continuar.`, 6000);
  }
}

function proximoPeriodo() {
  if (periodo().fim) return;
  if (!confirm(`Encerrar "${periodo().nome}"?`)) return;
  cronometro.pausar();
  alterar(() => {
    estado.periodo++;
    estado.segundos = 0;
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
  // O relógio não volta ao desfazer um gol/cartão, só ao desfazer a troca de período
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
  if (!p.fim) return '';
  if (a.gols !== b.gols) return `${a.gols > b.gols ? a.nome : b.nome} venceu!`;
  if (a.penaltis !== b.penaltis) return `${a.penaltis > b.penaltis ? a.nome : b.nome} venceu nos pênaltis!`;
  return 'Empate.';
}

function render() {
  const p = periodo();
  Placar.preencherTimes(estado.times);

  $('periodo').textContent = p.nome;
  if (emJogo()) {
    const limite = p.duracao * 60;
    const extra = estado.segundos - limite;
    $('tempo').textContent = Placar.formatarTempo(p.inicio * 60 + Math.min(estado.segundos, limite));
    $('acrescimo').textContent = extra > 0 ? '+' + Placar.formatarTempo(extra) : '';
  } else {
    $('tempo').textContent = '--:--';
    $('acrescimo').textContent = '';
  }

  $('btnCronometro').textContent = cronometro.rodando ? 'Pausar' : 'Iniciar';
  $('btnCronometro').disabled = !emJogo();

  const proximo = PERIODOS[estado.periodo + 1];
  $('btnProximo').textContent = proximo ? `Ir para: ${proximo.nome}` : 'Encerrado';
  $('btnProximo').disabled = !proximo;

  const { a, b } = estado.times;
  const mostrarPenaltis = p.penaltis || a.penaltis + b.penaltis > 0;
  document.querySelectorAll('.stat-penaltis').forEach(el => el.classList.toggle('oculto', !mostrarPenaltis));
  for (const t of ['a', 'b']) {
    Placar.secao(t).querySelector('.stat-vermelhos').classList.toggle('alerta', estado.times[t].vermelhos > 0);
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
    amarelo: t => cartao(t, 'amarelos'),
    vermelho: t => cartao(t, 'vermelhos'),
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
