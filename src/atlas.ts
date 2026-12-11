import { escapeHtml as h, safeHttpsUrl } from './lib/html';
import { memoriaDaFicha } from './lib/memoria';
import { Trilha } from './lib/trilha';

type Foto = {
  id:string; espaco:string; arquivo:string; legenda:string; autor:string;
  dataTexto:string; licenca:string; licencaUrl:string; origem:string; alterada:string;
};
type Local = {
  id:string; nome:string; local:string; xy:[number,number]|null; fotos:string[];
  outra?:string; passeio?:string;
};
type Acervo = { imagens:Foto[]; locais:Local[]; grupos:string[][] };

export function abrirAtlas(raiz: HTMLElement) {
  const el = <T extends HTMLElement = HTMLElement>(sel:string)=>raiz.querySelector<T>(sel)!;
  const itens = <T extends HTMLElement = HTMLElement>(sel:string)=>[...raiz.querySelectorAll<T>(sel)];
  const { imagens, locais, grupos }: Acervo = JSON.parse(el<HTMLTemplateElement>('#dados-atlas').content.textContent!);
  const fotos = new Map(imagens.map(f=>[f.id,f]));
  const estudo = locais.filter(l=>!l.xy).flatMap(l=>l.fotos);
  const fichas = new Map(locais.map(l=>[l.id,l]));
  const todas = imagens.map(f=>f.id);
  const sala = el<HTMLDialogElement>('.at-sala');
  const visor = el('#ampliar-atlas');
  const tela = el('.at-tela');
  const selecao = el<HTMLSelectElement>('#at-lugar');
  const alvo = el('#at-alvo');
  const aviso = el('.at-instrucao');
  const som = el('[data-som-atlas]');
  const trilha = new Trilha();
  const auto = el<HTMLButtonElement>('[data-auto]');
  const ld = document.documentElement.dataset.atlas==='londrina';
  const conversa=el('#at-conversa');
  const pares=new Map(itens<HTMLTemplateElement>('[data-par-atlas]').map(t=>[t.dataset.parAtlas,t]));
  const partilhar=el<HTMLButtonElement>('#at-partilhar');
  const retorno=el('#at-retorno');
  partilhar.hidden=!(navigator.share||navigator.clipboard);
  partilhar.onclick=async ()=>{
    const url=el<HTMLAnchorElement>('[data-detalhe]').href;
    const titulo=el('[data-titulo]').textContent!;
    const mesmo=()=>url===el<HTMLAnchorElement>('[data-detalhe]').href;
    try {
      if (navigator.share) await navigator.share({title:titulo,url});
      else {await navigator.clipboard.writeText(url); if (mesmo()) retorno.textContent='Link da foto copiado.';}
    } catch (e) {
      if ((e as Error).name!=='AbortError' && mesmo()) retorno.textContent=url;
    }
  };
  const irma = raiz.dataset.colecao+'/atlas/';
  const intervalo = 8500;
  let lista = todas;
  let ordem = 0;
  let versao = 0;
  let timer: number|undefined;
  let tocando = false;
  let pronta = false;
  let emGrupo = -1;

  function programar() {
    window.clearTimeout(timer);
    sala.classList.remove('rodando');
    if (!sala.open || !tocando || !pronta || document.hidden) return;
    void sala.offsetWidth;
    sala.classList.add('rodando');
    timer = window.setTimeout(()=>avancar(1,true),intervalo);
  }
  function reproduzir(sim:boolean) {
    tocando = sim && lista.length>1;
    auto.textContent = tocando?'Pausar':'Reproduzir';
    programar();
  }
  function silenciar() {
    trilha.parar();
    som.setAttribute('aria-pressed','false');
  }
  som.onclick = async ()=>{
    if (som.getAttribute('aria-pressed')==='true') return silenciar();
    som.setAttribute('aria-pressed','true');
    try { await trilha.ligar(); }
    catch { silenciar(); som.textContent='Som indisponível'; }
  };
  function legenda(f:Foto, a:Local) {
    const ref=(url:string,txt:string)=>`<a href="${h(safeHttpsUrl(url)||'#')}" rel="noopener noreferrer" target="_blank">${h(txt)}</a>`;
    for (const titulo of itens('[data-titulo]')) titulo.textContent=ld?a.nome:a.local;
    for (const texto of itens('[data-legenda]')) texto.textContent=f.legenda;
    for (const credito of itens('[data-fonte]')) {
      credito.innerHTML=ref(f.origem,f.autor)+' · '+h(f.dataTexto)+' · '+ref(f.licencaUrl,f.licenca)+
        ' · <span title="'+h(f.alterada)+'">adaptada</span>';
    }
    const link=(sel:string,href?:string)=>{
      const tag=el<HTMLAnchorElement>(sel);
      tag.hidden=!href;
      if (href) tag.href=href;
      else tag.removeAttribute('href');
      return tag;
    };
    link('[data-ficha]','/lugar/'+a.id+'/').textContent=a.xy?'Conhecer o lugar':'Leitura do acervo';
    link('[data-detalhe]','/foto/'+f.id+'/');
    link('[data-cronica]',memoriaDaFicha(a.id));
    link('[data-passeio]',a.passeio && '/passeios/'+a.passeio+'/');
    retorno.textContent='';
    conversa.replaceChildren();
    const par=pares.get(f.id);
    if (par) {
      const conteudo=par.content.cloneNode(true) as DocumentFragment;
      const mini=conteudo.querySelector('img')!;
      mini.onerror=()=>{mini.closest('a')?.remove();};
      conversa.append(conteudo);
    }
    const dupla=conversa.querySelector<HTMLAnchorElement>('.at-par')?.href;
    for (const l of itens<HTMLAnchorElement>('.at-irma')) {
      l.href=a.outra?irma+'#lugar-'+a.outra:dupla||irma;
    }
    for (const pos of itens('.at-pos')) pos.textContent=String(ordem+1).padStart(2,'0')+' / '+String(lista.length).padStart(2,'0');
    for (const b of itens<HTMLButtonElement>('[data-passo],[data-auto]')) b.disabled=lista.length===1;
    el('#at-sessao').hidden=lista.length===1;
    el('[data-todos]').hidden=lista===todas;
    itens('[data-grupo-foto]').forEach((b,i)=>{
      b.setAttribute('aria-pressed',String(emGrupo===i));
      b.classList.toggle('at-aqui',grupos[i].includes(f.id));
    });
    alvo.hidden=!a.xy;
    if (a.xy) {
      alvo.style.left=a.xy[0]/6+'%';
      alvo.style.top=a.xy[1]/4.5+'%';
    }
    aviso.textContent=!a.xy?'Registro para estudo. Sem indicação de visita.':
      emGrupo>=0 ? (lista.length===1?'Uma foto neste ponto.':lista.length+' fotos neste grupo. Use as setas para percorrê-las.'):
      lista===todas ? 'Toque nos números para ver as fotos.' : a.nome+' · '+(lista.length===1?'uma foto':lista.length+' fotos');
  }
  function trocarFoto(destino:HTMLElement, foto:HTMLImageElement) {
    const anterior=destino.querySelector('img');
    destino.prepend(foto);
    if (anterior) {
      anterior.setAttribute('aria-hidden','true');
      anterior.classList.add('at-saida');
      window.setTimeout(()=>anterior.remove(),540);
    }
  }
  async function mostrar(id:string) {
    const f=fotos.get(id)!;
    const a=fichas.get(f.espaco)!;
    const vez=++versao;
    ordem=lista.indexOf(id);
    pronta=false;
    programar();
    const img=new Image();
    img.alt=f.legenda;
    img.src='/'+f.arquivo;
    const fragmento=lista===estudo?'estudo/':emGrupo>=0?'grupo-'+emGrupo+'/':lista!==todas?'lugar-'+a.id+'/':'';
    history.replaceState(history.state,'',location.pathname+location.search+'#'+fragmento+f.id);
    visor.setAttribute('aria-busy','true');
    let falhou=false;
    try { await img.decode(); } catch { falhou=true; }
    if (vez!==versao) return;
    visor.removeAttribute('aria-busy');
    legenda(f,a);
    el('.at-luz').style.backgroundImage=falhou?'none':'url("'+img.src+'")';
    trilha.cena=todas.indexOf(id)%8;
    for (const destino of [visor,tela]) {
      destino.querySelectorAll('.at-saida').forEach(el=>el.remove());
      destino.classList.toggle('sem-foto',falhou);
      if (falhou) destino.querySelector('img')?.remove();
      else if (destino.querySelector('img')?.src!==img.src) {
        trocarFoto(destino,destino===visor?img:img.cloneNode() as HTMLImageElement);
      }
    }
    pronta=true;
    programar();
  }
  function avancar(dir:number,automatica=false) {
    if (!automatica) reproduzir(false);
    if (lista.length<2) return;
    if (automatica && ordem===lista.length-1) { reproduzir(false); silenciar(); controles(false); return; }
    void mostrar(lista[(ordem+dir+lista.length)%lista.length]);
  }
  function recorte(lugar='',grupo=-1,id='') {
    reproduzir(false);
    const a=fichas.get(lugar);
    emGrupo=grupos[grupo]?grupo:-1;
    lista=lugar==='estudo'?estudo:(a?.fotos||grupos[emGrupo]||todas);
    selecao.querySelector('[data-amostra]')?.remove();
    if (emGrupo>=0 || lista===estudo) {
      const amostra=new Option((lista===estudo?'Para estudo':'Seleção do mapa')+' · '+lista.length+(lista.length===1?' foto':' fotos'),'grupo');
      amostra.dataset.amostra='';
      amostra.disabled=true;
      selecao.add(amostra,0);
    }
    selecao.value=a?.id||(emGrupo>=0||lista===estudo?'grupo':'');
    void mostrar(lista.includes(id)?id:lista[0]);
  }
  function lerLink() {
    const [origem,id]=location.hash.slice(1).split('/');
    if (origem==='estudo') recorte('estudo',-1,id);
    else if (origem.startsWith('lugar-')) recorte(origem.slice(6),-1,id);
    else if (/^grupo-\d+$/.test(origem)) recorte('',Number(origem.slice(6)),id);
    else recorte('',-1,origem);
  }
  function revelarFoto() {
    const pagina=el('.at-pagina');
    if (pagina.getBoundingClientRect().top<-10) pagina.scrollIntoView({block:'start'});
  }
  el('.at-saltar').onclick=()=>{
    el('.at-folha').scrollIntoView({block:'center'});
    selecao.focus({preventScroll:true});
  };
  el('[data-estudo]').onclick=()=>{recorte('estudo');revelarFoto();};
  selecao.onchange=()=>{recorte(selecao.value);revelarFoto();};
  el('[data-todos]').onclick=()=>recorte('',-1,lista[ordem]);
  for (const b of itens('[data-grupo-foto]')) b.onclick=()=>{
    const i=Number(b.dataset.grupoFoto);
    if (emGrupo===i) avancar(1);
    else recorte('',i);
    // O visor e o mapa podem estar em partes diferentes da tela em celulares.
    revelarFoto();
  };
  for (const b of itens('[data-passo]')) b.onclick=()=>avancar(Number(b.dataset.passo));
  function controles(ocultar:boolean) {
    sala.classList.toggle('limpa',ocultar);
    tela.setAttribute('aria-label',ocultar?'Mostrar controles':'Ocultar controles');
    tela.setAttribute('aria-pressed',String(ocultar));
  }
  function abrir(autoPlay:boolean) {
    controles(false);
    sala.showModal();
    if (autoPlay && ordem===lista.length-1) void mostrar(lista[0]);
    reproduzir(autoPlay);
  }
  el('#at-sessao').onclick=()=>abrir(true);
  auto.onclick=()=> {
    if (!tocando && ordem===lista.length-1) void mostrar(lista[0]);
    reproduzir(!tocando);
  };
  el('[data-fechar-atlas]').onclick=()=>sala.close();
  sala.addEventListener('close',()=>{reproduzir(false);silenciar();});
  const interromper=()=>{reproduzir(false);silenciar();};
  window.addEventListener('pagehide',interromper);
  document.addEventListener('visibilitychange',()=>{if (document.hidden) interromper();});
  window.addEventListener('hashchange',lerLink);
  document.addEventListener('keydown',e=>{
    if (e.altKey||e.ctrlKey||e.metaKey||e.target===selecao) return;
    if (e.key==='Tab') controles(false);
    if (e.key==='ArrowLeft'||e.key==='ArrowRight') {
      e.preventDefault();
      avancar(e.key==='ArrowRight'?1:-1);
    }
  });
  for (const alvo of [visor,tela]) {
    let inicio:Touch|undefined;
    let gesto=-Infinity;
    alvo.addEventListener('touchstart',e=>{inicio=e.touches.length===1?e.touches[0]:undefined;},{passive:true});
    alvo.addEventListener('touchcancel',()=>{inicio=undefined;});
    alvo.addEventListener('touchend',e=>{
      if (!inicio) return;
      const dx=e.changedTouches[0].clientX-inicio.clientX, dy=e.changedTouches[0].clientY-inicio.clientY;
      if (Math.abs(dx)>Math.max(48,Math.abs(dy)*1.6)) {
        gesto=performance.now();
        avancar(dx<0?1:-1);
      }
      inicio=undefined;
    },{passive:true});
    alvo.onclick=e=>{
      if (e.detail && performance.now()-gesto<400) return;
      if (alvo===visor) abrir(false);
      else controles(!sala.classList.contains('limpa'));
    };
  }
  lerLink();
}
