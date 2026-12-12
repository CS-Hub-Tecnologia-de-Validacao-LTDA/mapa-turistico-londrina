import { ligarFicha, lembrar, normalizar, relevancia } from './lib/viagem';
import { alternarCarimbo, carregarPassaporte, dataRegistro, IDS_LEITURA } from './lib/passaporte';

function carimbo(raiz: HTMLElement) {
  const botao = raiz.querySelector<HTMLButtonElement>('[data-carimbar]');
  if (!botao) return;
  const id = raiz.dataset.retrato!;
  const aviso = raiz.querySelector<HTMLElement>('.rt-passaporte [role=status]')!;
  const atualizar = () => {
    const data = dataRegistro(carregarPassaporte(), id);
    const leitura = IDS_LEITURA.has(id);
    botao.setAttribute('aria-pressed', String(!!data));
    botao.querySelector('span')!.textContent = leitura ? (data ? 'Desmarcar leitura' : 'Marcar como lido') : data ? 'Retirar carimbo' : 'Carimbar visita no passaporte';
    aviso.textContent = data ? (leitura ? 'Lido em ' : 'Visita em ') + data.split('-').reverse().join('/') : 'Salvo apenas neste navegador ao marcar.';
    return !!data;
  };
  atualizar();
  botao.hidden = false;
  botao.addEventListener('click', () => {
    const { salvo } = alternarCarimbo(carregarPassaporte(), id);
    atualizar();
    if (!salvo) aviso.textContent = 'Seu navegador não permitiu salvar a alteração.';
  });
  window.addEventListener('pageshow', atualizar);
  window.addEventListener('storage', atualizar);
}

function album(raiz: HTMLElement) {
  const sala = raiz.querySelector<HTMLDialogElement>('.rt-sala');
  if (!sala || !sala.showModal) return;
  const imagens = [...raiz.querySelectorAll<HTMLElement>('.rt-album figure')];
  const selecao = raiz.querySelector<HTMLElement>('.rt-comandos');
  const visor = sala.querySelector('div')!;
  const n = imagens.length;
  let atual = n > 1 ? 1 : 0;
  function exibir(pos: number) {
    atual = (pos+n)%n;
    imagens.forEach((f, i) => f.hidden = i !== atual);
    const rotulo = (atual+1) + ' / ' + n;
    if (selecao) selecao.querySelector('span')!.textContent = rotulo;
    if (!sala?.open) return;
    const original = imagens[atual];
    const img = original.querySelector('img')!.cloneNode() as HTMLImageElement;
    img.loading = 'eager';
    visor.replaceChildren(img, original.querySelector('figcaption')!.cloneNode(true));
    const indice = sala.querySelector('[role=status]');
    if (indice) indice.textContent = rotulo;
  }
  const deVolta = () => {
    document.documentElement.classList.remove('rt-escuro');
    visor.replaceChildren();
  };
  sala.addEventListener('close', deVolta);
  sala.querySelector('button')!.addEventListener('click', () => sala.close());
  raiz.querySelectorAll('.rt-ampliar, [data-inteira]').forEach(a => a.addEventListener('click', e => {
    if (!(e instanceof MouseEvent) || e.ctrlKey || e.shiftKey || e.metaKey || e.altKey) return;
    e.preventDefault();
    sala.showModal();
    document.documentElement.classList.add('rt-escuro');
    exibir(a.hasAttribute('data-inteira') ? 0 : atual);
  }));
  if (!selecao) return;
  selecao.hidden = false;
  exibir(atual);
  raiz.querySelectorAll<HTMLElement>('[data-delta]').forEach(b => {
    b.addEventListener('click', () => exibir(atual+Number(b.dataset.delta)));
  });
  for (const area of [sala,raiz.querySelector<HTMLElement>('.rt-album')!]) {
    area.addEventListener('keydown', (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault();
        exibir(atual+(e.key === 'ArrowRight' ? 1 : -1));
      }
    });
    let inicio: Touch | undefined;
    area.addEventListener('touchstart', (e: TouchEvent) => {
      inicio = e.touches.length === 1 ? e.touches[0] : undefined;
    }, {passive:true});
    area.addEventListener('touchend', (e: TouchEvent) => {
      const fim = e.changedTouches[0];
      if (!inicio || !fim || (window.visualViewport?.scale || 1)>1.01) return;
      const dx = fim.clientX - inicio.clientX;
      if (Math.abs(dx)>55 && Math.abs(dx)>2*Math.abs(fim.clientY-inicio.clientY)) exibir(atual+(dx<0?1:-1));
      inicio = undefined;
    });
  }
}
export function abrirRetrato(raiz: HTMLElement) {
  // A imagem pode ter falhado ainda durante a leitura do HTML.
  const capa = raiz.querySelector<HTMLImageElement>('.rt-fundo')!;
  const ilustrar = () => {
    const alternativa = capa.dataset.gravura;
    if (!alternativa || capa.getAttribute('src') === alternativa) return;
    capa.src = alternativa;
    capa.alt = '';
    capa.closest('header')!.classList.add('rt-gravura');
    raiz.querySelector<HTMLElement>('.rt-rodape small')!.textContent = 'Ilustração temática · fotografia indisponível';
    raiz.querySelector<HTMLElement>('[data-inteira]')?.setAttribute('hidden', '');
  };
  if (capa.complete && !capa.naturalWidth) ilustrar();
  else capa.addEventListener('error', ilustrar, { once:true });
  const desejado = new URLSearchParams(location.search).get('passeio');
  const atual = raiz.querySelector<HTMLElement>('[data-percurso]')!;
  // Somente as paradas deste lugar, geradas na publicação, podem assumir a navegação.
  for (const t of raiz.querySelectorAll('template')) {
    const outro = t.content.querySelector<HTMLElement>('[data-percurso]');
    if (outro && outro.dataset.percurso === desejado) atual.replaceWith(outro);
    t.remove();
  }
  if (desejado && desejado === raiz.querySelector<HTMLElement>('[data-percurso]')?.dataset.percurso) {
    const voltar = raiz.querySelector<HTMLAnchorElement>('.rt-topo a')!;
    voltar.href = '/passeios/'+desejado+'/';
    voltar.textContent = '← Voltar ao passeio';
  }
  const id = raiz.dataset.retrato!;
  const passeio = desejado && desejado === raiz.querySelector<HTMLElement>('[data-percurso]')?.dataset.percurso ? desejado : undefined;
  ligarFicha(raiz, id, passeio || null, false);
  const nome = raiz.querySelector('h1')!.textContent!.trim();
  const guardar = () => lembrar({tipo:'lugar', id, passeio, nome});
  guardar();
  window.addEventListener('pageshow', e => { if (e.persisted) guardar(); });
  const origem = new URLSearchParams(location.search);
  if (origem.get('partida') && /^[a-z0-9_-]+$/.test(origem.get('partida')!)) {
    const voltar = raiz.querySelector<HTMLAnchorElement>('.rt-topo a')!;
    const params = new URLSearchParams({tema:origem.get('tema') || '', ver:id});
    voltar.href = '/bussola/' + origem.get('partida') + '/?' + params;
    voltar.textContent = '← Bússola';
  }
  carimbo(raiz);
  album(raiz);
}

