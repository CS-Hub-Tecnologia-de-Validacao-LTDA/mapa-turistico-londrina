import { lembrar } from '../lib/viagem';
import { lerEndereco, linkDoGuia } from '../lib/destino';
import { memoriaDaFicha } from '../lib/memoria';
import etapas from '../data/travessia.json';
import { ATRATIVOS_POR_ID, FOTOS_POR_ID } from '../data/catalogo';
import { escapeHtml as h, safeHttpsUrl } from '../lib/html';
import { marcaLondrinaSvg, uiIconSvg as icon } from '../lib/icones';
import { safeStorageGet, safeStorageSet } from '../lib/html';
import type { Atrativo, FotoRegistro } from '../types';
import { Trilha } from '../lib/trilha';
import '../styles/travessia.css';

type Acoes = {
  lugar: (a: Atrativo) => void;
  galeria: (f: FotoRegistro | null, ensaio?: string) => void;
  percurso: () => void;
};
const foto = (id: string) => FOTOS_POR_ID.get(id)!;
const ficha = (id: string) => ATRATIVOS_POR_ID.get(foto(id).espaco)!;
const numero = (i: number) => String(i + 1).padStart(2, '0');
const chave = 'te-amo-londrina-travessia';
const paradas = etapas.map((e) => ficha(e.foto));

function ponto([lon, lat]: number[]) {
  return [Math.round(80 + (lon + 51.33) * 300), Math.round(7 + (-23.17 - lat) * 330)];
}

// O mapa usa o contorno do IPPUL e as coordenadas das fichas. A linha indica a ordem narrativa.
async function desenharMapa(svg: SVGSVGElement) {
  try {
    const res = await fetch('./geo/contorno-londrina.geojson');
    const poligono: number[][] = (await res.json()).features[0].geometry.coordinates[0];
    const linha = poligono.map(ponto).join(' ');
    svg.querySelector('polygon')!.setAttribute('points', linha);
  } catch {
    svg.style.display = 'none';
  }
}

