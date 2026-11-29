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

  // Volta ao estado inicial mantendo nomes, cores das equipes e configurações
  reiniciar(estado, padrao) {
    const anteriores = { a: estado.times.a, b: estado.times.b };
    const config = estado.config;
    for (const k of Object.keys(estado)) delete estado[k];
    Object.assign(estado, structuredClone(padrao));
    for (const t of ['a', 'b']) {
      estado.times[t].nome = anteriores[t].nome;
      if (anteriores[t].cor) estado.times[t].cor = anteriores[t].cor;
    }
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
        // Cores não fazem parte do jogo: desfazer não deve voltar a cor escolhida
        const coresAtuais = estado.times
          ? Object.values(estado.times).map(time => ({ nome: time.nome, cor: time.cor }))
          : null;
        const anterior = JSON.parse(pilha.pop());
        for (const k of Object.keys(estado)) delete estado[k];
        Object.assign(estado, anterior);
        if (coresAtuais && estado.times) {
          Object.values(estado.times).forEach((time, i) => {
            const mesmoNome = coresAtuais.find(c => c.nome === time.nome);
            time.cor = (mesmoNome || coresAtuais[i]).cor;
          });
        }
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
    Placar.aplicarCores({ a: times.a.cor, b: times.b.cor });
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

  // ---------- Cores das equipes ----------
  // A cor fica em estado.times[x].cor (acompanha a equipe ao trocar de lado).
  // No placar simples, que não usa estado.times, fica em estado.cores.

  CORES: [
    ['Azul', '#1e4fd8'], ['Vermelho', '#d8341e'], ['Verde', '#1f9d55'], ['Amarelo', '#f5c518'],
    ['Laranja', '#f2711c'], ['Roxo', '#7b3fe4'], ['Rosa', '#e0338a'], ['Ciano', '#0fa3b1'],
    ['Vinho', '#7a1f3d'], ['Cinza', '#5f6b76'], ['Preto', '#1b1b1b'], ['Branco', '#f1f1f1'],
  ],

  coresPadrao: { a: '#1e4fd8', b: '#d8341e' },

  corDe(estado, t) {
    const cor = estado.times ? estado.times[t].cor : (estado.cores || {})[t];
    return (cor || Placar.coresPadrao[t]).toLowerCase();
  },

  definirCor(estado, t, cor) {
    if (estado.times) estado.times[t].cor = cor;
    else estado.cores = { ...estado.cores, [t]: cor };
  },

  nomeDe(estado, t) {
    if (estado.times) return estado.times[t].nome;
    return estado['nome' + t.toUpperCase()] || `Equipe ${t.toUpperCase()}`;
  },

  // Luminância relativa (WCAG): decide se o texto sobre a cor deve ser claro ou escuro
  luminancia(hex) {
    const n = parseInt(hex.slice(1), 16);
    const canal = v => {
      v /= 255;
      return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * canal((n >> 16) & 255) + 0.7152 * canal((n >> 8) & 255) + 0.0722 * canal(n & 255);
  },

  // Aplica as cores nas variáveis CSS (--cor-a, --texto-a, --realce-a ...)
  aplicarCores(cores) {
    const raiz = document.documentElement.style;
    for (const t of ['a', 'b']) {
      const cor = cores[t] || Placar.coresPadrao[t];
      const clara = Placar.luminancia(cor) > 0.2;
      raiz.setProperty(`--cor-${t}`, cor);
      raiz.setProperty(`--texto-${t}`, clara ? '#111' : '#fff');
      raiz.setProperty(`--realce-${t}`, clara ? '#111' : '#ffd43b');
      raiz.setProperty(`--realce-texto-${t}`, clara ? '#fff' : '#111');
      raiz.setProperty(`--botao-${t}`, clara ? 'rgba(0, 0, 0, 0.85)' : 'rgba(255, 255, 255, 0.9)');
      raiz.setProperty(`--botao-texto-${t}`, clara ? '#fff' : '#111');
    }
  },

  // Coloca o botão "Cores" no rodapé (antes de "Tela cheia")
  ligarCores(estado, aoMudar) {
    const rodape = document.querySelector('footer');
    if (!rodape) return;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = '🎨 Cores';
    btn.addEventListener('click', () => Placar.abrirPainelCores(estado, aoMudar));
    rodape.insertBefore(btn, rodape.querySelector('[data-acao="telaCheia"], #btnTelaCheia'));
  },

  abrirPainelCores(estado, aoMudar) {
    document.getElementById('painelCores')?.remove();

    const criar = (tag, classe, texto) => {
      const el = document.createElement(tag);
      if (classe) el.className = classe;
      if (texto) el.textContent = texto;
      return el;
    };

    const painel = criar('dialog', 'painel-cores');
    painel.id = 'painelCores';
    const conteudo = criar('div', 'painel-conteudo');
    painel.appendChild(conteudo);
    conteudo.appendChild(criar('h2', null, 'Cores das equipes'));

    const marcar = () => {
      painel.querySelectorAll('.bloco-cor').forEach(bloco => {
        const atual = Placar.corDe(estado, bloco.dataset.time);
        bloco.querySelector('.rotulo-cor').textContent = Placar.nomeDe(estado, bloco.dataset.time);
        bloco.querySelectorAll('.amostra').forEach(a => a.classList.toggle('selecionada', a.dataset.cor === atual));
        bloco.querySelector('input[type="color"]').value = atual;
      });
    };

    const escolher = (t, cor) => {
      Placar.definirCor(estado, t, cor.toLowerCase());
      aoMudar();
      marcar();
      if (Placar.corDe(estado, 'a') === Placar.corDe(estado, 'b')) {
        Placar.aviso('As duas equipes estão com a mesma cor.');
      }
    };

    for (const t of ['a', 'b']) {
      const bloco = criar('div', 'bloco-cor');
      bloco.dataset.time = t;
      bloco.appendChild(criar('div', 'rotulo-cor'));

      const amostras = criar('div', 'amostras');
      for (const [nome, hex] of Placar.CORES) {
        const amostra = criar('button', 'amostra');
        amostra.type = 'button';
        amostra.dataset.cor = hex;
        amostra.title = nome;
        amostra.setAttribute('aria-label', nome);
        amostra.style.background = hex;
        amostra.addEventListener('click', () => escolher(t, hex));
        amostras.appendChild(amostra);
      }
      bloco.appendChild(amostras);

      const outra = criar('label', 'outra-cor', 'Outra cor: ');
      const seletor = document.createElement('input');
      seletor.type = 'color';
      seletor.addEventListener('input', () => escolher(t, seletor.value));
      outra.appendChild(seletor);
      bloco.appendChild(outra);

      conteudo.appendChild(bloco);
    }

    const botoes = criar('div', 'painel-botoes');
    const botao = (texto, fn) => {
      const b = criar('button', null, texto);
      b.type = 'button';
      b.addEventListener('click', fn);
      botoes.appendChild(b);
    };
    botao('⇄ Inverter', () => {
      const [a, b] = [Placar.corDe(estado, 'a'), Placar.corDe(estado, 'b')];
      Placar.definirCor(estado, 'a', b);
      Placar.definirCor(estado, 'b', a);
      aoMudar();
      marcar();
    });
    botao('Padrão', () => {
      Placar.definirCor(estado, 'a', Placar.coresPadrao.a);
      Placar.definirCor(estado, 'b', Placar.coresPadrao.b);
      aoMudar();
      marcar();
    });
    botao('Fechar', () => painel.close());
    conteudo.appendChild(botoes);

    // Clicar fora do painel fecha
    painel.addEventListener('click', e => { if (e.target === painel) painel.close(); });
    painel.addEventListener('close', () => painel.remove());

    document.body.appendChild(painel);
    marcar();
    painel.showModal();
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

    // Toque em qualquer parte do quadrado da equipe → ação de data-acao-toque
    // (botões, campos e elementos com ação própria continuam com a sua função)
    document.querySelectorAll('.time[data-acao-toque]').forEach(sec => {
      sec.addEventListener('click', e => {
        if (e.target.closest('button, input, select, label, a, [data-acao], .quadra')) return;
        const acao = acoes[sec.dataset.acaoToque];
        if (acao) acao(sec.dataset.time, sec);
      });
    });
  },

  // Mantém abas/janelas do mesmo placar iguais (ex.: controle no navegador e placar no OBS).
  // O evento "storage" só dispara nas OUTRAS abas do mesmo navegador.
  ligarSincronizacao(chave, estado, aoMudar) {
    window.addEventListener('storage', e => {
      if (e.key !== chave || !e.newValue) return;
      try {
        const novo = JSON.parse(e.newValue);
        for (const k of Object.keys(estado)) delete estado[k];
        Object.assign(estado, novo);
        aoMudar();
      } catch {
        // valor inválido: ignora
      }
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

// ---------- Modo compacto (placar para transmissão / OBS) ----------
// Liga sozinho quando a janela é baixa (até 300 px de altura) ou com "?obs" na URL.
// Mostra só uma barra com nomes, pontos e relógio, com fundo transparente.
(function iniciarModoCompacto() {
  const forcado = new URLSearchParams(location.search).has('obs');
  const janelaBaixa = window.matchMedia('(max-height: 300px)');
  const aplicar = () => {
    document.body.classList.toggle('compacto', forcado || janelaBaixa.matches);
    document.body.classList.toggle('sem-relogio', !document.querySelector('#tempo, .chamada'));
  };
  if (document.body) aplicar();
  else document.addEventListener('DOMContentLoaded', aplicar);
  janelaBaixa.addEventListener('change', aplicar);
})();
