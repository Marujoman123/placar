// Funções compartilhadas por todos os placares.
// Cada esporte tem seu próprio HTML + JS e usa só o que precisar daqui.
//
// Convenções do HTML (usadas pelas funções abaixo):
//   <section class="time" data-time="a">   → bloco de cada equipe ("a" ou "b")
//   <input class="nome">                   → nome da equipe
//   data-campo="gols"                      → elemento recebe estado.times[x].gols
//   data-acao="ponto"                      → ao clicar chama acoes.ponto(time, elemento)
//   data-config="melhorDe"                 → select/checkbox ligado a estado.config.melhorDe

const Placar = {
  outro(t) {
    return t === 'a' ? 'b' : 'a';
  },

  secao(t) {
    return document.querySelector(`.time[data-time="${t}"]`);
  },

  // ---------- Armazenamento (localStorage) ----------

  carregar(chave, padrao) {
    try {
      const salvo = JSON.parse(localStorage.getItem(chave));
      if (salvo && typeof salvo === 'object') return { ...structuredClone(padrao), ...salvo };
    } catch {
      // estado salvo inválido: começa do zero
    }
    return structuredClone(padrao);
  },

  salvar(chave, estado) {
    localStorage.setItem(chave, JSON.stringify(estado));
  },

  // Volta ao estado inicial mantendo nomes das equipes e configurações
  reiniciar(estado, padrao) {
    const nomes = { a: estado.times.a.nome, b: estado.times.b.nome };
    const config = estado.config;
    for (const k of Object.keys(estado)) delete estado[k];
    Object.assign(estado, structuredClone(padrao));
    estado.times.a.nome = nomes.a;
    estado.times.b.nome = nomes.b;
    if (config) estado.config = config;
  },

  // Troca as equipes de lado. `chaves` são campos do estado que guardam "a"/"b" (ex.: saque)
  trocarLados(estado, chaves = []) {
    [estado.times.a, estado.times.b] = [estado.times.b, estado.times.a];
    for (const k of chaves) {
      if (estado[k] === 'a' || estado[k] === 'b') estado[k] = Placar.outro(estado[k]);
    }
    if (Array.isArray(estado.parciais)) {
      estado.parciais.forEach(p => { [p[0], p[1]] = [p[1], p[0]]; });
    }
  },

  // ---------- Desfazer ----------

  criarHistorico(limite = 300) {
    const pilha = [];
    return {
      guardar(estado) {
        pilha.push(JSON.stringify(estado));
        if (pilha.length > limite) pilha.shift();
      },
      desfazer(estado) {
        if (!pilha.length) return false;
        const anterior = JSON.parse(pilha.pop());
        for (const k of Object.keys(estado)) delete estado[k];
        Object.assign(estado, anterior);
        return true;
      },
      limpar() {
        pilha.length = 0;
      },
    };
  },

  // ---------- Cronômetro ----------
  // O valor em segundos fica no estado do esporte (obter/definir), para ser salvo.

  criarCronometro({ obter, definir, aoAtualizar, aoTerminar, regressivo = false }) {
    let id = null;
    const c = {
      get rodando() {
        return id !== null;
      },
      iniciar() {
        if (id !== null) return;
        if (regressivo && obter() <= 0) return;
        id = setInterval(() => {
          const s = Math.max(0, obter() + (regressivo ? -1 : 1));
          definir(s);
          if (regressivo && s === 0) {
            c.pausar();
            if (aoTerminar) aoTerminar();
          }
          aoAtualizar();
        }, 1000);
        aoAtualizar();
      },
      pausar() {
        clearInterval(id);
        id = null;
        aoAtualizar();
      },
      alternar() {
        if (c.rodando) c.pausar();
        else c.iniciar();
      },
    };
    return c;
  },

  formatarTempo(totalSegundos) {
    const min = String(Math.floor(totalSegundos / 60)).padStart(2, '0');
    const seg = String(totalSegundos % 60).padStart(2, '0');
    return `${min}:${seg}`;
  },

  // ---------- Tela ----------

  preencherTimes(times) {
    for (const t of ['a', 'b']) {
      const sec = Placar.secao(t);
      sec.querySelectorAll('[data-campo]').forEach(el => {
        const valor = times[t][el.dataset.campo];
        if (valor !== undefined) el.textContent = valor;
      });
      const nome = sec.querySelector('.nome');
      if (nome && document.activeElement !== nome) nome.value = times[t].nome;
    }
  },

  // Destaca o indicador (ex.: "saque") da equipe t e apaga o da outra
  marcarIndicador(classe, t) {
    for (const lado of ['a', 'b']) {
      const el = Placar.secao(lado).querySelector('.' + classe);
      if (el) el.classList.toggle('ativo', lado === t);
    }
  },

  // parciais: [[pontosA, pontosB, tieBreakOpcional], ...]
  renderParciais(el, parciais) {
    el.innerHTML = '';
    parciais.forEach(p => {
      const chip = document.createElement('span');
      chip.className = 'parcial';
      chip.textContent = `${p[0]}-${p[1]}` + (p[2] != null ? `(${p[2]})` : '');
      el.appendChild(chip);
    });
  },

  mostrarConfig(estado) {
    document.querySelectorAll('[data-config]').forEach(el => {
      const valor = estado.config[el.dataset.config];
      if (el.type === 'checkbox') el.checked = Boolean(valor);
      else el.value = String(valor);
    });
  },

  pulsarTime(t) {
    const el = Placar.secao(t).querySelector('.pontos');
    if (!el) return;
    el.classList.remove('pulsar');
    void el.offsetWidth; // reinicia a animação
    el.classList.add('pulsar');
  },

  aviso(texto, ms = 3500) {
    let el = document.getElementById('aviso');
    if (!el) {
      el = document.createElement('div');
      el.id = 'aviso';
      el.className = 'aviso';
      el.setAttribute('role', 'status');
      document.body.appendChild(el);
    }
    el.textContent = texto;
    el.classList.add('visivel');
    clearTimeout(Placar._timerAviso);
    Placar._timerAviso = setTimeout(() => el.classList.remove('visivel'), ms);
  },

  telaCheia() {
    if (document.fullscreenElement) document.exitFullscreen();
    else if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen();
  },

  // ---------- Eventos ----------

  ligarAcoes(acoes) {
    document.querySelectorAll('[data-acao]').forEach(el => {
      el.addEventListener('click', () => {
        const acao = acoes[el.dataset.acao];
        if (!acao) return console.warn('Ação sem função:', el.dataset.acao);
        const time = el.closest('.time');
        acao(time ? time.dataset.time : undefined, el);
      });
    });
  },

  ligarNomes(estado, aoMudar) {
    document.querySelectorAll('.time .nome').forEach(input => {
      input.addEventListener('input', () => {
        estado.times[input.closest('.time').dataset.time].nome = input.value;
        aoMudar();
      });
    });
  },

  // Mudar uma configuração reinicia a partida (pede confirmação se já começou)
  ligarConfig(estado, { emAndamento, reiniciar }) {
    document.querySelectorAll('[data-config]').forEach(el => {
      el.addEventListener('change', () => {
        if (emAndamento() && !confirm('Mudar o formato reinicia a partida. Continuar?')) {
          Placar.mostrarConfig(estado);
          return;
        }
        estado.config[el.dataset.config] = el.type === 'checkbox' ? el.checked : Number(el.value);
        reiniciar();
      });
    });
  },
};
