import { lerEndereco, linkDoGuia } from '../lib/destino';
import '../styles/album.css';
import { ATRATIVOS_POR_ID, FOTOS, FOTOS_POR_ID, REGIOES } from '../data/catalogo';
import { escapeHtml as h, safeHttpsUrl } from '../lib/html';
import { uiIconSvg as icon } from '../lib/icones';
import type { Atrativo, FotoRegistro } from '../types';
import ensaios from '../data/olhares.json';

const origem = ['https://teamoparana.com.br/', 'https://teamolondrina.com.br/'];
const local = document.querySelector('#travessia')?.getAttribute('data-rede') === 'londrina' ? 1 : 0;
const nome = local ? 'Londrina' : 'Paraná';
const numero = (n: number) => String(n).padStart(2,'0');
const palavra = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const regiao = (f: FotoRegistro) => ATRATIVOS_POR_ID.get(f.espaco)?.regiao;
const cidade = (a?: Atrativo) => a && 'cidade' in a ? String(a.cidade) : 'Londrina';
const mini = (f: FotoRegistro) => 'arquivoThumb' in f && typeof f.arquivoThumb === 'string' ? f.arquivoThumb : f.arquivo;
type Registro = Pick<FotoRegistro, 'autor'|'dataTexto'|'origem'|'licenca'|'licencaUrl'|'alterada'>;
function credito(f: Registro) {
  const fonte = safeHttpsUrl(f.origem);
  const licenca = safeHttpsUrl(f.licencaUrl);
  const link = (url: string | null | undefined, texto: string) => url
    ? `<a href="${h(url)}" rel="noopener noreferrer" target="_blank">${h(texto)}</a>` : h(texto);
  return `${link(fonte, f.autor)} · ${h(f.dataTexto)} · ${link(licenca,f.licenca)}`;
}
const barra = `<button data-voltar-galeria>${icon('back',18)} Galeria</button>
  <button data-copiar-foto aria-label="Copiar link desta página">${icon('share',16)} <span>Compartilhar</span></button>
  <button data-fechar-galeria aria-label="Fechar galeria">${icon('close',20)}</button>`;

