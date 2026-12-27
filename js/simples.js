// Placar simples: pontos, nomes, cronômetro. Estado salvo no navegador (localStorage).

const CHAVE_STORAGE = 'placar_estado';

const PADRAO = { a: 0, b: 0, nomeA: 'Time A', nomeB: 'Time B', segundos: 0 };

const estado = carregarEstado();
let intervaloCronometro = null;

const el = {
  pontosA: document.getElementById('pontosA'),
  pontosB: document.getElementById('pontosB'),
  nomeA: document.getElementById('nomeA'),
  nomeB: document.getElementById('nomeB'),
  tempo: document.getElementById('tempo'),
  btnCronometro: document.getElementById('btnCronometro'),
};

function carregarEstado() {
  const padrao = { ...PADRAO };
  try {
    const salvo = JSON.parse(localStorage.getItem(CHAVE_STORAGE));
    return { ...padrao, ...salvo };
  } catch {
    return padrao;
  }
}

function salvarEstado() {
  Placar.salvar(CHAVE_STORAGE, estado);
}

function formatarTempo(totalSegundos) {
  const min = String(Math.floor(totalSegundos / 60)).padStart(2, '0');
  const seg = String(totalSegundos % 60).padStart(2, '0');
  return `${min}:${seg}`;
}

function render() {
  el.pontosA.textContent = estado.a;
  el.pontosB.textContent = estado.b;
  el.nomeA.value = estado.nomeA;
  el.nomeB.value = estado.nomeB;
  el.tempo.textContent = formatarTempo(estado.segundos);
  Placar.aplicarCores(estado.cores || {});
}

function pulsar(elemento) {
  elemento.classList.remove('pulsar');
  void elemento.offsetWidth; // reinicia a animação
  elemento.classList.add('pulsar');
}

function alterarPontos(time, delta) {
  estado[time] = Math.max(0, estado[time] + delta);
  salvarEstado();
  render();
  pulsar(time === 'a' ? el.pontosA : el.pontosB);
}

function trocarLados() {
  [estado.a, estado.b] = [estado.b, estado.a];
  [estado.nomeA, estado.nomeB] = [estado.nomeB, estado.nomeA];
  if (estado.cores) estado.cores = { a: estado.cores.b, b: estado.cores.a };
  salvarEstado();
  render();
}

function zerarPlacar() {
  if (!confirm('Zerar o placar?')) return;
  estado.a = 0;
  estado.b = 0;
  salvarEstado();
  render();
}

// Volta tudo ao padrão: pontos, nomes, cores e relógio
function novoJogo() {
  if (!confirm('Começar um novo jogo?\nO placar, os nomes, as cores e o relógio voltam ao padrão.')) return;
  if (intervaloCronometro) alternarCronometro();
  Placar.substituirEstado(estado, { ...PADRAO });
  salvarEstado();
  render();
}

function alternarCronometro() {
  if (intervaloCronometro) {
    clearInterval(intervaloCronometro);
    intervaloCronometro = null;
    el.btnCronometro.textContent = 'Iniciar';
  } else {
    intervaloCronometro = setInterval(() => {
      estado.segundos++;
      salvarEstado();
      render();
    }, 1000);
    el.btnCronometro.textContent = 'Pausar';
  }
}

function zerarTempo() {
  estado.segundos = 0;
  salvarEstado();
  render();
}

function alternarTelaCheia() {
  if (document.fullscreenElement) {
    document.exitFullscreen();
  } else {
    document.documentElement.requestFullscreen?.();
  }
}

function initEventListeners() {
  Placar.ligarCores(estado, () => { salvarEstado(); render(); });

  document.querySelectorAll('.btn-mais').forEach(btn =>
    btn.addEventListener('click', () => alterarPontos(btn.dataset.time, +1))
  );
  document.querySelectorAll('.btn-menos').forEach(btn =>
    btn.addEventListener('click', () => alterarPontos(btn.dataset.time, -1))
  );

  // Tocar no número também soma ponto
  // Tocar em qualquer parte do quadrado da equipe soma ponto (menos nos botões e no nome)
  document.querySelectorAll('.time').forEach(sec => {
    sec.addEventListener('click', e => {
      if (e.target.closest('button, input')) return;
      alterarPontos(sec.dataset.time, +1);
    });
  });

  Placar.ligarSincronizacao(CHAVE_STORAGE, estado, render);

  el.nomeA.addEventListener('input', () => { estado.nomeA = el.nomeA.value; salvarEstado(); });
  el.nomeB.addEventListener('input', () => { estado.nomeB = el.nomeB.value; salvarEstado(); });

  document.getElementById('btnTrocar').addEventListener('click', trocarLados);
  document.getElementById('btnNovo').addEventListener('click', novoJogo);
  document.getElementById('btnZerar').addEventListener('click', zerarPlacar);
  document.getElementById('btnTelaCheia').addEventListener('click', alternarTelaCheia);
  el.btnCronometro.addEventListener('click', alternarCronometro);
  document.getElementById('btnZerarTempo').addEventListener('click', zerarTempo);

  // Atalhos de teclado (configuráveis no botão "⌨️ Atalhos")
  Placar.ligarAtalhos([
    { id: 'pontoA', rotulo: () => '+1: ' + Placar.nomeNaTela('a'), fn: () => alterarPontos('a', +1) },
    { id: 'menosA', rotulo: () => '−1: ' + Placar.nomeNaTela('a'), fn: () => alterarPontos('a', -1) },
    { id: 'pontoB', rotulo: () => '+1: ' + Placar.nomeNaTela('b'), fn: () => alterarPontos('b', +1) },
    { id: 'menosB', rotulo: () => '−1: ' + Placar.nomeNaTela('b'), fn: () => alterarPontos('b', -1) },
    { id: 'cronometro', rotulo: 'Iniciar / pausar relógio', fn: alternarCronometro },
    { id: 'trocar', rotulo: 'Trocar lados', fn: trocarLados },
  ]);
}

document.addEventListener('DOMContentLoaded', () => {
  render();
  initEventListeners();
});
