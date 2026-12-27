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
    PlacarOBS.enviarEstado(chave, estado);
  },

  // Troca todo o conteúdo do estado (mantém o mesmo objeto, que o resto do código usa)
  substituirEstado(estado, novo) {
    for (const k of Object.keys(estado)) delete estado[k];
    Object.assign(estado, novo);
  },

  // "Novo jogo": pede confirmação e volta nomes (equipes e jogadores) e cores ao padrão.
  // O placar é zerado em seguida por quem chama; o formato do jogo (config) é mantido.
  confirmarNovo(estado, padrao, pergunta) {
    if (!confirm(`${pergunta}
O placar, os nomes e as cores voltam ao padrão.`)) return false;
    document.activeElement?.blur?.(); // campo em edição também precisa mostrar o nome padrão
    for (const t of ['a', 'b']) {
      const { nome, jogadores } = structuredClone(padrao.times[t]);
      estado.times[t].nome = nome;
      if (jogadores) estado.times[t].jogadores = jogadores;
      delete estado.times[t].cor;
    }
    return true;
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

    // Atalhos de teclado: ponto de cada equipe (a mesma ação do toque), relógio, desfazer, trocar
    const lista = [];
    for (const t of ['a', 'b']) {
      const sec = Placar.secao(t);
      const acao = sec && acoes[sec.dataset.acaoToque];
      if (acao) lista.push({ id: 'ponto' + t.toUpperCase(), rotulo: () => 'Ponto: ' + Placar.nomeNaTela(t), fn: () => acao(t, sec) });
    }
    if (acoes.cronometro) lista.push({ id: 'cronometro', rotulo: 'Iniciar / pausar relógio', fn: () => acoes.cronometro() });
    if (acoes.desfazer) lista.push({ id: 'desfazer', rotulo: 'Desfazer', fn: () => acoes.desfazer() });
    if (acoes.trocar) lista.push({ id: 'trocar', rotulo: 'Trocar lados', fn: () => acoes.trocar() });
    Placar.ligarAtalhos(lista);
  },

  nomeNaTela(t) {
    const input = Placar.secao(t)?.querySelector('.nome');
    return (input && input.value.trim()) || (t === 'a' ? 'Equipe A' : 'Equipe B');
  },

  // ---------- Atalhos de teclado (configuráveis, salvos no navegador) ----------
  // Cada ação pode ter várias teclas. Valem para todos os esportes (mesmos ids).

  CHAVE_ATALHOS: 'placar-atalhos',

  ATALHOS_PADRAO: {
    pontoA: ['q', 'ArrowLeft'],
    pontoB: ['p', 'ArrowRight'],
    menosA: ['a'],
    menosB: ['l'],
    cronometro: [' '],
    desfazer: ['z', 'Backspace'],
    trocar: [],
  },

  lerAtalhos() {
    let salvos = {};
    try {
      salvos = JSON.parse(localStorage.getItem(Placar.CHAVE_ATALHOS)) || {};
    } catch {
      // inválido: usa o padrão
    }
    return { ...Placar.ATALHOS_PADRAO, ...salvos };
  },

  normalizarTecla(tecla) {
    return tecla.length === 1 ? tecla.toLowerCase() : tecla;
  },

  nomeDaTecla(tecla) {
    const nomes = {
      ' ': 'Espaço', ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓',
      Backspace: '⌫ Apagar', Enter: 'Enter', PageUp: 'Page Up', PageDown: 'Page Down',
      Delete: 'Delete', Home: 'Home', End: 'End', Tab: 'Tab',
    };
    return nomes[tecla] || (tecla.length === 1 ? tecla.toUpperCase() : tecla);
  },

  ligarAtalhos(lista) {
    if (!lista.length || new URLSearchParams(location.search).has('obs')) return;
    Placar._listaAtalhos = lista;

    document.addEventListener('keydown', e => {
      if (e.ctrlKey || e.altKey || e.metaKey || e.repeat) return;
      if (e.target.closest?.('input, select, textarea, [contenteditable]')) return;
      if (document.querySelector('dialog[open]')) return;
      const tecla = Placar.normalizarTecla(e.key);
      const atalhos = Placar.lerAtalhos();
      const item = lista.find(i => (atalhos[i.id] || []).includes(tecla));
      if (!item) return;
      e.preventDefault();
      if (document.activeElement?.tagName === 'BUTTON') document.activeElement.blur(); // evita "clicar" o botão focado
      item.fn();
    });

    const rodape = document.querySelector('footer');
    if (!rodape) return;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn-atalhos';
    btn.textContent = '⌨️ Atalhos';
    btn.addEventListener('click', () => Placar.abrirPainelAtalhos());
    rodape.insertBefore(btn, rodape.querySelector('[data-acao="telaCheia"], #btnTelaCheia'));
  },

  abrirPainelAtalhos() {
    document.getElementById('painelAtalhos')?.remove();
    const lista = Placar._listaAtalhos;
    let atalhos = Placar.lerAtalhos();
    let esperando = null; // id da ação aguardando uma tecla

    const painel = document.createElement('dialog');
    painel.id = 'painelAtalhos';
    painel.className = 'painel-cores';
    painel.innerHTML = `
      <div class="painel-conteudo painel-atalhos">
        <h2>⌨️ Atalhos de teclado</h2>
        <p class="dica-atalhos">Clique em <b>+ Tecla</b> e aperte a tecla desejada (Esc cancela).
          Funciona também com passador de slides, que normalmente usa ← → ou Page Up / Page Down.</p>
        <div class="lista-atalhos"></div>
        <div class="painel-botoes">
          <button type="button" data-atalho="padrao">Padrão</button>
          <button type="button" data-atalho="fechar">Fechar</button>
        </div>
      </div>`;
    const listaEl = painel.querySelector('.lista-atalhos');

    const salvar = () => localStorage.setItem(Placar.CHAVE_ATALHOS, JSON.stringify(atalhos));

    const desenhar = () => {
      listaEl.innerHTML = '';
      for (const item of lista) {
        const linha = document.createElement('div');
        linha.className = 'linha-atalho';
        const rotulo = document.createElement('span');
        rotulo.className = 'rotulo-atalho';
        rotulo.textContent = typeof item.rotulo === 'function' ? item.rotulo() : item.rotulo;
        const teclas = document.createElement('span');
        teclas.className = 'teclas';
        for (const tecla of atalhos[item.id] || []) {
          const kbd = document.createElement('button');
          kbd.type = 'button';
          kbd.className = 'tecla';
          kbd.title = 'Remover esta tecla';
          kbd.textContent = Placar.nomeDaTecla(tecla) + ' ×';
          kbd.addEventListener('click', () => {
            atalhos[item.id] = atalhos[item.id].filter(k => k !== tecla);
            salvar();
            desenhar();
          });
          teclas.appendChild(kbd);
        }
        const mais = document.createElement('button');
        mais.type = 'button';
        mais.className = 'tecla-nova' + (esperando === item.id ? ' esperando' : '');
        mais.textContent = esperando === item.id ? 'Aperte uma tecla…' : '+ Tecla';
        mais.addEventListener('click', () => {
          esperando = esperando === item.id ? null : item.id;
          desenhar();
        });
        teclas.appendChild(mais);
        linha.append(rotulo, teclas);
        listaEl.appendChild(linha);
      }
    };

    // Captura a tecla enquanto espera (na página toda: o foco pode sair do painel ao redesenhar)
    const capturar = e => {
      if (!esperando) return;
      e.preventDefault();
      e.stopPropagation();
      if (e.key === 'Escape') {
        esperando = null;
        desenhar();
        return;
      }
      if (['Shift', 'Control', 'Alt', 'Meta', 'CapsLock'].includes(e.key)) return;
      const tecla = Placar.normalizarTecla(e.key);
      // Uma tecla só faz uma coisa: tira das outras ações
      for (const id of Object.keys(atalhos)) atalhos[id] = (atalhos[id] || []).filter(k => k !== tecla);
      atalhos[esperando] = [...(atalhos[esperando] || []), tecla];
      esperando = null;
      salvar();
      desenhar();
    };
    document.addEventListener('keydown', capturar, true);
    painel.addEventListener('cancel', e => { if (esperando) e.preventDefault(); });

    painel.querySelector('[data-atalho="padrao"]').addEventListener('click', () => {
      atalhos = { ...Placar.ATALHOS_PADRAO };
      localStorage.removeItem(Placar.CHAVE_ATALHOS);
      esperando = null;
      desenhar();
    });
    painel.querySelector('[data-atalho="fechar"]').addEventListener('click', () => painel.close());
    painel.addEventListener('click', e => { if (e.target === painel) painel.close(); });
    painel.addEventListener('close', () => {
      document.removeEventListener('keydown', capturar, true);
      painel.remove();
    });

    document.body.appendChild(painel);
    desenhar();
    painel.showModal();
  },

  // Mantém abas/janelas do mesmo placar iguais.
  // - Mesmo navegador: evento "storage" (só dispara nas OUTRAS abas).
  // - Fonte do OBS: via obs-websocket (ver PlacarOBS abaixo).
  ligarSincronizacao(chave, estado, aoMudar) {
    PlacarOBS.registrar(chave, estado, aoMudar);
    window.addEventListener('storage', e => {
      if (e.key !== chave || !e.newValue) return;
      try {
        Placar.substituirEstado(estado, JSON.parse(e.newValue));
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

// ---------- Ligação com o OBS (obs-websocket, já vem no OBS 28+) ----------
// O OBS tem um navegador próprio, então a fonte não enxerga o localStorage da página de controle.
// A ponte é o servidor WebSocket do próprio OBS (Ferramentas > Configurações do servidor WebSocket):
//   - Página de controle (sem ?obs): ao salvar, envia o estado com BroadcastCustomEvent.
//   - Fonte do OBS (com ?obs): recebe o CustomEvent e mostra o estado. Ao conectar, pede o estado atual.
// Link da fonte: <esporte>.html?obs&senha=SENHA (e &porta=N se não for 4455).
//
// Atenção (Chrome 142+): um site da internet (ex.: github.io) só pode falar com programas do
// próprio PC (localhost) com a permissão "Apps neste dispositivo" / "Rede local". Sem ela, o Chrome
// bloqueia a ligação (ERR_BLOCKED_BY_LOCAL_NETWORK_ACCESS_CHECKS). O navegador do OBS não tem essa regra.
const PlacarOBS = (() => {
  const CHAVE_CONFIG = 'placar-obs';
  const PORTA_PADRAO = 4455;
  const TAMANHO_SUGERIDO = '1200 × 200';
  const params = new URLSearchParams(location.search);
  const ehFonte = params.has('obs');
  const meuId = Math.random().toString(36).slice(2);
  const ouvintes = [];
  let ws = null;
  let pronto = false;
  let chave = null;
  let estado = null;
  let aoMudar = null;
  let tentativa = null;
  let status = 'desligado';
  let geracao = 0; // invalida conexões antigas quando uma nova começa

  function lerConfig() {
    if (ehFonte) {
      return { ativo: true, porta: Number(params.get('porta')) || PORTA_PADRAO, senha: params.get('senha') || '' };
    }
    const padrao = { ativo: false, porta: PORTA_PADRAO, senha: '' };
    try {
      return { ...padrao, ...JSON.parse(localStorage.getItem(CHAVE_CONFIG)) };
    } catch {
      return padrao;
    }
  }

  function salvarConfig(cfg) {
    localStorage.setItem(CHAVE_CONFIG, JSON.stringify(cfg));
  }

  function mudarStatus(s) {
    status = s;
    ouvintes.forEach(f => f(s));
  }

  async function sha256Base64(texto) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(texto));
    return btoa(String.fromCharCode(...new Uint8Array(buf)));
  }

  async function respostaDaSenha(senha, auth) {
    const segredo = await sha256Base64(senha + auth.salt);
    return sha256Base64(segredo + auth.challenge);
  }

  // ---------- Permissão de rede local (Chrome) ----------

  // Página aberta como arquivo ou no próprio PC não passa pela regra
  const sitePublico = () => !['file:', ''].includes(location.protocol) &&
    !['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);

  async function estadoPermissao() {
    if (!sitePublico() || !navigator.permissions) return 'granted';
    for (const name of ['loopback-network', 'local-network-access']) {
      try {
        return (await navigator.permissions.query({ name })).state;
      } catch {
        // nome não existe neste navegador: tenta o próximo
      }
    }
    return 'granted'; // navegador sem essa regra
  }

  // Faz o Chrome mostrar a pergunta "Permitir acesso a apps neste dispositivo?"
  // (precisa ser chamado a partir de um clique)
  async function pedirPermissao(porta) {
    if ((await estadoPermissao()) !== 'prompt') return estadoPermissao();
    try {
      await fetch(`http://localhost:${porta}/`, { mode: 'no-cors', cache: 'no-store', targetAddressSpace: 'loopback' });
    } catch {
      // a resposta não importa; o que importa é a permissão
    }
    return estadoPermissao();
  }

  // ---------- Conexão principal ----------

  function enviar(op, d) {
    if (ws && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ op, d }));
  }

  function transmitir(dados) {
    if (!pronto) return;
    enviar(6, {
      requestType: 'BroadcastCustomEvent',
      requestId: String(Date.now()),
      requestData: { eventData: { app: 'placar', de: meuId, chave, ...dados } },
    });
  }

  function receber(d) {
    if (!d || d.app !== 'placar' || d.de === meuId || d.chave !== chave) return;
    if (d.tipo === 'pedido' && !ehFonte) {
      transmitir({ tipo: 'estado', estado });
    } else if (d.tipo === 'estado' && ehFonte && d.estado) {
      Placar.substituirEstado(estado, d.estado);
      aoMudar();
    } else if (d.tipo === 'ping' && ehFonte) {
      transmitir({ tipo: 'pong', para: d.de }); // resposta ao "Testar conexão"
    }
  }

  function desconectar() {
    clearTimeout(tentativa);
    geracao++;
    pronto = false;
    if (ws) {
      ws.onclose = null;
      ws.onmessage = null;
      ws.close();
      ws = null;
    }
  }

  function agendar(ms = 3000) {
    clearTimeout(tentativa);
    if (lerConfig().ativo) tentativa = setTimeout(conectar, ms);
  }

  async function conectar() {
    desconectar();
    const minha = geracao;
    const cfg = lerConfig();
    if (!cfg.ativo || !chave) {
      mudarStatus('desligado');
      return;
    }
    mudarStatus('conectando');

    // Permissão negada: não adianta tentar (e evita ficar abrindo conexões no OBS a cada segundo)
    const perm = await estadoPermissao();
    if (minha !== geracao) return;
    if (perm === 'denied') {
      mudarStatus('permissao');
      return;
    }

    try {
      ws = new WebSocket(`ws://localhost:${cfg.porta}`);
    } catch {
      mudarStatus('erro');
      agendar();
      return;
    }
    ws.onmessage = async e => {
      let m;
      try {
        m = JSON.parse(e.data);
      } catch {
        return;
      }
      if (m.op === 0) {
        // Hello → Identify (com senha, se o OBS exigir). eventSubscriptions 1 = eventos gerais (CustomEvent)
        const d = { rpcVersion: 1, eventSubscriptions: 1 };
        const auth = m.d.authentication;
        if (auth) {
          if (!cfg.senha) {
            mudarStatus('sem-senha');
            desconectar();
            return;
          }
          d.authentication = await respostaDaSenha(cfg.senha, auth);
        }
        if (minha === geracao) enviar(1, d);
      } else if (m.op === 2) {
        pronto = true;
        mudarStatus('conectado');
        if (ehFonte) transmitir({ tipo: 'pedido' });
        else transmitir({ tipo: 'estado', estado });
      } else if (m.op === 5 && m.d.eventType === 'CustomEvent') {
        receber(m.d.eventData);
      }
    };
    ws.onclose = async e => {
      pronto = false;
      ws = null;
      if (e.code === 4009) {
        mudarStatus('senha'); // senha errada: não adianta tentar de novo
        return;
      }
      const p = await estadoPermissao();
      if (minha !== geracao) return;
      if (p === 'denied') {
        mudarStatus('permissao');
        return;
      }
      mudarStatus(p === 'prompt' ? 'permissao' : 'erro');
      agendar(p === 'prompt' ? 10000 : 3000);
    };
  }

  // ---------- Testar conexão (passo a passo) ----------
  // Usa uma conexão separada: confere permissão, OBS, senha e se a fonte do placar responde.

  async function testar(cfg, passo) {
    const sessaoId = 'teste-' + Math.random().toString(36).slice(2);
    let sock = null;
    const fechar = () => { try { sock?.close(); } catch {} };

    try {
      // 1. Permissão do navegador
      const perm = await pedirPermissao(cfg.porta);
      if (perm === 'denied') {
        passo(false, 'O Chrome está bloqueando o acesso ao OBS.', 'permissao');
        return;
      }
      passo(true, perm === 'granted' ? 'Navegador com permissão para acessar o OBS' : 'Permissão do navegador ainda não respondida');

      // 2. Encontrar o OBS
      sock = new WebSocket(`ws://localhost:${cfg.porta}`);
      const fila = [];
      let esperando = null;
      sock.onmessage = e => {
        const m = JSON.parse(e.data);
        if (esperando && esperando.filtro(m)) { const r = esperando.resolver; esperando = null; r(m); } else fila.push(m);
      };
      let fechou = null;
      sock.onclose = e => {
        fechou = e;
        if (esperando) { const r = esperando.resolver; esperando = null; r(null); }
      };
      const esperar = (filtro, ms) => new Promise(resolver => {
        const i = fila.findIndex(filtro);
        if (i >= 0) return resolver(fila.splice(i, 1)[0]);
        if (fechou) return resolver(null);
        esperando = { filtro, resolver };
        setTimeout(() => { if (esperando?.resolver === resolver) { esperando = null; resolver(null); } }, ms);
      });

      const hello = await esperar(m => m.op === 0, 4000);
      if (!hello) {
        const p = await estadoPermissao();
        if (p !== 'granted') passo(false, 'O Chrome não deixou a página falar com o OBS.', 'permissao');
        else passo(false, `OBS não encontrado na porta ${cfg.porta}. Abra o OBS e confira em Ferramentas › Configurações do servidor WebSocket se "Ativar servidor WebSocket" está marcado e se a porta é a mesma.`);
        return;
      }
      passo(true, `OBS encontrado (obs-websocket ${hello.d.obsWebSocketVersion})`);

      // 3. Senha
      const d = { rpcVersion: 1, eventSubscriptions: 1 };
      if (hello.d.authentication) {
        if (!cfg.senha) {
          passo(false, 'O OBS pede senha e ela não foi preenchida aqui.');
          return;
        }
        d.authentication = await respostaDaSenha(cfg.senha, hello.d.authentication);
      }
      sock.send(JSON.stringify({ op: 1, d }));
      const ok = await esperar(m => m.op === 2, 4000);
      if (!ok) {
        if (fechou?.code === 4009) passo(false, 'Senha recusada pelo OBS. Copie a senha atual em Ferramentas › Configurações do servidor WebSocket › Mostrar informações de conexão.');
        else passo(false, 'O OBS não aceitou a conexão (código ' + (fechou?.code ?? 'sem resposta') + ').');
        return;
      }
      passo(true, hello.d.authentication ? 'Senha aceita' : 'Conectado (o OBS não pede senha)');

      // 4. A fonte do placar no OBS responde?
      sock.send(JSON.stringify({
        op: 6,
        d: { requestType: 'BroadcastCustomEvent', requestId: sessaoId, requestData: { eventData: { app: 'placar', de: sessaoId, chave, tipo: 'ping' } } },
      }));
      const pong = await esperar(m => m.op === 5 && m.d.eventType === 'CustomEvent' &&
        m.d.eventData?.tipo === 'pong' && m.d.eventData?.para === sessaoId, 3000);
      if (pong) {
        passo(true, 'A fonte deste placar no OBS respondeu. Está tudo ligado!');
      } else {
        passo(false, 'Nenhuma fonte deste placar respondeu no OBS. Confira se a fonte de navegador usa o link abaixo (com a senha atual) e clique em "Atualizar" nas propriedades da fonte. Se ela mostrar "⚠ senha errada", o link está com a senha antiga.');
      }
    } catch (e) {
      passo(false, 'Erro inesperado: ' + e.message);
    } finally {
      fechar();
    }
  }

  // ---------- Painel "📡 OBS" (só na página de controle) ----------

  const AJUDA_PERMISSAO = `No Chrome, clique no ícone à esquerda do endereço (cadeado ou ⚙) ›
    <b>Configurações do site</b> › em <b>Apps neste dispositivo</b> (ou <b>Rede local</b>) escolha <b>Permitir</b>,
    e recarregue a página. Outra opção: use esta página numa doca do OBS
    (<b>Docas › Docas de navegador personalizadas</b>), que não tem esse bloqueio.`;

  const TEXTO_STATUS = {
    desligado: 'Desligado',
    conectando: 'Conectando…',
    conectado: '✅ Conectado ao OBS',
    erro: '⚠️ OBS não encontrado. Ele está aberto e com o servidor WebSocket ativado?',
    senha: '⚠️ Senha recusada pelo OBS. Confira a senha atual no OBS.',
    'sem-senha': '⚠️ O OBS pede senha: preencha o campo acima.',
    permissao: '⚠️ O Chrome está bloqueando o acesso ao OBS. Clique em "Testar conexão" e, se o Chrome perguntar, escolha Permitir.',
  };

  function linkDaFonte(cfg) {
    let url = location.origin + location.pathname + '?obs';
    if (cfg.senha) url += '&senha=' + encodeURIComponent(cfg.senha);
    if (cfg.porta !== PORTA_PADRAO) url += '&porta=' + cfg.porta;
    return url;
  }

  function abrirPainel() {
    document.getElementById('painelOBS')?.remove();
    const cfg = lerConfig();
    const painel = document.createElement('dialog');
    painel.id = 'painelOBS';
    painel.className = 'painel-cores';
    painel.innerHTML = `
      <div class="painel-conteudo painel-obs">
        <h2>📡 Placar de jogo no OBS</h2>
        <ol>
          <li>No OBS: <b>Ferramentas › Configurações do servidor WebSocket</b>. Marque
            <b>Ativar servidor WebSocket</b> e copie a senha em <b>Mostrar informações de conexão</b>.</li>
          <li>Cole a senha aqui, marque <b>Enviar este placar para o OBS</b> e clique em <b>Testar conexão</b>.</li>
          <li>No OBS: <b>Fontes › + › Navegador</b>, cole o link abaixo, tamanho <b>${TAMANHO_SUGERIDO}</b>.
            Se a senha mudar, copie o link de novo.</li>
        </ol>
        <label class="campo-obs">Senha do WebSocket <input type="password" name="senha" autocomplete="off"></label>
        <label class="campo-obs">Porta <input type="number" name="porta" min="1" max="65535"></label>
        <label class="campo-obs campo-check"><input type="checkbox" name="ativo"> Enviar este placar para o OBS</label>
        <p class="status-obs" aria-live="polite"></p>
        <div class="ajuda-permissao oculto">${AJUDA_PERMISSAO}</div>
        <ul class="resultado-teste oculto" aria-live="polite"></ul>
        <label class="campo-obs">Link da fonte do OBS (${TAMANHO_SUGERIDO}) <input type="text" name="link" readonly></label>
        <div class="painel-botoes">
          <button type="button" data-obs="testar">🔌 Testar conexão</button>
          <button type="button" data-obs="copiar">Copiar link</button>
          <button type="button" data-obs="fechar">Fechar</button>
        </div>
      </div>`;
    const campo = nome => painel.querySelector(`[name="${nome}"]`);
    const statusEl = painel.querySelector('.status-obs');
    const ajudaEl = painel.querySelector('.ajuda-permissao');
    const resultadoEl = painel.querySelector('.resultado-teste');
    campo('senha').value = cfg.senha;
    campo('porta').value = cfg.porta;
    campo('ativo').checked = cfg.ativo;
    campo('link').value = linkDaFonte(cfg);

    const mostrarStatus = s => {
      statusEl.textContent = TEXTO_STATUS[s] || s;
      if (s === 'permissao') ajudaEl.classList.remove('oculto');
    };
    mostrarStatus(status);
    ouvintes.push(mostrarStatus);

    const lerCampos = () => ({
      ativo: campo('ativo').checked,
      senha: campo('senha').value.trim(),
      porta: Number(campo('porta').value) || PORTA_PADRAO,
    });

    const aplicar = async () => {
      const novo = lerCampos();
      salvarConfig(novo);
      campo('link').value = linkDaFonte(novo);
      if (novo.ativo) await pedirPermissao(novo.porta); // este "change" vem de um clique: o Chrome pode perguntar
      conectar();
    };
    campo('ativo').addEventListener('change', aplicar);
    campo('senha').addEventListener('change', aplicar);
    campo('porta').addEventListener('change', aplicar);

    const btnTestar = painel.querySelector('[data-obs="testar"]');
    btnTestar.addEventListener('click', async () => {
      const atual = lerCampos();
      salvarConfig(atual);
      campo('link').value = linkDaFonte(atual);
      resultadoEl.innerHTML = '';
      resultadoEl.classList.remove('oculto');
      ajudaEl.classList.add('oculto');
      btnTestar.disabled = true;
      btnTestar.textContent = 'Testando…';
      await testar(atual, (ok, texto, tipo) => {
        const li = document.createElement('li');
        li.className = ok ? 'passo-ok' : 'passo-erro';
        li.textContent = (ok ? '✅ ' : '❌ ') + texto;
        resultadoEl.appendChild(li);
        if (tipo === 'permissao') ajudaEl.classList.remove('oculto');
      });
      btnTestar.disabled = false;
      btnTestar.textContent = '🔌 Testar conexão';
      if (atual.ativo) conectar();
    });

    painel.querySelector('[data-obs="copiar"]').addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(campo('link').value);
        Placar.aviso('Link copiado. Cole na fonte de navegador do OBS.');
      } catch {
        campo('link').select();
      }
    });
    painel.querySelector('[data-obs="fechar"]').addEventListener('click', () => painel.close());
    painel.addEventListener('click', e => { if (e.target === painel) painel.close(); });
    painel.addEventListener('close', () => {
      ouvintes.splice(ouvintes.indexOf(mostrarStatus), 1);
      painel.remove();
    });
    document.body.appendChild(painel);
    painel.showModal();
  }

  function criarBotao() {
    const rodape = document.querySelector('footer');
    if (!rodape) return;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn-obs';
    btn.textContent = '📡 OBS';
    btn.addEventListener('click', abrirPainel);
    ouvintes.push(s => btn.classList.toggle('obs-conectado', s === 'conectado'));
    rodape.insertBefore(btn, rodape.querySelector('[data-acao="telaCheia"], #btnTelaCheia'));
  }

  // Na fonte do OBS: aviso pequeno no canto quando não consegue conectar (aparece na prévia do OBS)
  function criarAvisoNaFonte() {
    const el = document.createElement('div');
    el.className = 'aviso-fonte-obs oculto';
    document.body.appendChild(el);
    let timer = null;
    const textos = {
      senha: '⚠ Placar: senha errada no link da fonte. Copie o link de novo no botão 📡 OBS.',
      'sem-senha': '⚠ Placar: o OBS pede senha e o link da fonte está sem senha.',
      erro: '⚠ Placar: servidor WebSocket do OBS não encontrado.',
    };
    ouvintes.push(s => {
      clearTimeout(timer);
      if (!textos[s]) {
        el.classList.add('oculto');
        return;
      }
      // espera um pouco para não piscar em quedas rápidas
      timer = setTimeout(() => {
        el.textContent = textos[s];
        el.classList.remove('oculto');
      }, s === 'erro' ? 6000 : 0);
    });
  }

  return {
    registrar(c, e, fn) {
      chave = c;
      estado = e;
      aoMudar = fn;
      if (ehFonte) criarAvisoNaFonte();
      else criarBotao();
      conectar();
    },
    enviarEstado(c, e) {
      if (!ehFonte && c === chave) transmitir({ tipo: 'estado', estado: e });
    },
  };
})();

