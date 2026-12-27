// Futebol americano — regras da NFL
// - 4 quartos de 15 min (relógio regressivo); intervalo depois do 2º quarto.
//   Ligas escolares/amadoras costumam usar quartos de 12 ou 10 min
// - Pontuação: touchdown 6; depois dele, tentativa de conversão: extra point (chute) 1 ou
//   conversão de 2 pontos; field goal 3; safety 2 (para a defesa)
// - Descidas: o ataque tem 4 tentativas ("downs") para avançar 10 jardas. Conseguiu: nova 1ª descida.
//   Não conseguiu na 4ª: a bola passa para o adversário ("turnover on downs").
//   Perto da end zone, quando faltam menos de 10 jardas para o gol, a distância vira "& gol"
// - 3 pedidos de tempo por equipe em cada metade (não acumulam); na prorrogação, 2 por equipe
// - Empate no fim do 4º quarto: prorrogação de 10 min (temporada regular da NFL)

const CHAVE = 'placar_futebol_americano';

const PRORROGACAO_MIN = 10;
const TEMPOS_METADE = 3;
const TEMPOS_PRORROGACAO = 2;

const periodos = () => {
  const q = estado.config.quarto;
  return [
    { nome: '1º quarto', curto: '1º Q', duracao: q, zeraTempos: true },
    { nome: '2º quarto', curto: '2º Q', duracao: q },
    { nome: 'Intervalo', curto: 'INT' },
    { nome: '3º quarto', curto: '3º Q', duracao: q, zeraTempos: true },
    { nome: '4º quarto', curto: '4º Q', duracao: q, final: true },
    { nome: 'Prorrogação', curto: 'PRO', duracao: PRORROGACAO_MIN, prorrogacao: true },
    { nome: 'Fim de jogo', curto: 'FIM', fim: true },
  ];
};

const novoTime = nome => ({ nome, pontos: 0, tempos: TEMPOS_METADE });

const PADRAO = {
  config: { quarto: 15 },
  times: { a: novoTime('Time A'), b: novoTime('Time B') },
  periodo: 0,
  segundos: 15 * 60,
  posse: null,
  descida: 1,
  distancia: 10,
  gol: false,         // "& gol": menos de 10 jardas para a end zone
  conversao: null,    // equipe que acabou de marcar touchdown e vai tentar a conversão
};

const estado = Placar.carregar(CHAVE, PADRAO);
const historico = Placar.criarHistorico();
const cronometro = Placar.criarCronometro({
  regressivo: true,
  obter: () => estado.segundos,
  definir: s => { estado.segundos = s; },
  aoAtualizar: atualizar,
  aoTerminar: () => {
    const p = periodo();
    const { a, b } = estado.times;
    let msg = `Fim do ${p.nome}`;
    if (p.final && a.pontos === b.pontos) msg += ` — empate: prorrogação de ${PRORROGACAO_MIN} min`;
    Placar.aviso(msg, 5000);
  },
});

const $ = id => document.getElementById(id);
const periodo = () => periodos()[estado.periodo];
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

function primeiraEDez() {
  estado.descida = 1;
  estado.distancia = 10;
  estado.gol = false;
}

// ---------- Pontuação ----------

const JOGADAS = {
  td: { pontos: 6, nome: 'Touchdown' },
  extra: { pontos: 1, nome: 'Extra point' },
  dois: { pontos: 2, nome: 'Conversão de 2' },
  fg: { pontos: 3, nome: 'Field goal' },
  safety: { pontos: 2, nome: 'Safety' },
};

function pontuar(t, jogada) {
  if (periodo().fim) return Placar.aviso('Jogo encerrado. Use "Novo jogo".');
  const { pontos, nome } = JOGADAS[jogada];
  const time = estado.times[t];
  const conversao = jogada === 'extra' || jogada === 'dois';
  if (conversao && estado.conversao !== t) {
    if (!confirm(`${nome} sem touchdown antes de ${time.nome}. Marcar mesmo assim?`)) return;
  }
  alterar(() => {
    time.pontos += pontos;
    if (jogada === 'td') {
      estado.conversao = t;
    } else {
      estado.conversao = null;
      primeiraEDez();
    }
  });
  Placar.pulsarTime(t);
  Placar.aviso(jogada === 'td'
    ? `Touchdown ${time.nome}! Agora a conversão: extra point (1) ou 2 pontos.`
    : `${nome}: +${pontos} para ${time.nome}`, 3500);
}

function tirarPonto(t) {
  const time = estado.times[t];
  if (time.pontos <= 0) return;
  alterar(() => { time.pontos--; });
}

// ---------- Posse e descidas ----------

function definirPosse(t) {
  alterar(() => {
    if (estado.posse !== t) primeiraEDez();
    estado.posse = t;
    estado.conversao = null;
  });
}

function trocarPosse() {
  if (!estado.posse) return Placar.aviso('Toque em "Posse" na equipe que está com a bola.');
  definirPosse(Placar.outro(estado.posse));
}

function proximaDescida() {
  if (!estado.posse) return Placar.aviso('Toque em "Posse" na equipe que está com a bola.');
  if (estado.descida >= 4) {
    // Perdeu a bola nas descidas: passa para o adversário com 1ª e 10
    const perdeu = estado.times[estado.posse].nome;
    alterar(() => {
      estado.posse = Placar.outro(estado.posse);
      primeiraEDez();
    });
    Placar.aviso(`${perdeu} não conseguiu na 4ª descida: a bola é de ${estado.times[estado.posse].nome}.`, 4000);
    return;
  }
  alterar(() => { estado.descida++; });
}

