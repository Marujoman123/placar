// Truco — marcador de tentos
//
// Paulista: vai a 12. A mão vale 1; truco 3, seis 6, nove 9, doze 12
// Mineiro:  vai a 12. A mão vale 2; truco 4, seis 8, nove 10, doze 12
// Gaúcho:   vai a 24. A mão vale 1; truco 2, retruco 3, vale quatro 4. Tem envido e flor à parte
//
// - Quem recebe o pedido pode aceitar, correr (o adversário leva o valor que a mão tinha antes
//   do pedido) ou aumentar (aceita e já pede o próximo valor)
// - A mesma dupla não pode pedir dois aumentos seguidos
// - Mão de onze (paulista) / mão de dez (mineiro): falta uma mão simples para a dupla vencer. Ela vê
//   as cartas e decide: jogar (a mão vale o truco: 3 ou 4) ou correr (o adversário leva 1 ou 2).
//   Ninguém pode pedir truco
// - Mão de ferro: as duas duplas nessa situação. Quem ganhar a mão vence; também sem truco

const CHAVE = 'placar_truco';

const VARIANTES = {
  1: { alvo: 12, niveis: [1, 3, 6, 9, 12], nomes: ['', 'Truco', 'Seis', 'Nove', 'Doze'], especial: 11, nomeEspecial: 'Mão de onze' },
  2: { alvo: 12, niveis: [2, 4, 8, 10, 12], nomes: ['', 'Truco', 'Seis', 'Nove', 'Doze'], especial: 10, nomeEspecial: 'Mão de dez' },
  3: { alvo: 24, niveis: [1, 2, 3, 4], nomes: ['', 'Truco', 'Retruco', 'Vale quatro'], especial: null },
};

const novaDupla = nome => ({ nome, pontos: 0, partidas: 0 });

const PADRAO = {
  config: { variante: 1, melhorDe: 3 },
  times: { a: novaDupla('Nós'), b: novaDupla('Eles') },
  parciais: [],
  nivel: 0,               // índice em niveis: quanto vale a mão
  aumentou: null,         // última dupla que aumentou (não pode pedir de novo em seguida)
  pedido: null,           // dupla que pediu aumento e espera resposta
  aceitouEspecial: false, // mão de onze/dez: a dupla decidiu jogar
  encerrado: false,
};

const estado = Placar.carregar(CHAVE, PADRAO);
const historico = Placar.criarHistorico();

const $ = id => document.getElementById(id);
const V = () => VARIANTES[estado.config.variante];
const partidasParaVencer = () => Math.ceil(estado.config.melhorDe / 2);
const noFim = t => V().especial !== null && estado.times[t].pontos >= V().especial;
const maoDeFerro = () => noFim('a') && noFim('b');
// Dupla que está na mão de onze/dez (null se nenhuma ou as duas)
const naEspecial = () => (maoDeFerro() ? null : ['a', 'b'].find(noFim) || null);
const decidindo = () => (naEspecial() && !estado.aceitouEspecial ? naEspecial() : null);
const semTruco = () => noFim('a') || noFim('b');
// Com um pedido na mesa, aumentar já aceita esse pedido e pede o seguinte
const proximoNivel = () => estado.nivel + (estado.pedido ? 2 : 1);