/** Uma única janela preserva o ponto de leitura ao navegar entre grade, foto e ensaio. */
export class GaleriaModal {
  private filtro = 'todas';
  private lista = FOTOS;
  private foto: FotoRegistro | null = null;
  private par = -1;
  private retorno: HTMLElement | null = null;
  private grade: HTMLElement;
  private palco: HTMLElement;
  private busca: HTMLInputElement;
  constructor(
    private dialog: HTMLDialogElement,
    private onIrParaAtrativo: (atrativo: Atrativo) => void,
    private onAbrirColaboracao: (assunto?: string) => void,
    private onAulaFoto?: (id: string) => void,
  ) {
    dialog.innerHTML = `
      <div id="galeria-card-grade">
        <header class="alb-bar"><div><small>Arquivo aberto · ${FOTOS.length} fotografias</small>
          <h2>${local ? 'Londrina' : 'Paraná'} <em>em fotos</em></h2></div>
          <button data-fechar-galeria aria-label="Fechar galeria">${icon('close',22)}</button>
        </header>
        <div class="alb-filtros" role="group" aria-label="Filtrar por região">
          <button data-reg="todas" aria-pressed="true">Todas</button>
          ${REGIOES.filter(r=>FOTOS.some(f=>regiao(f)===r.id)).map(r=>
            `<button data-reg="${h(r.id)}" aria-pressed="false">${h(r.nomeCurto)}</button>`).join('')}
        </div>
        <div id="galeria-scroll-area">
          <section class="alb-busca">
            <input type="search" id="galeria-busca" aria-label="Buscar fotografias" placeholder="Lugar, autoria ou ano" />
            <span role="status" id="galeria-total"></span>
          </section>
          <button class="alb-convite" data-ensaio>
            <i>Dois olhares</i> <span>Londrina e o Paraná em oito pares de fotos</span> ${icon('arrowRight',22)}
          </button>
          <div id="galeria-prancha"></div>
          <button data-contribuir>Enviar uma fotografia com crédito ${icon('arrowRight',18)}</button>
        </div>
      </div>
      <div id="galeria-card-lightbox" hidden></div>`;
    this.grade = dialog.querySelector('#galeria-card-grade')!;
    this.palco = dialog.querySelector('#galeria-card-lightbox')!;
    this.busca = dialog.querySelector('#galeria-busca')!;
    this.busca.oninput = () => this.montarGrade();
    dialog.addEventListener('cancel', e => {
      if (!this.palco.hidden) { e.preventDefault(); this.voltar(); }
    });
    dialog.addEventListener('close', () => {
      this.foto = null;
      this.par = -1;
      this.retorno = null;
      const url = lerEndereco();
      if (['olhares','foto','galeria'].some(k=>url.searchParams.has(k))) {
        ['olhares','foto','galeria'].forEach(k=>url.searchParams.delete(k));
        history.replaceState(history.state,'',linkDoGuia(url));
      }
    });
    dialog.addEventListener('click', e => {
      const b = (e.target as Element).closest('button');
      if (!b) return;
      const d = b.dataset;
      if ('fecharGaleria' in d) this.fechar();
      if ('voltarGaleria' in d) this.voltar();
      if ('reg' in d) {
        this.filtro = d.reg!;
        this.grade.querySelectorAll<HTMLButtonElement>('[data-reg]').forEach(el =>
          el.setAttribute('aria-pressed',String(el===b)));
        this.montarGrade();
      }
      if ('ensaio' in d) { this.retorno = b; this.mostrarPar(0); }
      if (d.ampliar) {
        this.retorno = b;
        this.ampliar(FOTOS_POR_ID.get(d.ampliar)!);
      }
      if (d.irAtrativo) {
        const destino = ATRATIVOS_POR_ID.get(d.irAtrativo);
        if (destino) { this.sairParaMapa(); this.onIrParaAtrativo(destino); }
      }
      if ('contribuir' in d) {
        this.sairParaMapa();
        this.onAbrirColaboracao('Envio de fotografia para a Galeria do Te Amo ' + nome);
      }
      if ('galeriaAula' in d && this.foto) {
        const id = this.foto.id;
        this.sairParaMapa();
        this.onAulaFoto?.(id);
      }
      if ('copiarFoto' in d) void this.compartilhar();
      if (d.passar) this.avancar(Number(d.passar));
      if ('lupa' in d) {
        const ativa = b.classList.toggle('ampliada');
        b.setAttribute('aria-pressed',String(ativa));
        b.setAttribute('aria-label',ativa ? 'Reduzir' : 'Ver detalhes');
        if (ativa) { b.scrollLeft = (b.scrollWidth-b.clientWidth)/2; b.scrollTop = (b.scrollHeight-b.clientHeight)/2; }
      }
    });
    dialog.addEventListener('keydown',e=>{
      if (e.altKey || e.metaKey || this.palco.hidden || this.palco.querySelector('.ampliada')) return;
      if (e.key==='ArrowLeft' || e.key==='ArrowRight') {
        e.preventDefault();
        this.avancar(e.key==='ArrowRight'?1:-1);
      }
    });
    let toque: Touch | undefined;
    this.palco.addEventListener('touchstart',e=>{
      toque = e.touches.length===1 && !this.palco.querySelector('.ampliada') ? e.touches[0] : undefined;
    },{passive:true});
    this.palco.addEventListener('touchend',e=>{
      if (!toque) return;
      const x=e.changedTouches[0].clientX-toque.clientX, y=e.changedTouches[0].clientY-toque.clientY;
      if (Math.abs(x)>Math.max(62,Math.abs(y)*2)) this.avancar(x<0?1:-1);
      toque=undefined;
    },{passive:true});
    dialog.addEventListener('error',e=>{
      const img=e.target;
      if (img instanceof HTMLImageElement && img.isConnected) {
        const aviso=document.createElement('span');
        aviso.textContent='Imagem indisponível. '+img.alt;
        img.replaceWith(aviso);
      }
    },true);
  }
  public abrir(foto: FotoRegistro | null = null, ensaio?: string) {
    if (ensaio) this.mostrarPar(Math.max(0,ensaios.findIndex(p=>p.slug===ensaio)));
    else if (foto) {
      if (!this.lista.includes(foto)) {
        this.busca.value='';
        this.grade.querySelector<HTMLButtonElement>('[data-reg=todas]')?.click();
      }
      this.ampliar(foto);
    } else this.voltar();
    if (!this.dialog.open) this.dialog.showModal();
  }
  public fechar() { this.dialog.close(); }
  private sairParaMapa() {
    this.fechar();
    document.querySelector<HTMLDialogElement>('#travessia[open]')?.close();
  }
  private voltar() {
    this.foto = null;
    this.par = -1;
    this.grade.hidden = false;
    this.palco.hidden = true;
    this.palco.replaceChildren();
    if (!this.grade.querySelector('#galeria-prancha')?.childElementCount) this.montarGrade();
    this.retorno?.focus({preventScroll:true});
    this.retorno = null;
  }
  private montarGrade() {
    const palavras=palavra(this.busca.value).trim().split(/\s+/);
    this.lista=FOTOS.filter(f=>{
      const a=ATRATIVOS_POR_ID.get(f.espaco);
      if (this.filtro!=='todas' && regiao(f)!==this.filtro) return false;
      const indice=palavra(`${cidade(a)} ${a?.nome} ${f.legenda} ${f.autor} ${f.dataTexto} ${f.licenca} ${f.epoca}`);
      return palavras.every(p=>indice.includes(p));
    });
    this.grade.querySelector('#galeria-total')!.textContent=`${this.lista.length} de ${FOTOS.length}`;
    this.grade.querySelector('#galeria-scroll-area')!.scrollTop=0;
    this.grade.querySelector<HTMLElement>('[data-ensaio]')!.hidden=!!this.busca.value || this.filtro!=='todas';
    this.grade.querySelector('#galeria-prancha')!.innerHTML=this.lista.map((f,i)=>{
      const a=ATRATIVOS_POR_ID.get(f.espaco)!;
      return `<figure>
        <button data-ampliar="${h(f.id)}" aria-label="Ampliar ${h(f.legenda)}">
          <img src="./${h(mini(f))}" alt="${h(f.legenda)}" loading="${i<4?'eager':'lazy'}" decoding="async"
            style="object-position:${h(f.objectPosition||'center')}"/>
          <span>${numero(i+1)}</span>
        </button>
        <figcaption><button data-ir-atrativo="${h(a.id)}">${h(a.nomeCurto)} ${icon('arrowRight',14)}</button>
        <div>${local ? '' : h(cidade(a))+' · '}${credito(f)} · <span title="${h(f.alterada)}">adaptada</span></div></figcaption>
      </figure>`;
    }).join('') || '<p>Nenhuma fotografia encontrada. Mude a região ou tente outra palavra.</p>';
  }
  private async compartilhar() {
    const link=new URL(origem[local]);
    if (this.par>=0) link.pathname = '/olhares/' + ensaios[this.par].slug + '/';
    else if (this.foto) link.pathname = '/foto/' + this.foto.id + '/';
    const resultado=this.palco.querySelector<HTMLElement>('[data-resultado]')!;
    try {
      if(navigator.share) await navigator.share({title:'Te Amo '+nome,url:link.href});
      else { await navigator.clipboard.writeText(link.href); resultado.textContent='Link copiado'; }
    } catch (e) {
      if ((e as Error).name!=='AbortError') resultado.innerHTML=`<a href="${h(link.href)}">${h(link.href)}</a>`;
    }
  }
  private avancar(dir:number) {
    const el=document.activeElement as HTMLElement;
    const destino=el?.dataset.passar;
    if(this.par>=0) this.mostrarPar((this.par+dir+ensaios.length)%ensaios.length);
    else if(this.foto && this.lista.length>1) {
      const n=this.lista.indexOf(this.foto);
      this.ampliar(this.lista[(n+dir+this.lista.length)%this.lista.length]);
    }
    if(destino) this.palco.querySelector<HTMLButtonElement>(`[data-passar="${destino}"]`)?.focus({preventScroll:true});
  }
  private tela(conteudo:string,idx:number,quantidade:number) {
    // Ao seguir um link da exposição, o endereço acompanha a obra em cartaz.
    const url = lerEndereco();
    if (url.searchParams.has('olhares') || url.searchParams.has('foto')) {
      url.searchParams.delete('olhares');
      url.searchParams.delete('foto');
      if (this.par >= 0) url.searchParams.set('olhares',ensaios[this.par].slug);
      else if (this.foto) url.searchParams.set('foto',this.foto.id);
      history.replaceState(history.state,'',linkDoGuia(url));
    }
    this.grade.hidden=true;
    this.palco.hidden=false;
    this.palco.innerHTML=`<header class="alb-bar">${barra}</header>
      <main aria-live="polite">${conteudo}</main>
      <footer><button data-passar="-1" aria-label="Anterior" ${quantidade===1?'disabled':''}>${icon('back',22)}</button>
      <div><span>${numero(idx+1)} / ${numero(quantidade)}</span>
        <div class="alb-trilho"><i style="width:${100*(idx+1)/quantidade}%"></i></div></div>
      <button data-passar="1" aria-label="Próxima" ${quantidade===1?'disabled':''}>${icon('arrowRight',22)}</button>
      </footer><span role="status" data-resultado></span>`;
    this.palco.scrollTop=0;
    this.palco.querySelector<HTMLButtonElement>('[data-voltar-galeria]')?.focus({preventScroll:true});
  }
  private ampliar(f:FotoRegistro) {
    this.foto=f;
    this.par=-1;
    const a=ATRATIVOS_POR_ID.get(f.espaco)!;
    this.tela(`<section class="alb-foto">
      <button data-lupa aria-label="Ver detalhes" aria-pressed="false">
        <img id="lightbox-img" src="./${h(f.arquivo)}" alt="${h(f.legenda)}"/>
      </button>
      <div class="alb-ficha">
        <small>${h(cidade(a))} · ${h(f.dataTexto)}</small>
        <h2>${h(f.legenda)}</h2>
        <p>${credito(f)} · ${h(f.acervo)}<br/>${h(f.alterada)}</p>
        <a class="alb-atlas" href="/atlas/#${h(f.id)}">Abrir no atlas</a>
        <button data-ir-atrativo="${h(a.id)}">Ver no mapa ${icon('arrowRight',16)}</button>
        ${this.onAulaFoto?'<button data-galeria-aula>Criar aula</button>':''}
      </div></section>`,this.lista.indexOf(f),this.lista.length);
  }
  private mostrarPar(idx:number) {
    this.par=idx;
    this.foto=null;
    const par=ensaios[idx];
    this.tela(`<section class="alb-pares">
      <div><small>Dois olhares · ${numero(idx+1)}</small><h2>${h(par.titulo)}</h2></div>
      <div class="alb-diptico">${par.imagens.map((f,i)=>{
        const base=i===local?'./':origem[i];
        return `<figure>
          <a href="${base}?foto=${encodeURIComponent(f.id)}" aria-label="Abrir fotografia em Te Amo ${i?'Londrina':'Paraná'}">
            <img src="${base}${h(f.arquivo)}" alt="${h(f.legenda)}" referrerpolicy="no-referrer" />
          </a>
          <figcaption>
            <a href="${base}?lugar=${encodeURIComponent(f.espaco)}">${h(f.cidade)} ${icon('arrowRight',16)}</a>
            <span>${h(f.nome)} · ${credito(f)} · <span title="${h(f.alterada)}">adaptada</span></span>
          </figcaption>
        </figure>`;
      }).join('')}</div>
      <p>${h(par.pergunta)}</p></section>`,idx,ensaios.length);
  }
}