function primeiraDescida() {
  alterar(primeiraEDez);
}

function mudarDistancia(delta) {
  alterar(() => {
    estado.distancia = Math.max(1, Math.min(99, estado.distancia + delta));
  });
}

function alternarGol() {
  alterar(() => { estado.gol = !estado.gol; });
}

// ---------- Relógio, períodos, tempos ----------

function pedirTempo(t) {
  const time = estado.times[t];
  if (!emJogo()) return Placar.aviso('Não há pedido de tempo neste período.');
  if (time.tempos <= 0) return Placar.aviso(`${time.nome} já usou os pedidos de tempo desta metade.`);
  cronometro.pausar();
  alterar(() => { time.tempos--; });
  Placar.aviso(`Tempo: ${time.nome} (restam ${time.tempos})`);
}

function proximoPeriodo() {
  if (periodo().fim) return;
  if (!confirm(`Encerrar "${periodo().nome}"?`)) return;
  cronometro.pausar();
  alterar(() => {
    const { a, b } = estado.times;
    estado.periodo++;
    // Sem empate no fim do 4º quarto: pula a prorrogação
    if (periodo().prorrogacao && a.pontos !== b.pontos) estado.periodo++;
    const p = periodo();
    estado.segundos = p.duracao ? p.duracao * 60 : 0;
    for (const time of Object.values(estado.times)) {
      if (p.zeraTempos) time.tempos = TEMPOS_METADE;
      if (p.prorrogacao) time.tempos = TEMPOS_PRORROGACAO;
    }
    estado.conversao = null;
  });
}

function encerrarJogo() {
  if (periodo().fim) return;
  if (!confirm('Encerrar o jogo agora?')) return;
  cronometro.pausar();
  alterar(() => {
    estado.periodo = periodos().length - 1;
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
  estado.segundos = estado.config.quarto * 60;
  atualizar();
}

function emAndamento() {
  const { a, b } = estado.times;
  return estado.periodo > 0 || estado.segundos !== estado.config.quarto * 60 || a.pontos + b.pontos > 0;
}

// ---------- Tela ----------

function textoDescida() {
  if (!estado.posse || !emJogo()) return '';
  return `${estado.descida}ª & ${estado.gol ? 'gol' : estado.distancia}`;
}

function textoStatus() {
  const p = periodo();
  const { a, b } = estado.times;
  if (p.fim) {
    if (a.pontos === b.pontos) return 'Empate.';
    return `${a.pontos > b.pontos ? a.nome : b.nome} venceu!`;
  }
  const partes = [];
  if (estado.conversao) partes.push(`Conversão de ${estado.times[estado.conversao].nome}: extra point (1) ou 2 pontos`);
  if (estado.posse) partes.push(`Posse: ${estado.times[estado.posse].nome}`);
  return partes.join(' · ');
}

function render() {
  const p = periodo();
  Placar.preencherTimes(estado.times);
  Placar.marcarIndicador('posse', emJogo() ? estado.posse : null);
  Placar.mostrarConfig(estado);

  $('periodo').textContent = p.nome;
  $('tempo').textContent = emJogo() ? Placar.formatarTempo(estado.segundos) : '--:--';
  $('descida').textContent = textoDescida();
  $('descida').classList.toggle('oculto', !textoDescida());
  $('btnCronometro').textContent = cronometro.rodando ? 'Pausar' : 'Iniciar';
  $('btnCronometro').disabled = !emJogo() || estado.segundos === 0;

  const lista = periodos();
  let proximo = lista[estado.periodo + 1];
  const { a, b } = estado.times;
  if (proximo?.prorrogacao && a.pontos !== b.pontos) proximo = lista[estado.periodo + 2];
  $('btnProximo').textContent = proximo ? `Ir para: ${proximo.nome}` : 'Encerrado';
  $('btnProximo').disabled = !proximo;

  $('painelDescida').classList.toggle('sem-posse', !estado.posse);
  $('btnGol').classList.toggle('ativo', estado.gol);
  for (const t of ['a', 'b']) {
    const sec = Placar.secao(t);
    sec.querySelector('[data-acao="tempo"]').disabled = !emJogo() || estado.times[t].tempos <= 0;
    sec.querySelectorAll('[data-acao="extra"], [data-acao="dois"]').forEach(btn => {
      btn.classList.toggle('sugerido', estado.conversao === t);
    });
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
    td: t => pontuar(t, 'td'),
    extra: t => pontuar(t, 'extra'),
    dois: t => pontuar(t, 'dois'),
    fg: t => pontuar(t, 'fg'),
    safety: t => pontuar(t, 'safety'),
    menos1: tirarPonto,
    tempo: pedirTempo,
    posse: definirPosse,
    trocarPosse,
    descida: proximaDescida,
    primeira: primeiraDescida,
    distMenos: () => mudarDistancia(-1),
    distMais: () => mudarDistancia(+1),
    distMenos5: () => mudarDistancia(-5),
    distMais5: () => mudarDistancia(+5),
    gol: alternarGol,
    cronometro: () => { if (emJogo()) cronometro.alternar(); },
    proximo: proximoPeriodo,
    encerrar: encerrarJogo,
    desfazer,
    trocar: () => alterar(() => Placar.trocarLados(estado, ['posse', 'conversao'])),
    novo: () => { if (Placar.confirmarNovo(estado, PADRAO, 'Começar um novo jogo?')) reiniciar(); },
    telaCheia: Placar.telaCheia,
  });
  render();
});
