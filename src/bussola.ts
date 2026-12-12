import { lembrar } from './lib/viagem';
import { carregarPassaporte } from './lib/passaporte';

const normal = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

// Transportar só o tema público, sem a busca ou a sugestão da partida anterior.
function levarTema(link: HTMLAnchorElement, tema: string) {
  link.search = tema === 'tudo' ? '' : new URLSearchParams({tema}).toString();
}

function abrirIndice(raiz: HTMLElement) {
  const form = raiz.querySelector('form')!;
  const input = form.querySelector('input')!;
  const lista = raiz.querySelector('.bs-opcoes')!;
  const atalhos = raiz.querySelector<HTMLElement>('.bs-atalhos')!;
  const escolha = raiz.querySelector<HTMLElement>('.bs-temas')!;
  const botoes = [...escolha.querySelectorAll<HTMLButtonElement>('[data-tema-bs]')];
  const atalhosDePartida = raiz.querySelectorAll<HTMLAnchorElement>('.bs-atalhos a, .bs-fim a[href*="/bussola/"]');
  const opcoes = [...lista.querySelectorAll<HTMLAnchorElement>('[data-opcao]')].map(a => ({
    previa: document.createElement('span'),
    ideias: JSON.parse(a.dataset.ideias!) as string[],
    a, nome: normal(a.querySelector('strong')!.textContent!), busca: normal(a.dataset.opcao!),
  }));
  function selecionar(botao: HTMLButtonElement, trocar = false) {
    const tema = botao.dataset.temaBs!;
    const indice = botoes.indexOf(botao);
    for (const btn of botoes) btn.setAttribute('aria-pressed', String(btn === botao));
    for (const {a, previa, ideias} of opcoes) {
      previa.textContent = ideias[indice];
      levarTema(a, tema);
    }
    atalhosDePartida.forEach(a => levarTema(a, tema));
    raiz.dataset.temaAtivo = tema;
    if (trocar) {
      const url = new URL(location.href);
      if (tema === 'tudo') url.searchParams.delete('tema');
      else url.searchParams.set('tema', tema);
      history.replaceState(history.state, '', url);
    }
  }
  for (const {a, previa} of opcoes) {
    previa.className = 'bs-previa';
    a.append(previa);
  }
  for (const btn of botoes) btn.onclick = () => selecionar(btn, true);
  const pedido = new URLSearchParams(location.search).get('tema');
  selecionar(botoes.find(btn => btn.dataset.temaBs === pedido) ?? botoes[0]);
  escolha.hidden = false;
  const aviso = raiz.querySelector<HTMLElement>('.bs-aviso')!;

  function pesquisar() {
    const q = normal(input.value);
    const peso = (nome: string) => nome === q ? 3 : nome.startsWith(q) ? 2 : nome.includes(q) ? 1 : 0;
    const resultado = q ? opcoes.filter(o => o.busca.includes(q))
      .sort((a,b) => peso(b.nome) - peso(a.nome)) : opcoes;
    atalhos.hidden = !!q;
    aviso.hidden = !resultado.length;
    lista.replaceChildren(...resultado.map(o => o.a));
    form.querySelector('small')!.textContent = resultado.length
      ? resultado.length + (resultado.length === 1 ? ' opção' : ' opções')
      : 'Nenhuma opção. Tente outro nome ou região.';
    form.querySelector('button')!.disabled = !q || !resultado.length;
  }
  input.addEventListener('input', pesquisar);
  window.addEventListener('pageshow', pesquisar);
  form.addEventListener('submit', e => {
    e.preventDefault();
    if (normal(input.value)) lista.querySelector('a')?.click();
  });
  form.hidden = false;
  pesquisar();
}

