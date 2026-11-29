// Relógio de xadrez e damas
//
// Regras do relógio (FIDE, Leis do Xadrez, art. 6 — valem também para damas):
// - Cada jogador tem um tempo total. Só corre o relógio de quem está na vez.
// - Ao terminar o lance, o jogador aperta o PRÓPRIO lado: o relógio dele para e o do adversário começa.
// - No início, quem joga com as pretas aperta para começar o relógio das brancas
//   (aqui: tocar qualquer lado antes do início inicia o relógio do OUTRO lado).
// - Tempo zerado = "queda de bandeira": o relógio para e marca quem perdeu no tempo.
// Tipos de acréscimo:
// - Incremento (Fischer): soma X segundos depois de cada lance.
// - Bronstein: devolve o tempo gasto no lance, até no máximo X segundos.
// - Atraso simples (delay/US): o relógio só começa a descontar depois de X segundos de cada lance.
// Tempo fixo por lance: cada jogada tem os mesmos X segundos. Ao apertar, o relógio do adversário
// começa cheio de novo (não acumula sobra). Se o tempo do lance acabar, cai a bandeira.
//
// O tempo é calculado por diferença de horário (Date.now), e não contando "ticks",
// então não atrasa se o celular ficar lento, e continua certo se a página recarregar.

const CHAVE = 'placar-relogio-xadrez';
const AVISO_POUCO_TEMPO = 20 * 1000; // fica vermelho com menos de 20 s
const AVISO_POR_LANCE = 5 * 1000;    // no tempo por lance: vermelho nos últimos 5 s
const BIPES_FINAIS = 3;              // no tempo por lance: bipe nos últimos 3 s
const DECIMOS_ABAIXO_DE = 10 * 1000; // mostra décimos com menos de 10 s

const PRESETS = [
  { grupo: 'Bullet', min: 1, inc: 0 },
  { grupo: 'Bullet', min: 2, inc: 1 },
  { grupo: 'Blitz', min: 3, inc: 0 },
  { grupo: 'Blitz', min: 3, inc: 2 },
  { grupo: 'Blitz', min: 5, inc: 0 },
  { grupo: 'Blitz', min: 5, inc: 3 },
  { grupo: 'Rápido', min: 10, inc: 0 },
  { grupo: 'Rápido', min: 10, inc: 5 },
  { grupo: 'Rápido', min: 15, inc: 10 },
  { grupo: 'Rápido', min: 25, inc: 10 },
  { grupo: 'Clássico', min: 30, inc: 0 },
  { grupo: 'Clássico', min: 30, inc: 20 },
  { grupo: 'Clássico', min: 90, inc: 30 },
  { grupo: 'Tempo fixo por lance', lance: 10 },
  { grupo: 'Tempo fixo por lance', lance: 15 },
  { grupo: 'Tempo fixo por lance', lance: 30 },
  { grupo: 'Tempo fixo por lance', lance: 60 },
  { grupo: 'Tempo fixo por lance', lance: 120 },
];

const DICAS_MODO = {
  incremento: 'Soma os segundos ao tempo depois de cada lance.',
  bronstein: 'Devolve o tempo gasto no lance, até o limite de segundos.',
  atraso: 'O relógio espera esses segundos antes de começar a descontar, a cada lance.',
  porLance: 'Cada jogada tem sempre o mesmo tempo. Ao apertar, o relógio do adversário começa cheio de novo.',
};

const PADRAO = {
  config: { min: [5, 5], inc: 3, lance: 30, modo: 'incremento', nomes: ['Jogador 1', 'Jogador 2'], som: true, vibrar: true },
  restante: [5 * 60000, 5 * 60000], // tempo de cada um no INÍCIO do lance atual (ms)
  vez: null,          // 0 = embaixo, 1 = em cima, null = não começou
  rodando: false,
  desde: 0,           // Date.now() de quando o relógio da vez voltou a correr
  gastoAntes: 0,      // ms já gastos neste lance antes de uma pausa
  lances: [0, 0],
  total: [0, 0],      // tempo total gasto por cada um (ms), mostrado no tempo por lance
  esgotado: null,     // jogador que perdeu no tempo
};

const estado = Placar.carregar(CHAVE, PADRAO);
const $ = id => document.getElementById(id);

const salvar = () => localStorage.setItem(CHAVE, JSON.stringify(estado));
const outro = j => 1 - j;
const porLance = (cfg = estado.config) => cfg.modo === 'porLance';
const tempoDoLance = (cfg = estado.config) => (cfg.lance || 30) * 1000;
// Tempo de cada um no começo do jogo
const temposIniciais = cfg => (porLance(cfg) ? [tempoDoLance(cfg), tempoDoLance(cfg)] : [cfg.min[0] * 60000, cfg.min[1] * 60000]);