export function montarTravessia(dialog: HTMLDialogElement, acoes: Acoes) {
  const trilha = new Trilha();
  let idx = 0;
  let outra = false;
  let consulta = 0;
  const atual = () => foto(outra ? etapas[idx].outra! : etapas[idx].foto);
  const pontos = paradas.map((a) => ponto(a.coords));
  dialog.innerHTML = `
    <div class="via-palco" tabindex="-1" autofocus>
      <button class="via-fundo" type="button" data-cena aria-label="Ampliar a fotografia"></button>
      <img class="via-carimbo" src="./carimbo.svg" alt="" />
      <header class="via-topo">
        <div class="via-marca">${marcaLondrinaSvg(43)}<div><a href="/" class="via-capa" aria-label="Voltar à capa de Te Amo Londrina">Te Amo Londrina</a><small><a href="https://teamoparana.com.br/?viagem=londrina">Conheça o Paraná ${icon('arrowRight',12)}</a></small></div></div>
        <div class="via-acoes">

          <button class="via-dupla" data-dupla>${icon('layers',18)} Dois olhares</button>
          <button data-som aria-pressed="false" aria-label="Trilha sonora original" title="Ligar ou desligar a trilha original">
            <span class="via-onda" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span>
            <span class="via-som-legenda">Som</span>
          </button>
          <button data-galeria aria-label="Abrir galeria">${icon('camera',18)}<span>Galeria</span></button>
          <button id="btn-viagem-mapa" data-mapa>${icon('compass',18)} Abrir mapa</button>
        </div>
      </header>
      <div class="via-miolo">
        <div class="via-texto" aria-live="polite" aria-atomic="true"></div>
        <div class="via-rodape">
          <button class="via-proxima" data-seguir></button>
          <button class="via-voltar" aria-label="Parada anterior" data-voltar>${icon('back',20)}</button>
          <button class="via-aula" aria-label="Aulas com fotos" data-aula>${icon('list',18)}<span>Aulas</span></button>
          <button class="via-cartao" data-postal title="Baixar cartão-postal" aria-label="Baixar cartão-postal">
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><rect x="2" y="4" width="20" height="16" rx="2"/><path d="M2 7l10 7 10-7"/></svg><span>Postal</span>
          </button>
        </div>
        <div class="via-noticia" role="status"></div>
      </div>
      <div class="via-mini"><a class="via-atlas" href="/atlas/" aria-label="Abrir esta fotografia no atlas">Atlas</a>
        <svg role="img" aria-label="Percurso de leitura em Londrina, IPPUL" viewBox="0 0 291 216">
          <polygon fill="#0d2728" fill-opacity=".58" stroke="#fff7df" stroke-width="1.25"/>
          <polyline points="${pontos.join(' ')}" fill="none" stroke="#fff7df" stroke-dasharray="3.5 4" stroke-width="1.5"/>
          <polyline class="via-feita" fill="none" stroke="#ffc972" stroke-width="2.4"/>
          ${pontos.map(([x,y])=>`<circle cx="${x}" cy="${y}" r="3" fill="white"/>`).join('')}
          <g class="via-posicao"><circle r="10" fill="none" stroke="#ffd483" stroke-width="2"/><circle r="5.5" fill="#ffd483"/></g>
        </svg>
        <div class="via-cartografia">IPPUL · percurso de leitura</div>
      </div>
      <div class="via-legenda"></div>
      <nav class="via-indice" aria-label="Escolher parada da viagem">
        ${etapas.map((e,i) => `<button data-parada="${i}" aria-label="${numero(i)} · ${h(e.titulo)}">
          <img class="via-filme" src="./${h(foto(e.foto).arquivo)}" alt="" fetchpriority="low" loading="lazy"/>
          <span class="via-n">${numero(i)}</span><span class="via-nome">${h(e.titulo)}</span>

        </button>`).join('')}
      </nav>
    </div>`;
  const el = <T extends HTMLElement = HTMLElement>(sel: string) => dialog.querySelector<T>(sel)!;
  const svg = dialog.querySelector<SVGSVGElement>('.via-mini svg')!;
  void desenharMapa(svg);

  function mostrar(n: number, verso = false) {
    if (n < 0 || n >= etapas.length) return;
    const versao = ++consulta;
    idx = n;
    trilha.cena = (n + 3) % etapas.length;
    const e = etapas[idx];
    outra = !!e.outra && verso;
    const f = atual();
    const a = ficha(f.id);
    const img = new Image();
    img.alt = f.legenda;
    img.style.objectPosition = `${outra ? 50 : e.ponto}% 50%`;
    img.fetchPriority = 'high';
    img.src = './' + f.arquivo;
    const fundo = el('.via-fundo');
    el('.via-noticia').textContent = '';
    void img.decode().then(() => {
      if (versao !== consulta) return;
      const anterior = fundo.lastElementChild;
      fundo.append(img);
      if (anterior) window.setTimeout(() => anterior.remove(), 650);
    }).catch(() => {
      if (versao !== consulta) return;
      fundo.replaceChildren();
      el('.via-noticia').textContent = 'Imagem indisponível. ' + f.legenda;
    });
    const pos = ponto(a.coords);
    svg.querySelector<SVGGElement>('.via-posicao')!.style.transform = `translate(${pos[0]}px,${pos[1]}px)`;
    svg.querySelector('.via-feita')!.setAttribute('points', pontos.slice(0,idx+1).join(' '));
    el('.via-texto').innerHTML = `<div class="via-entrada">
      <div class="via-serie"><b>${numero(idx)} / ${etapas.length.toString().padStart(2,'0')}</b> Da estação à terra roxa</div>
      <h2 class="${e.titulo.length > 11 ? 'via-longa' : ''}">${h(e.titulo)}</h2>
      <div class="via-assunto">
        ${memoriaDaFicha(a.id) ? `<a class="via-memoria" href="${memoriaDaFicha(a.id)}">Memórias</a>` : ''}
        <button data-lugar>${icon('pin',16)} ${h(outra ? a.nomeCurto : e.assunto)} ${icon('external',14)}</button>
        ${e.outra ? `<button data-virar>${icon('layers',16)} ${h((outra ? e.depois : e.antes)!)}</button>` : ''}
      </div>
      <p>${h(outra ? e.reverso! : e.texto)}</p>
    </div>`;
    el<HTMLAnchorElement>('.via-atlas').href='/atlas/#'+f.id;
    el('.via-fundo').setAttribute('aria-label','Ampliar foto. ' + f.legenda);
    el('.via-legenda').innerHTML = `<button data-inteira>${icon('camera',15)} ${h(f.autor)} · ${h(f.dataTexto)}</button>
        <button data-enviar aria-label="Compartilhar esta parada" title="Compartilhar esta parada">${icon('share',17)}</button>
        <a href="${h(safeHttpsUrl(f.licencaUrl) || '#')}" target="_blank" rel="noopener noreferrer">${h(f.licenca)}</a>`;
    el('[data-seguir]').innerHTML = `${idx < etapas.length-1 ? 'Próxima parada' : 'Explorar roteiros'} ${icon('arrowRight',20)}`;
    el<HTMLButtonElement>('[data-voltar]').disabled = idx === 0;
    dialog.querySelectorAll<HTMLButtonElement>('[data-parada]').forEach((btn,i) => {
      if (i === idx) btn.setAttribute('aria-current','step');
      else btn.removeAttribute('aria-current');
      btn.classList.toggle('via-passou',i < idx);
    });
    safeStorageSet('session',chave,e.slug);
    lembrar({tipo:'viagem', id:e.slug, verso:outra, nome:e.assunto});
    // Um link da viagem acompanha a cena e sua segunda fotografia.
    const url = lerEndereco();
    if (url.searchParams.has('viagem') || url.searchParams.has('mapa') || !url.search) {
      url.searchParams.set('viagem',e.slug);
      if (outra) url.searchParams.set('verso','1');
      else url.searchParams.delete('verso');
      history.replaceState(history.state,'',linkDoGuia(url));
    }
  }

  const pararSom = () => {
    trilha.parar();
    el('[data-som]').setAttribute('aria-pressed','false');
  };
  function seguir() {
    if (idx + 1 < etapas.length) mostrar(idx+1);
    else { dialog.close(); acoes.percurso(); }
  }
  dialog.addEventListener('click', async (ev) => {
    const b = (ev.target as Element).closest('button');
    if (!b) return;
    const d = b.dataset;
    const e = etapas[idx];
    if (d.parada !== undefined) mostrar(Number(d.parada));
    if ('voltar' in d) mostrar(idx-1);
    if ('seguir' in d) seguir();
    if ('virar' in d) {
      mostrar(idx,!outra);
      el('[data-virar]').focus({preventScroll:true});
    }
    if ('dupla' in d) {
      pararSom();
      acoes.galeria(null, 'agua');
    }
    if ('mapa' in d) dialog.close();
    if ('lugar' in d) { dialog.close(); acoes.lugar(ficha(atual().id)); }
    if ('galeria' in d || 'inteira' in d || 'cena' in d) { pararSom(); acoes.galeria('galeria' in d ? null : atual()); }
    if ('aula' in d) { window.location.assign('https://teamoparana.com.br/?aula=' + encodeURIComponent(e.aula)); }
    if ('som' in d) {
      if (b.getAttribute('aria-pressed') === 'true') pararSom();
      else {
        b.setAttribute('aria-pressed','true');
        try { await trilha.ligar(); }
        catch { pararSom(); el('.via-noticia').textContent = 'O som está indisponível neste navegador.'; }
      }
    }
    if ('enviar' in d) {
      const link = new URL('/viagem/' + e.slug + (outra ? '/verso/' : '/'), location.origin);
      try {
        if (navigator.share) await navigator.share({title: e.assunto, url: link.href});
        else {
          await navigator.clipboard.writeText(link.href);
          el('.via-noticia').textContent = 'Link da parada copiado!';
        }
      } catch (err) {
        if (!(err instanceof Error && err.name === 'AbortError')) el('.via-noticia').textContent = link.href;
      }
    }
    if ('postal' in d) {
      const f = atual();
      const versao = consulta;
      b.disabled = true;
      try {
        const { baixar } = await import('../lib/postalTravessia');
        await baixar(f, e.slug, numero(idx), outra);
        if (versao === consulta) el('.via-noticia').textContent = 'Postal pronto para guardar ou compartilhar.';
      } catch {
        if (versao === consulta) el('.via-noticia').textContent = 'O postal precisa da foto completa. Tente de novo.';
      } finally { b.disabled = false; }
    }
  });
  dialog.addEventListener('keydown', (ev) => {
    if (ev.altKey || ev.metaKey || ev.ctrlKey) return;
    if (ev.key === 'ArrowLeft' || ev.key === 'ArrowRight') {
      ev.preventDefault();
      const n = idx + (ev.key === 'ArrowLeft' ? -1 : 1);
      mostrar(n);
      if ((ev.target as HTMLElement).hasAttribute('data-parada')) el(`[data-parada="${idx}"]`).focus();
    }
  });
  let ultimoGesto = -Infinity;
  dialog.addEventListener('click', ev => {
    if (ev.detail && performance.now() - ultimoGesto < 350) {
      ev.stopImmediatePropagation();
      ev.preventDefault();
    }
  },true);
  let toque: Touch | undefined;
  dialog.addEventListener('touchstart', (ev) => { toque = ev.touches.length === 1 ? ev.touches[0] : undefined; }, {passive:true});
  dialog.addEventListener('touchend', (ev) => {
    if (!toque) return;
    const dx = ev.changedTouches[0].clientX - toque.clientX;
    const dy = ev.changedTouches[0].clientY - toque.clientY;
    if (Math.abs(dx) > Math.max(58, Math.abs(dy)*2)) {
      ultimoGesto = performance.now();
      mostrar(idx + (dx < 0 ? 1 : -1));
    }
    toque = undefined;
  }, {passive:true});
  document.addEventListener('visibilitychange', () => { if (document.hidden) pararSom(); });
  dialog.addEventListener('close', () => {
    pararSom();
    const url = lerEndereco();
    if (url.searchParams.has('viagem')) {
      url.searchParams.delete('viagem');
      url.searchParams.delete('verso');
      history.replaceState(history.state,'',linkDoGuia(url));
    }
  });
  return (slug?: string, verso = false) => {
    const inicio = slug || safeStorageGet('session', chave);
    mostrar(Math.max(0, etapas.findIndex((e) => e.slug === inicio)), verso);
    dialog.showModal();
  };
}
