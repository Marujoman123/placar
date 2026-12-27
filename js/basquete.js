// Basquete — Regras Oficiais (FIBA)
// - 4 quartos de 10 min (relógio regressivo); empate ao fim do 4º → prorrogações de 5 min
// - Cestas de 1 (lance livre), 2 e 3 pontos
// - Faltas coletivas por quarto: com 4 faltas a equipe entra no "bônus" e as próximas faltas
//   dão 2 lances livres. Faltas da prorrogação contam como 4º quarto (não zeram)
// - Pedidos de tempo: 2 no 1º tempo (Q1+Q2), 3 no 2º tempo (Q3+Q4), no máximo 2 nos
//   últimos 2 min do 4º quarto, 1 em cada prorrogação. Tempos não usados não acumulam
// - Seta de posse alternada (toque em "Posse")

const CHAVE = 'placar_basquete';

const QUARTOS = 4;
const SEG_QUARTO = 10 * 60;
const SEG_PRORROGACAO = 5 * 60;
const FALTAS_BONUS = 4;

const novoTime = nome => ({ nome, pontos: 0, faltas: 0, tempos: 2 });

const PADRAO = {
  times: { a: novoTime('Time A'), b: novoTime('Time B') },
  periodo: 1, // 1 a 4 = quartos; 5+ = prorrogações
  segundos: SEG_QUARTO,
  posse: null,
  encerrado: false,
};

const estado = Placar.carregar(CHAVE, PADRAO);
const historico = Placar.criarHistorico();
const cronometro = Placar.criarCronometro({
  regressivo: true,
  obter: () => estado.segundos,
  definir: s => {
    estado.segundos = s;
    // No máximo 2 pedidos de tempo nos últimos 2 minutos do 4º quarto
    if (estado.periodo === QUARTOS && s <= 120) {
      for (const time of Object.values(estado.times)) time.tempos = Math.min(time.tempos, 2);
    }
  },
  aoAtualizar: atualizar,
  aoTerminar: () => {
    const { a, b } = estado.times;
    const final = estado.periodo >= QUARTOS;
    let msg = `Fim ${artigoPeriodo()} ${nomePeriodo()}`;
    if (final && a.pontos === b.pontos) msg += ' — empate: haverá prorrogação de 5 min';
    Placar.aviso(msg, 5000);
  },
});

const $ = id => document.getElementById(id);

function nomePeriodo(p = estado.periodo) {
  return p <= QUARTOS ? `${p}º quarto` : `${p - QUARTOS}ª prorrogação`;
}

function artigoPeriodo(p = estado.periodo) {
  return p <= QUARTOS ? 'do' : 'da';
}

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

function pontuar(t, n) {
  if (estado.encerrado) return Placar.aviso('Jogo encerrado. Use "Novo jogo".');
  const time = estado.times[t];
  if (time.pontos + n < 0) return;
  alterar(() => { time.pontos += n; });
  if (n > 0) Placar.pulsarTime(t);
}

function falta(t) {
  if (estado.encerrado) return;
  alterar(() => { estado.times[t].faltas++; });
  const { nome, faltas } = estado.times[t];
  if (faltas === FALTAS_BONUS) {
    Placar.aviso(`${nome}: ${faltas} faltas coletivas. A partir da próxima, 2 lances livres.`);
  } else if (faltas > FALTAS_BONUS) {
    Placar.aviso(`${nome} em bônus: 2 lances livres.`);
  }
}

function pedirTempo(t) {
  if (estado.encerrado) return;
  const time = estado.times[t];
  if (time.tempos <= 0) return Placar.aviso(`${time.nome} não tem pedidos de tempo disponíveis.`);
  cronometro.pausar();
  alterar(() => { time.tempos--; });
  Placar.aviso(`Pedido de tempo: ${time.nome}`);
}

function proximoPeriodo() {
  if (estado.encerrado) return;
  if (!confirm(`Encerrar o ${nomePeriodo()}?`)) return;
  cronometro.pausar();
  let msg = '';
  alterar(() => {
    const { a, b } = estado.times;
    if (estado.periodo >= QUARTOS) {
      if (a.pontos === b.pontos) {
        estado.periodo++;
        estado.segundos = SEG_PRORROGACAO;
        a.tempos = b.tempos = 1; // faltas continuam (contam como 4º quarto)
        msg = 'Empate: prorrogação de 5 minutos';
      } else {
        estado.encerrado = true;
        estado.segundos = 0;
        msg = `${a.pontos > b.pontos ? a.nome : b.nome} venceu!`;
      }
      return;
    }
    estado.periodo++;
    estado.segundos = SEG_QUARTO;
    a.faltas = b.faltas = 0;
    if (estado.periodo === 3) a.tempos = b.tempos = 3; // começa o 2º tempo
  });
  if (msg) Placar.aviso(msg, 5000);
}

function desfazer() {
  const { periodo: p, segundos: s } = estado;
  if (!historico.desfazer(estado)) return Placar.aviso('Nada para desfazer');
  if (estado.periodo === p && !estado.encerrado) estado.segundos = s;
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
  const { a, b } = estado.times;
  if (estado.encerrado) return `Fim de jogo: ${a.pontos > b.pontos ? a.nome : b.nome} venceu!`;
  const emBonus = [a, b].filter(time => time.faltas >= FALTAS_BONUS).map(time => time.nome);
  return emBonus.length ? `Em bônus (lances livres): ${emBonus.join(' e ')}` : '';
}

function render() {
  Placar.preencherTimes(estado.times);
  Placar.marcarIndicador('posse', estado.posse);

  $('periodo').textContent = estado.encerrado ? 'Fim de jogo' : nomePeriodo();
  $('tempo').textContent = Placar.formatarTempo(estado.segundos);
  $('btnCronometro').textContent = cronometro.rodando ? 'Pausar' : 'Iniciar';
  $('btnCronometro').disabled = estado.encerrado || estado.segundos === 0;

  const { a, b } = estado.times;
  let rotulo = `Ir para: ${nomePeriodo(estado.periodo + 1)}`;
  if (estado.periodo >= QUARTOS) rotulo = a.pontos === b.pontos ? 'Ir para: prorrogação' : 'Encerrar jogo';
  $('btnProximo').textContent = estado.encerrado ? 'Encerrado' : rotulo;
  $('btnProximo').disabled = estado.encerrado;

  for (const t of ['a', 'b']) {
    const time = estado.times[t];
    const sec = Placar.secao(t);
    sec.querySelector('.stat-faltas').classList.toggle('alerta', time.faltas >= FALTAS_BONUS);
    sec.querySelector('[data-acao="tempo"]').disabled = estado.encerrado || time.tempos <= 0;
  }

  $('status').textContent = textoStatus();
}

// ---------- Início ----------

document.addEventListener('DOMContentLoaded', () => {
  Placar.ligarNomes(estado, () => Placar.salvar(CHAVE, estado));
  Placar.ligarCores(estado, atualizar);
  Placar.ligarSincronizacao(CHAVE, estado, render);
  Placar.ligarAcoes({
    mais1: t => pontuar(t, 1),
    mais2: t => pontuar(t, 2),
    mais3: t => pontuar(t, 3),
    menos1: t => pontuar(t, -1),
    falta,
    tempo: pedirTempo,
    posse: t => alterar(() => { estado.posse = t; }),
    cronometro: () => { if (!estado.encerrado) cronometro.alternar(); },
    proximo: proximoPeriodo,
    desfazer,
    trocar: () => alterar(() => Placar.trocarLados(estado, ['posse'])),
    novo: novoJogo,
    telaCheia: Placar.telaCheia,
  });
  render();
});