export function abrirBussola(raiz: HTMLElement) {
  if (raiz.dataset.bussola === 'indice') return abrirIndice(raiz);
  const painel = raiz.querySelector<HTMLElement>('.bs-painel')!;
  const rosa = raiz.querySelector<HTMLElement>('.bs-relogio')!;
  const setas = raiz.querySelector<HTMLElement>('.bs-setas')!;
  const temas = raiz.querySelector<HTMLElement>('.bs-temas')!;
  const botoes = [...temas.querySelectorAll<HTMLButtonElement>('[data-tema-bs]')];
  const primeiro = painel.querySelector<HTMLElement>('[data-folha-bs]')!;
  const deMolde = (t: HTMLTemplateElement) => t.content.firstElementChild as HTMLElement;
  // Só a fotografia em exibição entra no documento e usa a rede.
  const folhas = [primeiro, ...Array.from(raiz.querySelectorAll<HTMLTemplateElement>('[data-grupo-bs]'), deMolde)]
    .map(folha => {
      const cenas = folha.querySelector<HTMLElement>('.bs-cenas')!;
      const cartoes = [cenas.querySelector<HTMLElement>('article')!,
        ...Array.from(cenas.querySelectorAll('template'), deMolde)];
      const links = [...folha.querySelectorAll<HTMLAnchorElement>('[data-troca]')];
      return { folha, id: folha.dataset.folhaBs!, cenas, cartoes, links };
    });
  const url = new URL(location.href);
  let grupo = folhas.find(f => f.id === url.searchParams.get('tema')) ?? folhas[0];
  let indice = 0;
  let graus = parseFloat(rosa.style.getPropertyValue('--rumo'));
  const carimbos = () => {
    const atual = grupo.cartoes[indice];
    atual.querySelector<HTMLElement>('[data-visitado]')!.hidden =
      !carregarPassaporte().visitados[atual.dataset.alvo!];
  };
  function mostrar(n: number, atualizar = true) {
    const { cartoes, cenas, folha, id, links } = grupo;
    indice = (n + cartoes.length) % cartoes.length;
    const atual = cartoes[indice];
    if (cenas.firstElementChild !== atual) cenas.replaceChildren(atual);
    if (painel.firstElementChild !== folha) painel.replaceChildren(folha);
    carimbos();
    for (const a of raiz.querySelectorAll<HTMLAnchorElement>('.bs-origem a, .bs-fim a[href*="/bussola/"], .bs-perto')) {
      levarTema(a, id);
    }
    for (const btn of botoes) btn.setAttribute('aria-pressed', String(btn.dataset.temaBs === id));
    links.forEach((l,i) => l.setAttribute('aria-current', String(i === indice)));
    const rumo = atual.dataset.graus!;
    rosa.classList.toggle('bs-sem-rumo', !rumo);
    graus += ((Number(rumo) - graus) % 360 + 540) % 360 - 180;
    rosa.style.setProperty('--rumo', graus + 'deg');
    const status = setas.querySelector('span')!;
    const nome = document.createElement('span');
    nome.className = 'bs-leitor';
    nome.textContent = ' · ' + atual.querySelector('h2')!.textContent + ' · ' + atual.querySelector('.bs-km')!.textContent;
    status.replaceChildren(String(indice+1).padStart(2,'0')+' / '+String(cartoes.length).padStart(2,'0'), nome);
    raiz.dataset.temaAtivo = id;
    raiz.dataset.alvoAtivo = atual.dataset.alvo;
    const partida = location.pathname.split('/')[2];
    const ver = atual.dataset.alvo!;
    lembrar({tipo:'bussola', id:partida, tema:id, ver, nome:'Bússola · ' + atual.querySelector('h2')!.textContent});
    for (const link of atual.querySelectorAll<HTMLAnchorElement>('a[href^="/lugar/"]')) {
      link.search = new URLSearchParams({partida, tema:id}).toString();
    }
    if (atualizar) {
      url.searchParams.set('tema', id);
      url.searchParams.set('ver', atual.dataset.alvo!);
      history.replaceState(history.state, '', url);
    }
  }
  for (const btn of botoes) btn.onclick = () => {
    grupo = folhas.find(f => f.id === btn.dataset.temaBs)!;
    mostrar(0);
  };
  for (const btn of setas.querySelectorAll<HTMLButtonElement>('button')) {
    btn.onclick = () => mostrar(indice + Number(btn.dataset.passoBs));
  }
  for (const { links, cenas } of folhas) {
    links.forEach((a, i) => {
      a.onclick = e => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        mostrar(i);
        const voltar = setas.querySelector('button')!;
        voltar.focus({ preventScroll:true });
        cenas.scrollIntoView({ block:'start' });
      };
    });
    let inicio: Touch | undefined;
    cenas.addEventListener('touchstart', e => {
      inicio = e.touches.length === 1 ? e.touches[0] : undefined;
    }, { passive:true });
    cenas.addEventListener('touchend', e => {
      if (!inicio || e.touches.length) return;
      const dx = e.changedTouches[0].clientX - inicio.clientX;
      const dy = e.changedTouches[0].clientY - inicio.clientY;
      inicio = undefined;
      if (Math.abs(dx) > Math.max(50, 2 * Math.abs(dy))) mostrar(indice + (dx < 0 ? 1 : -1));
    }, { passive:true });
  }
  setas.onkeydown = e => {
    if (e.altKey || e.metaKey || e.ctrlKey) return;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      mostrar(indice + (e.key === 'ArrowRight' ? 1 : -1));
    }
  };
  window.addEventListener('pageshow', carimbos);
  window.addEventListener('storage', carimbos);
  mostrar(Math.max(0, grupo.cartoes.findIndex(c => c.dataset.alvo === url.searchParams.get('ver'))), false);
  temas.hidden = setas.hidden = false;
}