const termos = normalizar;
export function abrirIndice(raiz: HTMLElement) {
  const form = raiz.querySelector('form')!;
  const busca = form.querySelector('input')!;
  const filtro = form.querySelector('select')!;
  const sortear = raiz.querySelector<HTMLButtonElement>('[data-sortear]')!;
  const status = raiz.querySelector<HTMLElement>('[role=status]')!;
  const secoes = [...raiz.querySelectorAll<HTMLElement>('[data-grupo]')].map(grupo => ({
    grupo, links:[...grupo.querySelectorAll('a')].map(link=>({
      link, texto: termos([grupo.dataset.grupo, link.dataset.nome, link.textContent].join(' ')),
    })),
  }));
  let visiveis: HTMLAnchorElement[] = [];
  const url = new URL(location.href);
  busca.value = (url.searchParams.get('busca') || '').slice(0,90);
  filtro.value = url.searchParams.get('area') || '';
  if (filtro.selectedIndex<0) filtro.selectedIndex = 0;
  const ordem = secoes.map(({grupo})=>grupo);
  function aplicar() {
    visiveis = [];
    const palavras = termos(busca.value).split(/\s+/);
    for (const {grupo, links} of secoes) {
      const inicio = visiveis.length;
      const area = !filtro.value || grupo.dataset.grupo === filtro.value;
      for (const {link,texto} of links) {
        link.hidden = !area || !palavras.every(p=>texto.includes(p));
        if (!link.hidden) visiveis.push(link);
      }
      grupo.hidden = visiveis.length === inicio;
    }
    // Uma busca pelo nome inteiro deve encontrar o Museu Histórico antes de
    // outro museu que apenas pertença à região do Centro Histórico.
    const consulta = palavras.join(' ');
    const nota = (l: HTMLAnchorElement) => relevancia([termos(l.querySelector('strong')!.textContent || ''), termos(l.dataset.nome || '')], consulta, consulta);
    const primeiro = consulta ? visiveis.sort((a,b)=>nota(a)-nota(b))[0] : undefined;
    const destaque = primeiro && primeiro.closest<HTMLElement>('[data-grupo]');
    for (const {grupo,links} of secoes) {
      const ordemLinks = links.map(x=>x.link);
      if (grupo === destaque && primeiro) ordemLinks.unshift(...ordemLinks.splice(ordemLinks.indexOf(primeiro),1));
      if (grupo.querySelector('a') !== ordemLinks[0]) grupo.append(...ordemLinks);
    }
    const grupos = destaque ? [destaque,...ordem.filter(g=>g!==destaque)] : ordem;
    if (raiz.querySelector('[data-grupo]') !== grupos[0]) raiz.querySelector('footer')!.before(...grupos);
    const n = visiveis.length;
    status.textContent = n ? (n===1 ? '1 lugar' : n+' lugares') : 'Nada por aqui. Tente outro nome ou limpe a busca.';
    sortear.hidden = !n;
    for (const [k,v] of [['busca',busca.value],['area',filtro.value]]) {
      if (v) url.searchParams.set(k,v);
      else url.searchParams.delete(k);
    }
    if (url.href !== location.href) history.replaceState(null,'',url.href);
  }
  form.hidden = false;
  form.addEventListener('input', aplicar);
  form.addEventListener('submit',e=>e.preventDefault());
  form.addEventListener('reset',()=>requestAnimationFrame(aplicar));
  sortear.addEventListener('click',()=>visiveis[Math.floor(Math.random()*visiveis.length)]?.click());
  aplicar();
}