function valorDaMao() {
  if (naEspecial() && estado.aceitouEspecial) return V().niveis[1];
  return V().niveis[semTruco() ? 0 : estado.nivel];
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

function novaMao() {
  estado.nivel = 0;
  estado.aumentou = null;
  estado.pedido = null;
  estado.aceitouEspecial = false;
}

// ---------- Pontuação ----------

// Soma pontos e fecha a partida se chegou ao alvo. Retorna a mensagem (ou '')
function somar(t, n) {
  const { a, b } = estado.times;
  const T = estado.times[t];
  T.pontos = Math.min(V().alvo, T.pontos + n);
  if (T.pontos < V().alvo) return '';
  estado.parciais.push([a.pontos, b.pontos]);
  T.partidas++;
  novaMao();
  if (T.partidas === partidasParaVencer()) {
    estado.encerrado = true;
    return `${T.nome}: vitória!`;
  }
  a.pontos = b.pontos = 0;
  return `Partida para ${T.nome}!`;
}

function marcar(t, n, acabaMao) {
  let msg = '';
  alterar(() => {
    if (acabaMao) novaMao();
    msg = somar(t, n);
    ajustarPedido();
  });
  Placar.pulsarTime(t);
  if (msg) return Placar.aviso(msg, 4500);
  if (maoDeFerro()) Placar.aviso('Mão de ferro: quem ganhar vence!', 4000);
  else if (decidindo()) Placar.aviso(`${V().nomeEspecial}: ${estado.times[decidindo()].nome} decide se joga.`, 4000);
}

// Na mão de onze/dez não existe truco: descarta o que sobrou de uma correção manual.
// E a decisão de jogar só vale enquanto a dupla continua nessa situação.
function ajustarPedido() {
  if (semTruco()) {
    estado.nivel = 0;
    estado.aumentou = null;
    estado.pedido = null;
  }
  if (!naEspecial()) estado.aceitouEspecial = false;
}

function jogoEncerrado() {
  if (estado.encerrado) Placar.aviso('Jogo encerrado. Use "Novo jogo".');
  return estado.encerrado;
}

function ganhouMao(t) {
  if (jogoEncerrado()) return;
  if (estado.pedido) return Placar.aviso(`${estado.times[Placar.outro(estado.pedido)].nome}: aceitar ou correr?`);
  if (decidindo()) return Placar.aviso(`${estado.times[decidindo()].nome}: jogar ou correr?`);
  marcar(t, valorDaMao(), true);
}

// Envido, flor etc. (gaúcho): soma sem terminar a mão
function extra(t, el) {
  if (jogoEncerrado()) return;
  const { a, b } = estado.times;
  const n = el.dataset.valor === 'falta' ? V().alvo - Math.max(a.pontos, b.pontos) : Number(el.dataset.valor);
  marcar(t, n, false);
}

// Correção manual, sem terminar a mão em andamento
function mais(t) {
  if (!jogoEncerrado()) marcar(t, 1, false);
}

function menos(t) {
  if (estado.encerrado || estado.times[t].pontos === 0) return;
  alterar(() => {
    estado.times[t].pontos--;
    ajustarPedido();
  });
}

// ---------- Truco ----------

function podePedir(t) {
  if (estado.encerrado || semTruco() || estado.pedido === t) return false;
  // Com pedido na mesa, quem responde sempre pode aumentar; sem pedido, não pode repetir o último
  if (!estado.pedido && estado.aumentou === t) return false;
  return proximoNivel() < V().niveis.length;
}

function pedir(t) {
  if (!podePedir(t)) return;
  const nome = V().nomes[proximoNivel()];
  alterar(() => {
    if (estado.pedido) {
      estado.nivel++;
      estado.aumentou = estado.pedido;
    }
    estado.pedido = t;
  });
  Placar.aviso(`${estado.times[t].nome}: ${nome.toUpperCase()}!`);
}

function aceitar(t) {
  if (decidindo() === t) return alterar(() => { estado.aceitouEspecial = true; });
  if (!estado.pedido || estado.pedido === t) return;
  alterar(() => {
    estado.nivel++;
    estado.aumentou = estado.pedido;
    estado.pedido = null;
  });
}

function correr(t) {
  const respondendo = estado.pedido && estado.pedido !== t;
  if (respondendo || decidindo() === t) marcar(Placar.outro(t), valorDaMao(), true);
}

// ---------- Ações ----------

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
  return estado.parciais.length > 0 || a.pontos + b.pontos > 0 || estado.nivel > 0 || estado.pedido !== null;
}

// ---------- Tela ----------

function textoStatus() {
  const { a, b } = estado.times;
  if (estado.encerrado) return `${a.partidas > b.partidas ? a.nome : b.nome}: vitória!`;
  // Texto curto: aparece também no centro do placar de jogo (OBS)
  if (estado.pedido) return `${V().nomes[estado.nivel + 1]}! Vale ${V().niveis[estado.nivel + 1]}?`;
  if (maoDeFerro()) return 'Mão de ferro';
  if (naEspecial()) return V().nomeEspecial + (decidindo() ? '' : ` · vale ${valorDaMao()}`);
  return `A mão vale ${valorDaMao()}`;
}

// Um tracinho por tento
function renderTentos(el, pontos) {
  el.innerHTML = '';
  for (let i = 0; i < V().alvo; i++) {
    const tento = document.createElement('span');
    tento.className = i < pontos ? 'tento feito' : 'tento';
    el.appendChild(tento);
  }
}

function render() {
  Placar.preencherTimes(estado.times);
  Placar.renderParciais($('parciais'), estado.parciais);
  Placar.mostrarConfig(estado);

  for (const t of ['a', 'b']) {
    const sec = Placar.secao(t);
    const respondendo = !estado.encerrado && estado.pedido === Placar.outro(t);
    const decide = !estado.encerrado && decidindo() === t;
    const prox = proximoNivel();
    const botao = (acao, mostrar, texto) => {
      const btn = sec.querySelector(`[data-acao="${acao}"]`);
      btn.classList.toggle('oculto', !mostrar);
      if (mostrar) btn.textContent = texto;
    };

    botao('ganhou', !estado.encerrado && !estado.pedido && !decidindo(), `Ganhou +${valorDaMao()}`);
    botao('pedir', podePedir(t), `${V().nomes[prox]}! (${V().niveis[prox]})`);
    botao('aceitar', respondendo || decide, decide ? `Jogar (vale ${V().niveis[1]})` : 'Aceitar');
    botao('correr', respondendo || decide, `Correr (dá ${valorDaMao()})`);

    const pediu = !estado.encerrado && estado.pedido === t;
    const chip = sec.querySelector('.esperando');
    chip.classList.toggle('ativo', pediu);
    chip.textContent = pediu ? V().nomes[estado.nivel + 1] + '!' : 'Truco!';

    sec.querySelector('.extras').classList.toggle('oculto', estado.config.variante !== 3 || estado.encerrado);
    sec.querySelector('.stat-partidas').classList.toggle('oculto', estado.config.melhorDe === 1);
    renderTentos(sec.querySelector('.tentos'), estado.times[t].pontos);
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
    ganhou: ganhouMao,
    pedir,
    aceitar,
    correr,
    extra,
    mais,
    menos,
    desfazer,
    trocar: () => alterar(() => Placar.trocarLados(estado, ['aumentou', 'pedido'])),
    novo: () => { if (Placar.confirmarNovo(estado, PADRAO, 'Começar um novo jogo?')) reiniciar(); },
    telaCheia: Placar.telaCheia,
  });
  render();
});