// ---------- Cálculo do tempo ----------

function gastoNoLance() {
  return estado.gastoAntes + (estado.rodando ? Date.now() - estado.desde : 0);
}

// Quanto o lance atual já descontou do relógio (no atraso simples os primeiros X s não contam)
function descontado(gasto) {
  if (estado.config.modo === 'atraso') return Math.max(0, gasto - estado.config.inc * 1000);
  return gasto;
}

function tempoDe(j) {
  if (j !== estado.vez) return estado.restante[j];
  return Math.max(0, estado.restante[j] - descontado(gastoNoLance()));
}

// Segundos de atraso que ainda faltam (para mostrar no modo atraso)
function atrasoQueFalta() {
  if (estado.config.modo !== 'atraso' || estado.vez === null) return 0;
  return Math.max(0, estado.config.inc * 1000 - gastoNoLance());
}

function formatar(ms) {
  if (ms < DECIMOS_ABAIXO_DE) {
    const d = Math.floor(ms / 100);
    return `${Math.floor(d / 10)}.${d % 10}`;
  }
  const total = Math.ceil(ms / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = String(total % 60).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${String(m).padStart(2, '0')}:${s}`;
}

function formatarTotal(ms) {
  const t = Math.floor(ms / 1000);
  const h = Math.floor(t / 3600);
  const m = String(Math.floor((t % 3600) / 60)).padStart(h ? 2 : 1, '0');
  return (h ? h + ':' : '') + m + ':' + String(t % 60).padStart(2, '0');
}

function textoRitmo(cfg = estado.config) {
  if (porLance(cfg)) return cfg.lance >= 60 && cfg.lance % 60 === 0 ? `${cfg.lance / 60} min/lance` : `${cfg.lance} s/lance`;
  const base = cfg.min[0] === cfg.min[1] ? `${cfg.min[0]}` : `${cfg.min[0]}/${cfg.min[1]}`;
  if (!cfg.inc) return `${base} min`;
  const sufixo = { incremento: '', bronstein: ' B', atraso: ' d' }[cfg.modo];
  return `${base}+${cfg.inc}${sufixo}`;
}

// ---------- Ações ----------

function apertar(j) {
  if (estado.esgotado !== null) return;
  // Antes de começar: tocar um lado inicia o relógio do outro (as pretas iniciam o das brancas)
  if (estado.vez === null) {
    iniciarVez(outro(j));
    feedback();
    return;
  }
  if (!estado.rodando || estado.vez !== j) return; // pausado ou não é a vez dele

  const gasto = gastoNoLance();
  let novo = estado.restante[j] - descontado(gasto);
  if (novo <= 0) return bandeira(j);
  estado.total[j] = (estado.total[j] || 0) + gasto;
  if (porLance()) {
    // Ninguém acumula sobra: os dois voltam ao tempo cheio do lance
    estado.restante = [tempoDoLance(), tempoDoLance()];
    estado.lances[j]++;
    iniciarVez(outro(j));
    feedback();
    return;
  }
  const inc = estado.config.inc * 1000;
  if (estado.config.modo === 'incremento') novo += inc;
  if (estado.config.modo === 'bronstein') novo += Math.min(gasto, inc);
  estado.restante[j] = novo;
  estado.lances[j]++;
  iniciarVez(outro(j));
  feedback();
}

function iniciarVez(j) {
  estado.vez = j;
  estado.rodando = true;
  estado.desde = Date.now();
  estado.gastoAntes = 0;
  salvar();
  manterTelaAcesa();
  render();
}

function pausar() {
  if (estado.vez === null || estado.esgotado !== null) return;
  if (estado.rodando) {
    estado.gastoAntes = gastoNoLance();
    estado.rodando = false;
  } else {
    estado.desde = Date.now();
    estado.rodando = true;
  }
  salvar();
  render();
}

function bandeira(j) {
  if (estado.vez === j) estado.total[j] = (estado.total[j] || 0) + gastoNoLance();
  estado.restante[j] = 0;
  estado.gastoAntes = 0;
  estado.rodando = false;
  estado.esgotado = j;
  salvar();
  tocar(220, 0.9);
  if (estado.config.vibrar) navigator.vibrate?.([300, 150, 300]);
  render();
}

function novoJogo(config = estado.config) {
  const cfg = structuredClone(config);
  Object.assign(estado, structuredClone(PADRAO), { config: cfg });
  estado.restante = temposIniciais(cfg);
  salvar();
  render();
}

function reiniciar() {
  const emAndamento = estado.vez !== null && estado.esgotado === null;
  if (emAndamento && !confirm('Reiniciar o relógio? O tempo atual será perdido.')) return;
  novoJogo();
}

// ---------- Retorno ao toque: vibração, som, tela acesa ----------

let audio = null;
function tocar(freq = 880, duracao = 0.05) {
  if (!estado.config.som) return;
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    const osc = audio.createOscillator();
    const ganho = audio.createGain();
    osc.frequency.value = freq;
    ganho.gain.setValueAtTime(0.15, audio.currentTime);
    ganho.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + duracao);
    osc.connect(ganho).connect(audio.destination);
    osc.start();
    osc.stop(audio.currentTime + duracao);
  } catch {
    // sem áudio: segue sem som
  }
}

function feedback() {
  tocar();
  if (estado.config.vibrar) navigator.vibrate?.(35);
}

let travaTela = null;
async function manterTelaAcesa() {
  if (!('wakeLock' in navigator) || travaTela || document.visibilityState !== 'visible') return;
  try {
    travaTela = await navigator.wakeLock.request('screen');
    travaTela.addEventListener('release', () => { travaTela = null; });
  } catch {
    // o navegador recusou (ex.: economia de bateria): segue sem
  }
}

// ---------- Tela ----------

function render() {
  for (const j of [0, 1]) {
    const ms = tempoDe(j);
    const lado = $('lado' + j);
    $('tempo' + j).textContent = formatar(ms);
    $('lances' + j).textContent = porLance()
      ? `Lances: ${estado.lances[j]} · Total: ${formatarTotal((estado.total[j] || 0) + (estado.vez === j ? gastoNoLance() : 0))}`
      : `Lances: ${estado.lances[j]}`;
    $('rotulo' + j).textContent = estado.config.nomes[j] || `Jogador ${j + 1}`;
    lado.classList.toggle('ativo', estado.vez === j && estado.esgotado === null);
    lado.classList.toggle('pausado', estado.vez === j && !estado.rodando && estado.esgotado === null);
    const limite = porLance() ? Math.min(AVISO_POR_LANCE, tempoDoLance() / 3) : AVISO_POUCO_TEMPO;
    lado.classList.toggle('pouco-tempo', ms < limite && (porLance() ? estado.vez === j : estado.vez !== null));
    lado.classList.toggle('esgotado', estado.esgotado === j);
    lado.classList.toggle('venceu', estado.esgotado === outro(j));

    let extra = '';
    if (estado.esgotado === j) extra = '⚑ Tempo esgotado';
    else if (estado.esgotado === outro(j)) extra = 'Venceu no tempo';
    else if (estado.vez === null) extra = j === 0 ? 'Toque para começar o relógio do adversário' : '';
    else if (estado.vez === j && !estado.rodando) extra = 'Pausado';
    else if (estado.vez === j && atrasoQueFalta() > 0) extra = `Atraso: ${Math.ceil(atrasoQueFalta() / 1000)} s`;
    $('extra' + j).textContent = extra;
  }
  const pausavel = estado.vez !== null && estado.esgotado === null;
  $('btnPausa').disabled = !pausavel;
  $('btnPausa').textContent = estado.rodando ? '⏸' : '▶';
  $('btnPausa').setAttribute('aria-label', estado.rodando ? 'Pausar' : 'Continuar');
  $('btnSom').textContent = estado.config.som ? '🔊' : '🔇';
  $('ritmo').textContent = textoRitmo();
  document.body.classList.toggle('jogo-rodando', estado.rodando);
}

// Atualiza a tela enquanto o relógio corre (e checa a queda de bandeira)
let ultimoBipe = null;
function laco() {
  if (estado.rodando) {
    const ms = tempoDe(estado.vez);
    if (ms <= 0) bandeira(estado.vez);
    else {
      render();
      const seg = Math.ceil(ms / 1000);
      if (porLance() && seg <= BIPES_FINAIS && seg !== ultimoBipe) tocar(660, 0.08);
      ultimoBipe = seg;
    }
  }
  requestAnimationFrame(laco);
}

// ---------- Painel de ajustes ----------

let rascunho = null;

function abrirAjustes() {
  if (estado.rodando) pausar();
  rascunho = structuredClone(estado.config);
  $('linksNoPainel').appendChild(document.querySelector('.links-projeto') || document.createElement('span'));
  preencherAjustes();
  $('painelAjustes').showModal();
}

function preencherAjustes() {
  const c = rascunho;
  $('cfgMin0').value = c.min[0];
  $('cfgMin1').value = c.min[1];
  $('cfgInc').value = c.inc;
  $('cfgLance').value = c.lance || 30;
  $('cfgModo').value = c.modo;
  $('cfgDiferente').checked = c.min[0] !== c.min[1];
  $('cfgNome0').value = c.nomes[0];
  $('cfgNome1').value = c.nomes[1];
  $('cfgVibrar').checked = c.vibrar;
  $('dicaModo').textContent = porLance(c) || c.inc ? DICAS_MODO[c.modo] : 'Sem acréscimo: cada jogador tem só o tempo total.';
  $('painelAjustes').classList.toggle('diferentes', $('cfgDiferente').checked && !porLance(c));
  $('painelAjustes').classList.toggle('modo-por-lance', porLance(c));
  document.querySelectorAll('.preset').forEach(b => {
    const p = PRESETS[b.dataset.i];
    b.classList.toggle('selecionado', p.lance
      ? porLance(c) && c.lance === p.lance
      : c.min[0] === p.min && c.min[1] === p.min && c.inc === p.inc && c.modo === 'incremento');
  });
}

function lerAjustes() {
  const num = (id, min) => Math.max(min, Math.round(Number($(id).value) || 0));
  const c = rascunho;
  c.min[0] = num('cfgMin0', 0);
  c.min[1] = $('cfgDiferente').checked ? num('cfgMin1', 0) : c.min[0];
  if (c.min[0] === 0) c.min[0] = 1;
  if (c.min[1] === 0) c.min[1] = 1;
  c.inc = num('cfgInc', 0);
  c.lance = Math.max(3, num('cfgLance', 3));
  c.modo = $('cfgModo').value;
  c.nomes = [$('cfgNome0').value.trim() || 'Jogador 1', $('cfgNome1').value.trim() || 'Jogador 2'];
  c.vibrar = $('cfgVibrar').checked;
}

function montarPresets() {
  const caixa = $('presets');
  let grupoAtual = null;
  PRESETS.forEach((p, i) => {
    if (p.grupo !== grupoAtual) {
      grupoAtual = p.grupo;
      const t = document.createElement('span');
      t.className = 'grupo-preset';
      t.textContent = p.grupo;
      caixa.appendChild(t);
    }
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'preset';
    b.dataset.i = i;
    b.textContent = p.lance ? textoRitmo({ modo: 'porLance', lance: p.lance }).replace('/lance', '') : p.inc ? `${p.min}+${p.inc}` : `${p.min} min`;
    b.addEventListener('click', () => {
      if (p.lance) Object.assign(rascunho, { modo: 'porLance', lance: p.lance });
      else Object.assign(rascunho, { min: [p.min, p.min], inc: p.inc, modo: 'incremento' });
      preencherAjustes();
    });
    caixa.appendChild(b);
  });
}

// ---------- Início ----------

function ligarEventos() {
  // pointerdown responde na hora (o "click" espera o dedo sair da tela)
  for (const j of [0, 1]) {
    $('lado' + j).addEventListener('pointerdown', e => {
      if (e.button > 0) return;
      e.preventDefault();
      apertar(j);
    });
    // teclado/leitor de tela (Enter/Espaço no botão focado)
    $('lado' + j).addEventListener('click', e => { if (e.detail === 0) apertar(j); });
  }
  $('btnPausa').addEventListener('click', pausar);
  $('btnReiniciar').addEventListener('click', reiniciar);
  $('btnSom').addEventListener('click', () => {
    estado.config.som = !estado.config.som;
    salvar();
    render();
    tocar();
  });
  $('btnTelaCheia').addEventListener('click', Placar.telaCheia);
  $('btnAjustes').addEventListener('click', abrirAjustes);

  montarPresets();
  const form = $('formAjustes');
  form.addEventListener('input', () => { lerAjustes(); preencherAjustes(); });
  form.addEventListener('change', () => { lerAjustes(); preencherAjustes(); });
  $('btnCancelar').addEventListener('click', () => $('painelAjustes').close());
  form.addEventListener('submit', () => {
    lerAjustes();
    novoJogo(rascunho);
  });
  $('painelAjustes').addEventListener('click', e => { if (e.target === $('painelAjustes')) $('painelAjustes').close(); });

  // Teclado no computador: ← / Q = jogador de baixo, → / P = jogador de cima, Espaço = pausar
  Placar.ligarAtalhos([
    { id: 'pontoA', rotulo: 'Apertar: jogador de baixo', fn: () => apertar(0) },
    { id: 'pontoB', rotulo: 'Apertar: jogador de cima', fn: () => apertar(1) },
    { id: 'cronometro', rotulo: 'Pausar / continuar', fn: pausar },
  ]);

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && estado.rodando) manterTelaAcesa();
  });
  // Outra aba com o relógio aberto
  window.addEventListener('storage', e => {
    if (e.key !== CHAVE || !e.newValue) return;
    Placar.substituirEstado(estado, JSON.parse(e.newValue));
    render();
  });
}

document.addEventListener('DOMContentLoaded', () => {
  ligarEventos();
  render();
  if (estado.rodando) manterTelaAcesa();
  requestAnimationFrame(laco);
});