// ---------- Links do projeto: compartilhar e estrela no GitHub (em todas as páginas) ----------
const PROJETO = {
  repositorio: 'https://github.com/Marujoman123/placar',
  site: 'https://marujoman123.github.io/placar/',
};

(function iniciarLinksProjeto() {
  // Link público da página, sem parâmetros (não vaza ?obs nem a senha do OBS)
  const linkDaPagina = () => {
    if (location.protocol === 'file:') {
      const arquivo = location.pathname.split('/').pop();
      return PROJETO.site + (arquivo === 'index.html' ? '' : arquivo);
    }
    return location.origin + location.pathname;
  };

  async function compartilhar() {
    const url = linkDaPagina();
    if (navigator.share) {
      try {
        await navigator.share({ title: document.title, url });
        return;
      } catch (e) {
        if (e.name === 'AbortError') return; // a pessoa cancelou
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      Placar.aviso('Link copiado: ' + url);
    } catch {
      prompt('Copie o link:', url);
    }
  }

  const montar = () => {
    const nav = document.createElement('nav');
    nav.className = 'links-projeto';
    nav.setAttribute('aria-label', 'Compartilhar e apoiar o projeto');

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = '🔗 Compartilhar';
    btn.addEventListener('click', compartilhar);

    const estrela = document.createElement('a');
    estrela.href = PROJETO.repositorio;
    estrela.target = '_blank';
    estrela.rel = 'noopener';
    estrela.textContent = '⭐ Dar uma estrela no GitHub';

    nav.append(btn, estrela);
    document.body.appendChild(nav);
  };
  if (document.body) montar();
  else document.addEventListener('DOMContentLoaded', montar);
})();

// ---------- Modo compacto (placar para transmissão / OBS) ----------
// Liga sozinho quando a janela é baixa (até 300 px de altura) ou com "?obs" na URL.
// Mostra só uma barra com nomes, pontos e relógio, com fundo transparente.
(function iniciarModoCompacto() {
  const forcado = new URLSearchParams(location.search).has('obs');
  const janelaBaixa = window.matchMedia('(max-height: 300px)');
  const aplicar = () => {
    if (!document.querySelector('main.placar')) return; // menu: nunca vira placar de jogo
    document.body.classList.toggle('compacto', forcado || janelaBaixa.matches);
    document.body.classList.toggle('sem-relogio', !document.querySelector('#tempo, .chamada'));
  };
  if (document.body) aplicar();
  else document.addEventListener('DOMContentLoaded', aplicar);
  janelaBaixa.addEventListener('change', aplicar);
})();
