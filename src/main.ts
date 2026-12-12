import { ligarFicha, lembrar, normalizar, relevancia } from './lib/viagem';
import { lerEndereco, linkDoGuia } from './lib/destino';
import './maplibre-minimal.css';
import './style.css';
import './styles/caderno.css';
import { FichaAtrativo } from './components/FichaAtrativo';
import { MapaInterativo } from './components/MapaInterativo';
import type { AbaComtur } from './components/PortfolioComturModal';
import {
  ATRATIVOS,
  ATRATIVOS_IDS,
  ATRATIVOS_POR_ID,
  FOTOS_POR_ID,
  CATEGORIAS,
  CATEGORIAS_POR_ID,
  REGIOES,
  REGIOES_POR_ID,
  ROTEIROS,
  fotoDoAtrativo,
  urlRoteiroGoogleMaps,
  urlWhatsAppTexto,
} from './data/catalogo';
import { distanciaKm, formatarDistancia } from './lib/geo';
import { escapeHtml } from './lib/html';
import { type UiIconNome, iconeCategoriaSvg, marcaLondrinaSvg, uiIconSvg } from './lib/icones';
import { alternarCarimbo, carregarPassaporte, dataRegistro, IDS_LEITURA } from './lib/passaporte';
import type { Atrativo, CategoriaId, EstadoPassaporte, FotoRegistro, MomentoTag, RegiaoId, Roteiro } from './types';

// Carregamento não-bloqueante das fontes editoriais (sem bloquear FCP e 100% compatível com CSP script-src 'self')
(function carregarFontesNaoBloqueantes() {
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href =
    'https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght@0,9..144,600;0,9..144,700;1,9..144,400;1,9..144,500&family=IBM+Plex+Mono:wght@400;500;600&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap';
  document.head.appendChild(link);
})();

type AbaPainel = 'explorar' | 'roteiros';

interface EstadoApp {
  abaPainel: AbaPainel;
  busca: string;
  categoriaAtiva: CategoriaId | 'todas';
  regiaoAtiva: RegiaoId | 'todas';
  momentoAtivo: MomentoTag | 'todos';
  ordenarPorDistancia: boolean;
  coordsUsuario: [number, number] | null;
  roteiroAtivoId: string | null;
  atrativoSelecionadoId: string | null;
  passaporte: EstadoPassaporte;
  sheetExpandidoMobile: boolean;
  painelRecolhidoDesktop: boolean;
  modoSatelite: boolean;
}

const MOMENTOS_OPCOES: Array<{ id: MomentoTag; label: string; icone: UiIconNome }> = [
  { id: 'gratuito', label: 'Gratuito', icone: 'free' },
  { id: 'domingo', label: 'Domingo', icone: 'sun' },
  { id: 'noite', label: 'À noite', icone: 'moon' },
  { id: 'criancas', label: 'Com crianças', icone: 'kids' },
  { id: 'chuva', label: 'Dia de chuva', icone: 'rain' },
  { id: 'por-do-sol', label: 'Pôr do sol', icone: 'sunset' },
];

const LIMITE_AUTO_RECOLHER_SIDEBAR = 1560;

const estado: EstadoApp = {
  abaPainel: 'explorar',
  busca: '',
  categoriaAtiva: 'todas',
  regiaoAtiva: 'todas',
  momentoAtivo: 'todos',
  ordenarPorDistancia: false,
  coordsUsuario: null,
  roteiroAtivoId: null,
  atrativoSelecionadoId: null,
  passaporte: carregarPassaporte(ATRATIVOS_IDS),
  sheetExpandidoMobile: false,
  painelRecolhidoDesktop: false,
  modoSatelite: false,
};

// Elementos do DOM
// O atlas só aparece depois que seu CSS chega e antes de medir o mapa.
document.querySelector('.preparar-guia')?.remove();
document.getElementById('app')!.hidden = false;
const elWorkspace = document.getElementById('workspace')!;
const elBarraRegioes = document.getElementById('barra-regioes')!;
const elPainelLateral = document.getElementById('painel-lateral')!;
const elPainelConteudo = document.getElementById('painel-conteudo')!;
const elBtnReabrirPainel = document.getElementById('btn-reabrir-painel') as HTMLButtonElement;
const elMapaPalco = document.getElementById('mapa-palco')!;
const elMapaContainer = document.getElementById('mapa-container')!;
const elMapaControles = document.getElementById('mapa-controles-stack')!;
const elRoteiroBanner = document.getElementById('roteiro-banner')!;
const elFichaDrawer = document.getElementById('ficha-drawer')!;
const elDialogPassaporte = document.getElementById('dialog-passaporte') as HTMLDialogElement;
const elDialogComtur = document.getElementById('dialog-comtur') as HTMLDialogElement;
const elDialogGaleria = document.getElementById('dialog-galeria') as HTMLDialogElement;
const elContadorPassaporte = document.getElementById('contador-passaporte')!;
const elMobileSheetLabel = document.getElementById('mobile-sheet-label')!;
const elBtnToggleSheet = document.getElementById('btn-toggle-sheet') as HTMLButtonElement;
const elToast = document.getElementById('toast')!;
const travessia = document.getElementById('travessia') as HTMLDialogElement;

// Injeta ícones SVG autorais no shell estático
document.getElementById('brand-mark-slot')!.innerHTML = marcaLondrinaSvg(32);
document.getElementById('pass-icone-slot')!.innerHTML = uiIconSvg('passport', 16);
document.getElementById('ico-gps')!.innerHTML = uiIconSvg('gps', 15);
document.getElementById('ico-compass')!.innerHTML = uiIconSvg('compass', 15);
document.getElementById('ico-satelite')!.innerHTML = uiIconSvg('satellite', 15);
document.getElementById('ico-layers')!.innerHTML = uiIconSvg('layers', 15);
document.getElementById('ico-recolher')!.innerHTML = uiIconSvg('back', 15);
document.getElementById('ico-reabrir')!.innerHTML = uiIconSvg('list', 15);
document.getElementById('ico-viagem')!.innerHTML = uiIconSvg('route', 17);
document.getElementById('tab-roteiros')!.textContent = `Roteiros (${ROTEIROS.length})`;

// Toast no Top Layer via Popover API (renderiza SEMPRE acima de <dialog>::backdrop!)
let toastTimer: number | undefined;
function mostrarToast(msg: string): void {
  elToast.textContent = msg;
  const temPopover = typeof elToast.showPopover === 'function';
  if (temPopover) {
    try {
      if (elToast.matches(':popover-open')) elToast.hidePopover();
      elToast.showPopover();
    } catch {
      // fallback de classe
    }
  }
  elToast.classList.add('is-visible');
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    elToast.classList.remove('is-visible');
    if (temPopover) {
      try {
        if (elToast.matches(':popover-open')) elToast.hidePopover();
      } catch {
        // silencioso
      }
    }
  }, 3200);
}

// Estado unificado da sidebar flutuante no desktop (elimina bugs de resize e mantém ScaleControl visível!)
function isSidebarVisivelDesktop(): boolean {
  if (window.innerWidth < 960) return false;
  return (
    !elPainelLateral.classList.contains('is-collapsed-desktop') &&
    !elPainelLateral.classList.contains('is-auto-hidden')
  );
}

function sincronizarEstadoSidebar(): void {
  const isDesktop = window.innerWidth >= 960;
  const fichaAberta = ficha.estaAberta();

  if (!isDesktop) {
    elPainelLateral.classList.remove('is-auto-hidden');
    elWorkspace.classList.remove('is-sidebar-visivel');
    elBtnReabrirPainel.hidden = true;
    return;
  }

  const deveAutoOcultar = fichaAberta && window.innerWidth < LIMITE_AUTO_RECOLHER_SIDEBAR;
  elPainelLateral.classList.toggle('is-auto-hidden', deveAutoOcultar);
  elPainelLateral.classList.toggle('is-collapsed-desktop', estado.painelRecolhidoDesktop);

  const visivel = isSidebarVisivelDesktop();
  elWorkspace.classList.toggle('is-sidebar-visivel', visivel);
  elBtnReabrirPainel.hidden = visivel;
}

// Lazy loaders para manter o bundle inicial enxuto
let passaporteModalInst: import('./components/PassaporteModal').PassaporteModal | null = null;
let comturModalInst: import('./components/PortfolioComturModal').PortfolioComturModal | null = null;
let galeriaModalInst: import('./components/GaleriaModal').GaleriaModal | null = null;

async function abrirPassaporte(): Promise<void> {
  if (!passaporteModalInst) {
    const { PassaporteModal } = await import('./components/PassaporteModal');
    passaporteModalInst = new PassaporteModal(
      elDialogPassaporte,
      (atrativo) => selecionarAtrativo(atrativo, true),
      () => void abrirSobre('parceiros'),
      mostrarToast,
    );
  }
  passaporteModalInst.abrir(estado.passaporte);
}

async function abrirSobre(aba: AbaComtur = 'projeto', assunto = ''): Promise<void> {
  if (!comturModalInst) {
    const { PortfolioComturModal } = await import('./components/PortfolioComturModal');
    comturModalInst = new PortfolioComturModal(elDialogComtur, mostrarToast);
  }
  comturModalInst.abrir(aba, assunto);
}

async function abrirGaleria(fotoInicial: FotoRegistro | null = null, ensaio?: string): Promise<void> {
  if (!galeriaModalInst) {
    const { GaleriaModal } = await import('./components/GaleriaModal');
    galeriaModalInst = new GaleriaModal(
      elDialogGaleria,
      (atrativo) => selecionarAtrativo(atrativo, true),
      (assunto) => void abrirSobre('colaborar', assunto || ''),
    );
  }
  galeriaModalInst.abrir(fotoInicial, ensaio);
}

function sincronizarControlesSatelite(ativo: boolean): void {
  estado.modoSatelite = ativo;
  elMapaPalco.classList.toggle('is-satelite', ativo);
  const btnSat = document.getElementById('btn-satelite') as HTMLButtonElement | null;
  if (btnSat) {
    btnSat.classList.toggle('is-active', ativo);
    btnSat.setAttribute('aria-pressed', String(ativo));
    btnSat.title = ativo
      ? 'Voltar ao Mapa Atlas Terra Roxa'
      : 'Alternar para Satélite Híbrido (com ruas e nomes por cima)';
  }
}

const mapa = new MapaInterativo({
  container: elMapaContainer,
  onSelecionarAtrativo: (atrativo) => selecionarAtrativo(atrativo, true),
  isSidebarVisivelDesktop,
  onAviso: mostrarToast,
  onSateliteAlterado: (ativo) => {
    sincronizarControlesSatelite(ativo);
    atualizarUrl(false);
  },
});

function fecharFichaLimpa(atualizarHistorico = true): void {
  estado.atrativoSelecionadoId = null;
  ficha.fechar();
  elMapaControles.classList.remove('is-shifted');
  elMapaPalco.classList.remove('is-ficha-aberta');
  elPainelLateral.classList.remove('is-auto-hidden');
  sincronizarEstadoSidebar();
  atualizarSelecaoCards();
  sincronizarMapa();
  if (painelAnterior) {
    const anterior = painelAnterior;
    painelAnterior = undefined;
    if (atualizarHistorico && anterior.aba === estado.abaPainel && anterior.regiao === estado.regiaoAtiva)
      restaurarPainel(anterior);
  }
  if (atualizarHistorico) atualizarUrl(false);
}

const ficha = new FichaAtrativo(elFichaDrawer, {
  onFechar: () => fecharFichaLimpa(true),
  onAlternarCarimbo: (atrativoId) => {
    const res = alternarCarimbo(carregarPassaporte(ATRATIVOS_IDS), atrativoId);
    if (!res.salvo) {
      mostrarToast('O navegador não permitiu salvar a alteração.');
      return;
    }
    estado.passaporte = res.estado;
    const atrativo = ATRATIVOS_POR_ID.get(atrativoId);
    ficha.atualizarEstadoCarimbo(res.carimbado, dataRegistro(res.estado, atrativoId));
    atualizarContadorPassaporte();
    sincronizarMapa();
    if (!IDS_LEITURA.has(atrativoId)) atualizarCarimboCardInPlace(atrativoId, res.carimbado);
    if (estado.abaPainel === 'roteiros') renderizarAbaRoteiros();
    if (IDS_LEITURA.has(atrativoId)) {
      mostrarToast(res.carimbado ? 'Leitura registrada.' : 'Marcação de leitura retirada.');
      return;
    }
    mostrarToast(
      res.carimbado
        ? `Carimbo adicionado: ${atrativo?.nomeCurto || 'Lugar visitado'}!`
        : `Carimbo removido de ${atrativo?.nomeCurto || 'atrativo'}.`,
    );
  },
  onAbrirColaboracao: (assunto) => {
    void abrirSobre('colaborar', assunto || '');
  },
  onAbrirAgenda2030: () => {
    void abrirSobre('agenda2030');
  },
  onAbrirLightbox: (foto) => {
    void abrirGaleria(foto);
  },
  onToast: mostrarToast,
});

function roteiroAtivo(): Roteiro | null {
  if (!estado.roteiroAtivoId) return null;
  return ROTEIROS.find((r) => r.id === estado.roteiroAtivoId) || null;
}

const normalizarTexto = normalizar;

const INDICE_BUSCA = new Map<string, string>(
  ATRATIVOS.map((a) => [
    a.id,
    normalizarTexto(
      `${a.nome} ${a.nomeCurto} ${a.subtipo || ''} ${a.imperdivel || ''} ${a.resumo} ${a.endereco} ${a.seloEspecial || ''} ${a.faixaPreco || ''}`,
    ),
  ]),
);

function filtrarAtrativos(): Atrativo[] {
  const termo = normalizarTexto(estado.busca.trim());
  const notas = new Map<string, number>();
  const lista = ATRATIVOS.filter((a) => {
    if (a.modoLeitura && (estado.ordenarPorDistancia || estado.momentoAtivo !== 'todos')) return false;
    if (estado.categoriaAtiva !== 'todas' && a.categoria !== estado.categoriaAtiva) return false;
    if (estado.regiaoAtiva !== 'todas' && a.regiao !== estado.regiaoAtiva) return false;
    if (estado.momentoAtivo !== 'todos' && !a.momentos.includes(estado.momentoAtivo)) return false;
    if (termo) {
      const alvo = INDICE_BUSCA.get(a.id) || '';
      const nota = relevancia([normalizar(a.nome), normalizar(a.nomeCurto)], alvo, termo);
      if (nota < 0) return false;
      notas.set(a.id, nota);
    }
    return true;
  });

  if (estado.ordenarPorDistancia && estado.coordsUsuario) {
    const origem = estado.coordsUsuario;
    return [...lista].sort((a, b) => distanciaKm(origem, a.coords) - distanciaKm(origem, b.coords));
  }

  // Sem busca ou GPS ativo, prioriza destaques com foto no topo para primeira dobra 100% fotográfica
  if (!termo) {
    return [...lista].sort((a, b) => {
      const score = (x: Atrativo) => (fotoDoAtrativo(x) ? 2 : 0) + (x.destaque ? 3 : 0);
      return score(b) - score(a);
    });
  }

  return lista.sort((a,b) => notas.get(a.id)! - notas.get(b.id)!);
}

function sincronizarMapa(): void {
  const roteiro = roteiroAtivo();
  const visiveis = roteiro ? ATRATIVOS : filtrarAtrativos();
  mapa.atualizarMarcadores(visiveis.filter(a => !a.modoLeitura), estado.passaporte.visitados, roteiro,
    IDS_LEITURA.has(estado.atrativoSelecionadoId || '') ? null : estado.atrativoSelecionadoId);
  renderizarBannerRoteiro(roteiro);
}

// A busca e a posição da lista permanecem no histórico desta aba, fora dos links.
function painelAtual() {
  return {
    busca: estado.busca, categoria: estado.categoriaAtiva, momento: estado.momentoAtivo,
    foco: document.activeElement?.closest<HTMLElement>('[data-card-id]')?.dataset.cardId,
    regiao: estado.regiaoAtiva, aba: estado.abaPainel, expandido: estado.sheetExpandidoMobile,
    meio: elPainelLateral.classList.contains('is-meio'), topo: elPainelConteudo.scrollTop,
  };
}
let painelAnterior: ReturnType<typeof painelAtual> | undefined;

function restaurarPainel(painel: ReturnType<typeof painelAtual>) {
  estado.busca = painel.busca;
  estado.categoriaAtiva = painel.categoria;
  estado.momentoAtivo = painel.momento;
  estado.regiaoAtiva = painel.regiao;
  estado.abaPainel = painel.aba;
  definirSheetMobile(painel.expandido, painel.meio);
  atualizarAbasPainelUI();
  renderizarBarraRegioes();
  if (painel.aba === 'explorar') montarAbaExplorar();
  else renderizarAbaRoteiros();
  elPainelConteudo.scrollTop = painel.topo;
  if (painel.foco && ATRATIVOS_POR_ID.has(painel.foco)) {
    elPainelConteudo.querySelector<HTMLElement>(`[data-card-id="${CSS.escape(painel.foco)}"]`)?.focus({preventScroll:true});
  }
  sincronizarMapa();
}

function selecionarAtrativo(atrativo: Atrativo, voar = true, empurrarHistorico = true): void {
  if (empurrarHistorico && !estado.atrativoSelecionadoId) {
    painelAnterior = painelAtual();
    history.replaceState({ ...history.state, painel: painelAnterior }, '');
  }
  estado.atrativoSelecionadoId = atrativo.id;
  if (window.innerWidth < 960) {
    definirSheetMobile(false);
  }
  elMapaControles.classList.add('is-shifted');
  elMapaPalco.classList.add('is-ficha-aberta');
  const dataCarimbo = dataRegistro(estado.passaporte, atrativo.id);
  ficha.abrir(atrativo, Boolean(dataCarimbo), dataCarimbo, estado.coordsUsuario);
  sincronizarEstadoSidebar();
  atualizarSelecaoCards();
  sincronizarMapa();
  if (voar && !atrativo.modoLeitura) mapa.voarParaAtrativo(atrativo, true);
  atualizarUrl(empurrarHistorico);
  // Persista antes de um eventual reload. O Firefox pode perder history.state
  // durante a troca do HTML da história pelo mapa.
  if (painelAnterior) {
    try {
      sessionStorage.setItem('te-amo:reabrir', JSON.stringify({
        destino: lerEndereco().href, painel: painelAnterior,
      }));
    } catch { /* a ficha continua disponível */ }
  }
  const passeio = roteiroAtivo()?.paradas.includes(atrativo.id) ? estado.roteiroAtivoId : null;
  ligarFicha(elFichaDrawer, atrativo.id, passeio, true);
  lembrar({tipo:'lugar', id:atrativo.id, passeio:passeio || undefined, nome:atrativo.nomeCurto});
  if (painelAnterior) {
    for (const link of elFichaDrawer.querySelectorAll<HTMLAnchorElement>('.rede-irma, .ler-historia')) {
      link.addEventListener('click', () => {
        try { sessionStorage.setItem('te-amo:painel:' + atrativo.id, JSON.stringify(painelAnterior)); } catch { /* opcional */ }
      });
    }
  }
}

function ativarRoteiro(roteiroId: string | null, atualizarHist = true): void {
  estado.roteiroAtivoId = roteiroId;
  const r = roteiroAtivo();
  if (r) {
    estado.categoriaAtiva = 'todas';
    estado.regiaoAtiva = 'todas';
    estado.momentoAtivo = 'todos';
    estado.busca = '';
    if (window.innerWidth < 960) {
      definirSheetMobile(false);
    }
    sincronizarMapa();
    mapa.enquadrarRoteiro(r, ficha.estaAberta());
    mostrarToast(`Roteiro ativo: ${r.nome} (${r.paradas.length} paradas · ${r.distanciaAprox})`);
  } else {
    sincronizarMapa();
  }
  renderizarBarraRegioes();
  if (estado.abaPainel === 'roteiros') renderizarAbaRoteiros();
  else montarAbaExplorar();
  if (atualizarHist) atualizarUrl(true);
}

async function solicitarLocalizacaoUsuario(): Promise<void> {
  mostrarToast('Localizando sua posição...');
  const res = await mapa.centralizarUsuario();
  if (res.coords) {
    estado.coordsUsuario = res.coords;
    estado.ordenarPorDistancia = true;
    if (estado.abaPainel !== 'explorar' || estado.roteiroAtivoId) {
      estado.abaPainel = 'explorar';
      atualizarAbasPainelUI();
      ativarRoteiro(null, false);
      atualizarUrl(false);
    }
    if (window.innerWidth < 960) definirSheetMobile(true, true);
    atualizarChipsExplorar();
    atualizarListaExplorarSeAtiva();
    sincronizarMapa();
  }
  mostrarToast(res.mensagem);
}

function atualizarContadorPassaporte(): void {
  const qtd = Object.keys(estado.passaporte.visitados).filter((id) => ATRATIVOS_POR_ID.has(id)).length;
  elContadorPassaporte.textContent = String(qtd);
}

function atualizarSelecaoCards(): void {
  elPainelConteudo.querySelectorAll<HTMLButtonElement>('[data-card-id]').forEach((btn) => {
    btn.classList.toggle('is-selected', btn.dataset.cardId === estado.atrativoSelecionadoId);
  });
}

function atualizarCarimboCardInPlace(atrativoId: string, carimbado: boolean): void {
  if (estado.abaPainel !== 'explorar') return;
  const card = elPainelConteudo.querySelector<HTMLButtonElement>(`[data-card-id="${CSS.escape(atrativoId)}"]`);
  if (!card) return;
  const thumb = card.querySelector<HTMLElement>('.atrativo-thumb');
  if (!thumb) return;
  const existente = thumb.querySelector('.thumb-carimbo');
  if (carimbado && !existente) {
    thumb.insertAdjacentHTML(
      'beforeend',
      `<span class="thumb-carimbo" title="Carimbado no Passaporte">${uiIconSvg('check', 12)}</span>`,
    );
  } else if (!carimbado && existente) {
    existente.remove();
  }
}

function definirSheetMobile(expandido: boolean, meio = false): void {
  if (!expandido || meio) elPainelLateral.classList.remove('is-buscando');
  elPainelLateral.classList.toggle('is-meio', expandido && meio);
  estado.sheetExpandidoMobile = expandido;
  elPainelLateral.classList.toggle('is-expanded', expandido);
  elBtnToggleSheet.setAttribute('aria-expanded', String(expandido));
}

function renderizarBarraRegioes(): void {
  elBarraRegioes.innerHTML = `
    <button
      type="button"
      class="regiao-pill ${estado.regiaoAtiva === 'todas' && !estado.roteiroAtivoId ? 'is-active' : ''}"
      aria-pressed="${estado.regiaoAtiva === 'todas' && !estado.roteiroAtivoId}"
      data-regiao="todas"
    >
      Todas (${ATRATIVOS.length})
    </button>
    ${REGIOES.map((r) => {
      const ativo = estado.regiaoAtiva === r.id;
      return `
        <button
          type="button"
          class="regiao-pill ${ativo ? 'is-active' : ''}"
          aria-pressed="${ativo}"
          data-regiao="${r.id}"
          style="--reg-cor: ${r.cor}"
        >
          <span class="regiao-dot" style="background:${r.cor}" aria-hidden="true"></span>
          ${escapeHtml(r.nomeCurto)}
        </button>`;
    }).join('')}
  `;

  elBarraRegioes.querySelectorAll<HTMLButtonElement>('[data-regiao]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.regiao as RegiaoId | 'todas';
      estado.roteiroAtivoId = null;
      estado.regiaoAtiva = id;
      estado.abaPainel = 'explorar';
      atualizarAbasPainelUI();
      renderizarBarraRegioes();
      montarAbaExplorar();
      sincronizarMapa();
      atualizarUrl(false);
      if (id === 'todas') {
        mapa.resetarVisao(ficha.estaAberta());
      } else {
        const reg = REGIOES_POR_ID.get(id);
        if (reg) mapa.voarParaRegiao(reg, ficha.estaAberta());
      }
    });
  });
}

function renderizarBannerRoteiro(roteiro: Roteiro | null): void {
  if (!roteiro) {
    elRoteiroBanner.hidden = true;
    elRoteiroBanner.innerHTML = '';
    return;
  }
  elRoteiroBanner.hidden = false;
  elRoteiroBanner.style.setProperty('--rot-cor', roteiro.cor);
  elRoteiroBanner.innerHTML = `
    <div class="roteiro-banner-info">
      <span class="roteiro-banner-kicker">${roteiro.paradas.length} paradas · ${escapeHtml(roteiro.duracao)} · ${escapeHtml(roteiro.distanciaAprox)}</span>
      <a class="roteiro-bilhete" href="/passeios/${escapeHtml(roteiro.id)}/"><strong>${escapeHtml(roteiro.nome)}</strong><span>Ver paradas e imprimir</span></a>
    </div>
    <button type="button" class="roteiro-banner-sair" id="btn-limpar-roteiro" aria-label="Sair do roteiro ativo">
      ${uiIconSvg('close', 14)} Limpar
    </button>
  `;
  elRoteiroBanner.querySelector('#btn-limpar-roteiro')?.addEventListener('click', () => ativarRoteiro(null));
}

function atualizarAbasPainelUI(): void {
  const tabs = document.querySelectorAll<HTMLButtonElement>('[data-painel-tab]');
  tabs.forEach((btn) => {
    const ativo = btn.dataset.painelTab === estado.abaPainel;
    btn.classList.toggle('is-active', ativo);
    btn.setAttribute('aria-selected', String(ativo));
    btn.tabIndex = ativo ? 0 : -1;
  });
  elPainelConteudo.setAttribute('aria-labelledby', `tab-${estado.abaPainel}`);
}

/**
 * Monta a estrutura da aba Explorar UMA vez (preservando foco/IME na busca)
 * com 2 trilhas horizontais enxutas de filtros (Categorias + Momentos/Perto de mim).
 */
function montarAbaExplorar(): void {
  elPainelConteudo.innerHTML = `
    <div class="explorar-filtros">
      <label class="busca-wrap">
        <span class="sr-only">Buscar lugares em Londrina</span>
        <span class="busca-icone" aria-hidden="true">${uiIconSvg('search', 15)}</span>
        <input type="search" id="input-busca" autocomplete="off" placeholder="Buscar: café, pastel, bar, Igapó, museu..." />
      </label>

      <div class="filtros-cat" id="filtros-cat" role="group" aria-label="Filtrar por categoria"></div>
      <div class="filtros-momento" id="filtros-momento" role="group" aria-label="Filtrar por momento ou proximidade"></div>
      <div id="regiao-resumo-slot"></div>
    </div>

    <div class="lista-meta" id="lista-meta" aria-live="polite"></div>
    <div class="atrativos-lista" id="atrativos-lista"></div>
  `;

  const inputBusca = elPainelConteudo.querySelector<HTMLInputElement>('#input-busca')!;
  inputBusca.value = estado.busca;
  inputBusca.addEventListener('focus', () => {
    elPainelLateral.classList.add('is-buscando');
    if (window.innerWidth < 960) definirSheetMobile(true);
  });

  let debounceLista: number | undefined;
  let debounceMapa: number | undefined;
  inputBusca.addEventListener('input', () => {
    estado.busca = inputBusca.value;
    if (estado.roteiroAtivoId) {
      estado.roteiroAtivoId = null;
      atualizarUrl(false);
    }
    window.clearTimeout(debounceLista);
    debounceLista = window.setTimeout(() => atualizarListaExplorarSeAtiva(), 85);
    window.clearTimeout(debounceMapa);
    debounceMapa = window.setTimeout(() => sincronizarMapa(), 150);
  });

  const elLista = elPainelConteudo.querySelector<HTMLElement>('#atrativos-lista')!;
  elLista.addEventListener('click', (ev) => {
    const btnCard = (ev.target as HTMLElement | null)?.closest<HTMLButtonElement>('[data-card-id]');
    if (!btnCard) return;
    const a = ATRATIVOS_POR_ID.get(btnCard.dataset.cardId || '');
    if (a) selecionarAtrativo(a, true);
  });

  // Único listener delegando fallback de erro de thumbnails (substitui ~80 listeners por render)
  elLista.addEventListener(
    'error',
    (ev) => {
      const alvo = ev.target;
      if (!(alvo instanceof HTMLImageElement)) return;
      const box = alvo.closest<HTMLElement>('.atrativo-thumb');
      if (!box) return;
      const cat = (box.dataset.thumbCat as CategoriaId) || 'patrimonio';
      box.classList.add('is-monograma');
      alvo.remove();
      box.insertAdjacentHTML('afterbegin', `<span class="atrativo-thumb-icone">${iconeCategoriaSvg(cat, 24)}</span>`);
    },
    true,
  );

  atualizarChipsExplorar();
  atualizarListaExplorarSeAtiva();
}

function atualizarChipsExplorar(): void {
  const elCat = elPainelConteudo.querySelector<HTMLElement>('#filtros-cat');
  const elMom = elPainelConteudo.querySelector<HTMLElement>('#filtros-momento');
  const elReg = elPainelConteudo.querySelector<HTMLElement>('#regiao-resumo-slot');
  if (!elCat || !elMom || !elReg) return;

  elCat.innerHTML = `
    <button type="button" class="chip-cat ${estado.categoriaAtiva === 'todas' ? 'is-active' : ''}" aria-pressed="${estado.categoriaAtiva === 'todas'}" data-cat="todas">
      Tudo
    </button>
    ${CATEGORIAS.map((c) => {
      const ativo = estado.categoriaAtiva === c.id;
      return `
        <button type="button" class="chip-cat ${ativo ? 'is-active' : ''}" aria-pressed="${ativo}" data-cat="${c.id}" style="--chip-cor: ${c.cor}">
          ${iconeCategoriaSvg(c.id, 13)} ${escapeHtml(c.nomeCurto)}
        </button>`;
    }).join('')}
  `;

  elMom.innerHTML = `
    <button type="button" class="chip-momento ${estado.ordenarPorDistancia ? 'is-active' : ''}" aria-pressed="${estado.ordenarPorDistancia}" data-ordenar-dist>
      ${uiIconSvg('gps', 13)} Perto de mim
    </button>
    ${MOMENTOS_OPCOES.map((m) => {
      const ativo = estado.momentoAtivo === m.id;
      return `
        <button type="button" class="chip-momento ${ativo ? 'is-active' : ''}" aria-pressed="${ativo}" data-momento="${m.id}">
          ${uiIconSvg(m.icone, 13)} ${escapeHtml(m.label)}
        </button>`;
    }).join('')}
  `;

  const regiaoObj = estado.regiaoAtiva !== 'todas' ? REGIOES_POR_ID.get(estado.regiaoAtiva) : null;
  elReg.innerHTML = regiaoObj
    ? `
      <div class="regiao-resumo-box">
        <div class="regiao-resumo-topo">
          <strong>${escapeHtml(regiaoObj.nome)}</strong>
          <button type="button" data-limpar-regiao>Ver cidade toda</button>
        </div>
        <p>${escapeHtml(regiaoObj.resumo)}</p>
      </div>`
    : '';

  elCat.querySelectorAll<HTMLButtonElement>('[data-cat]').forEach((btn) => {
    btn.addEventListener('click', () => {
      estado.categoriaAtiva = btn.dataset.cat as CategoriaId | 'todas';
      estado.roteiroAtivoId = null;
      atualizarChipsExplorar();
      atualizarListaExplorarSeAtiva();
      sincronizarMapa();
      atualizarUrl(false);
    });
  });

  elMom.querySelectorAll<HTMLButtonElement>('[data-momento]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const val = btn.dataset.momento as MomentoTag;
      estado.momentoAtivo = estado.momentoAtivo === val ? 'todos' : val;
      estado.roteiroAtivoId = null;
      atualizarChipsExplorar();
      atualizarListaExplorarSeAtiva();
      sincronizarMapa();
      atualizarUrl(false);
    });
  });

  elMom.querySelector('[data-ordenar-dist]')?.addEventListener('click', () => {
    if (!estado.coordsUsuario) {
      void solicitarLocalizacaoUsuario();
      return;
    }
    estado.ordenarPorDistancia = !estado.ordenarPorDistancia;
    atualizarChipsExplorar();
    atualizarListaExplorarSeAtiva();
  });

  elReg.querySelector('[data-limpar-regiao]')?.addEventListener('click', () => {
    estado.regiaoAtiva = 'todas';
    renderizarBarraRegioes();
    atualizarChipsExplorar();
    atualizarListaExplorarSeAtiva();
    sincronizarMapa();
    mapa.resetarVisao(ficha.estaAberta());
  });
}

function atualizarListaExplorarSeAtiva(): void {
  if (estado.abaPainel !== 'explorar') return;
  const elMeta = elPainelConteudo.querySelector<HTMLElement>('#lista-meta');
  const elLista = elPainelConteudo.querySelector<HTMLElement>('#atrativos-lista');
  if (!elMeta || !elLista) return;

  const filtrados = filtrarAtrativos();
  elMobileSheetLabel.textContent = `Explorar ${filtrados.length} de ${ATRATIVOS.length} lugares`;

  const temFiltro =
    estado.ordenarPorDistancia || Boolean(estado.busca.trim()) ||
    estado.categoriaAtiva !== 'todas' ||
    estado.regiaoAtiva !== 'todas' ||
    estado.momentoAtivo !== 'todos';

  elMeta.innerHTML = `
    <span><strong>${filtrados.length}</strong> ${filtrados.length === 1 ? 'lugar' : 'lugares'}${estado.ordenarPorDistancia ? ' · por proximidade' : ''}</span>
    ${
      temFiltro
        ? '<button type="button" class="link-limpar" id="btn-limpar-filtros">Limpar filtros</button>'
        : '<button type="button" class="link-limpar" id="btn-sugerir-lugar">+ Sugerir lugar</button>'
    }
  `;

  elLista.innerHTML =
    filtrados.length > 0
      ? filtrados
          .map((a) => {
            const cat = CATEGORIAS_POR_ID.get(a.categoria);
            const reg = REGIOES_POR_ID.get(a.regiao);
            const foto = fotoDoAtrativo(a);
            const carimbado = Boolean(estado.passaporte.visitados[a.id]);
            const cor = cat?.cor || '#983622';
            const corClara = cat?.corClara || '#F8EAE5';
            const dist = estado.coordsUsuario && !a.modoLeitura
              ? formatarDistancia(distanciaKm(estado.coordsUsuario, a.coords))
              : null;

            return `
              <button type="button" class="atrativo-card ${estado.atrativoSelecionadoId === a.id ? 'is-selected' : ''}" data-card-id="${escapeHtml(a.id)}">
                <div class="atrativo-thumb ${foto ? '' : 'is-monograma'}" data-thumb-cat="${a.categoria}" style="--cat-cor: ${cor}; --cat-clara: ${corClara}">
                  ${
                    foto
                      ? `<img src="./${escapeHtml(foto.arquivoThumb || foto.arquivo)}" alt="" width="${foto.largura}" height="${foto.altura}" loading="lazy" decoding="async" style="object-position: ${escapeHtml(foto.objectPosition || 'center center')}" />`
                      : `<span class="atrativo-thumb-icone">${iconeCategoriaSvg(a.categoria, 24)}</span>`
                  }
                  ${carimbado ? `<span class="thumb-carimbo" title="Carimbado no Passaporte">${uiIconSvg('check', 12)}</span>` : ''}
                </div>
                <div class="atrativo-card-body">
                  <div class="atrativo-card-top">
                    <span class="card-cat-dot" style="background: ${cor}" aria-hidden="true"></span>
                    <span class="card-regiao">${escapeHtml(reg?.nomeCurto || a.regiao)}</span>
                    ${dist ? `<span class="card-dist mono-inline">· ${escapeHtml(dist)}</span>` : ''}
                  </div>
                  <h3>${escapeHtml(a.nomeCurto)}</h3>
                  <p>${escapeHtml(a.resumo)}</p>
                  <div class="atrativo-card-foot">
                    <span>${a.modoLeitura ? 'Somente leitura' : escapeHtml(a.subtipo || a.acesso)}</span>
                    ${a.faixaPreco ? `<span class="card-preco-badge mono-inline">· ${escapeHtml(a.faixaPreco)}</span>` : `<span>· ${a.modoLeitura ? 'Acervo' : escapeHtml(a.tempoVisita)}</span>`}
                  </div>
                </div>
              </button>
            `;
          })
          .join('')
      : `<div class="lista-vazia">
          <p>Tente um nome mais curto ou retire um dos filtros.</p>
          <button type="button" class="btn-secundario" id="btn-reset-vazio">Mostrar todos os ${ATRATIVOS.length} lugares</button>
        </div>`;

  const limparTodosFiltros = () => {
    estado.ordenarPorDistancia = false;
    estado.busca = '';
    estado.categoriaAtiva = 'todas';
    estado.regiaoAtiva = 'todas';
    estado.momentoAtivo = 'todos';
    estado.roteiroAtivoId = null;
    renderizarBarraRegioes();
    montarAbaExplorar();
    sincronizarMapa();
    mapa.resetarVisao(ficha.estaAberta());
    atualizarUrl(false);
  };

  elMeta.querySelector('#btn-limpar-filtros')?.addEventListener('click', limparTodosFiltros);
  elLista.querySelector('#btn-reset-vazio')?.addEventListener('click', limparTodosFiltros);
  elMeta.querySelector('#btn-sugerir-lugar')?.addEventListener('click', () => {
    void abrirSobre('colaborar', 'Sugestão de novo lugar em Londrina');
  });
}

function renderizarAbaRoteiros(): void {
  elMobileSheetLabel.textContent = `${ROTEIROS.length} roteiros prontos em Londrina`;

  elPainelConteudo.innerHTML = `
    <div class="roteiros-intro">
      <a href="/passeios/" class="roteiro-bilhetes">Escolher pelo tempo disponível</a>
      <p>Quanto tempo você tem hoje? Escolha um passeio e siga as paradas no mapa.</p>
    </div>
    <div class="roteiros-lista">
      ${ROTEIROS.map((r) => {
        const ativo = estado.roteiroAtivoId === r.id;
        const capa = r.paradas.map(id => ATRATIVOS_POR_ID.get(id)).map(a => a && fotoDoAtrativo(a)).find(Boolean);
        const concluidas = r.paradas.filter((id) => Boolean(dataRegistro(estado.passaporte, id))).length;

        return `
          <article class="roteiro-card ${ativo ? 'is-active' : ''}" style="--rot-cor: ${r.cor}">
            ${capa ? `<button class="rota-capa" type="button" data-capa="${escapeHtml(capa.id)}" aria-label="Ver foto e créditos. ${escapeHtml(capa.legenda)}">
              <img loading="lazy" src="./${escapeHtml(capa.arquivo)}" alt="${escapeHtml(capa.legenda)}" />
              <span>${escapeHtml(capa.autor)} · ${escapeHtml(capa.licenca)} · adaptada</span>
            </button>` : ''}
            <div class="roteiro-meta-linha mono-inline">
              <span>${escapeHtml(r.modo)}</span>
              <span>· ${escapeHtml(r.duracao)}</span>
              <span>· ${escapeHtml(r.distanciaAprox)}</span>
            </div>
            <h3>${escapeHtml(r.nome)}</h3>
            <a class="roteiro-folha" href="/passeios/${escapeHtml(r.id)}/">Ver paradas e imprimir</a>
            <p class="roteiro-sub">${escapeHtml(r.subtitulo)}</p>
            <p class="roteiro-desc">${escapeHtml(r.descricao)}</p>
            <div class="roteiro-foot">
              <span class="roteiro-prog mono-inline">${concluidas}/${r.paradas.length} carimbadas</span>
              <div class="roteiro-btns">
                <button
                  type="button"
                  class="btn-icone-discreto"
                  data-share-roteiro="${escapeHtml(r.id)}"
                  title="Compartilhar roteiro (WhatsApp ou menu do dispositivo)"
                  aria-label="Compartilhar roteiro ${escapeHtml(r.nome)}"
                >
                  ${uiIconSvg('share', 15)}
                </button>
                <a
                  class="btn-icone-discreto"
                  href="${escapeHtml(urlRoteiroGoogleMaps(r))}"
                  target="_blank"
                  rel="noopener noreferrer"
                  title="Abrir sequência no Google Maps"
                  aria-label="Abrir rota de ${escapeHtml(r.nome)} no Google Maps"
                >
                  ${uiIconSvg('route', 15)}
                </a>
                <button type="button" class="${ativo ? 'btn-secundario' : 'btn-primario'} btn-sm" data-roteiro-btn="${escapeHtml(r.id)}">
                  ${ativo ? 'Ocultar' : 'Traçar no mapa'}
                </button>
              </div>
            </div>
            ${
              ativo
                ? `<ol class="roteiro-paradas">
                    ${r.paradas
                      .map((id, idx) => {
                        const p = ATRATIVOS_POR_ID.get(id);
                        if (!p) return '';
                        const ok = Boolean(dataRegistro(estado.passaporte, id));
                        return `
                          <li>
                            <button type="button" data-ir-parada="${escapeHtml(p.id)}">
                              <span class="parada-num mono-inline">${idx + 1}</span>
                              <span class="parada-nome">${escapeHtml(p.nomeCurto)}</span>
                              ${ok ? `<span class="parada-ok" aria-label="Carimbado">${uiIconSvg('check', 14)}</span>` : ''}
                            </button>
                          </li>`;
                      })
                      .join('')}
                  </ol>`
                : ''
            }
          </article>
        `;
      }).join('')}
    </div>
  `;

  elPainelConteudo.querySelectorAll<HTMLButtonElement>('[data-share-roteiro]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const r = ROTEIROS.find((x) => x.id === btn.dataset.shareRoteiro);
      if (!r) return;
      const urlRoteiro = `${window.location.origin}/roteiro/${encodeURIComponent(r.id)}/`;
      const textoShare = `Roteiro em Londrina: ${r.nome} (${r.duracao}, ${r.distanciaAprox}) — ${r.subtitulo} ${urlRoteiro}`;
      if (typeof navigator.share === 'function') {
        try {
          await navigator.share({
            title: `${r.nome} — Te Amo Londrina`,
            text: `${r.nome} (${r.duracao}, ${r.distanciaAprox}) — ${r.subtitulo}`,
            url: urlRoteiro,
          });
          return;
        } catch (err) {
          if (err instanceof DOMException && err.name === 'AbortError') return;
        }
      }
      window.open(urlWhatsAppTexto(textoShare), '_blank', 'noopener,noreferrer');
    });
  });

  elPainelConteudo.querySelectorAll<HTMLButtonElement>('[data-roteiro-btn]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.roteiroBtn || '';
      ativarRoteiro(estado.roteiroAtivoId === id ? null : id);
    });
  });

  elPainelConteudo.querySelectorAll<HTMLButtonElement>('[data-ir-parada]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const a = ATRATIVOS_POR_ID.get(btn.dataset.irParada || '');
      if (a) selecionarAtrativo(a, true);
    });
  });
}

function atualizarUrl(empurrarHistorico: boolean): void {
  const url = lerEndereco();
  if (url.searchParams.get('lugar') !== estado.atrativoSelecionadoId) {
    url.searchParams.delete('dePasseio');
    url.searchParams.delete('deMapa');
    url.searchParams.delete('retomarMapa');
    url.searchParams.delete('daHistoria');
  }
  if (estado.atrativoSelecionadoId) url.searchParams.set('mapa','1');
  if (estado.atrativoSelecionadoId) url.searchParams.set('lugar', estado.atrativoSelecionadoId);
  else url.searchParams.delete('lugar');

  if (estado.roteiroAtivoId) url.searchParams.set('roteiro', estado.roteiroAtivoId);
  else url.searchParams.delete('roteiro');

  if (estado.modoSatelite) url.searchParams.set('satelite', '1');
  else url.searchParams.delete('satelite');

  if (estado.regiaoAtiva !== 'todas') url.searchParams.set('regiao', estado.regiaoAtiva);
  else url.searchParams.delete('regiao');
  const destino = linkDoGuia(url).href;
  if (destino === window.location.href) return;
  const payload = { lugar: estado.atrativoSelecionadoId, roteiro: estado.roteiroAtivoId };
  const dados = { ...payload, painel: painelAnterior || painelAtual() };
  if (empurrarHistorico) window.history.pushState(dados, '', destino);
  else window.history.replaceState(dados, '', destino);
}

function inicializarEventosGlobais(): void {
  // Abas do painel com WAI-ARIA Tabs completo (ArrowLeft/Right/Home/End)
  const tabsPainel = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-painel-tab]'));
  const ativarAbaPainel = (aba: AbaPainel, focar = false) => {
    estado.abaPainel = aba;
    atualizarAbasPainelUI();
    if (aba === 'explorar') montarAbaExplorar();
    else renderizarAbaRoteiros();
    if (focar) {
      document.getElementById(`tab-${aba}`)?.focus();
    }
    if (window.innerWidth < 960 && !estado.sheetExpandidoMobile) {
      definirSheetMobile(true);
    }
  };

  tabsPainel.forEach((btn, idx) => {
    btn.addEventListener('click', () => ativarAbaPainel(btn.dataset.painelTab as AbaPainel));
    btn.addEventListener('keydown', (ev) => {
      if (ev.key === 'ArrowRight') {
        ev.preventDefault();
        ativarAbaPainel(tabsPainel[(idx + 1) % tabsPainel.length].dataset.painelTab as AbaPainel, true);
      } else if (ev.key === 'ArrowLeft') {
        ev.preventDefault();
        ativarAbaPainel(
          tabsPainel[(idx - 1 + tabsPainel.length) % tabsPainel.length].dataset.painelTab as AbaPainel,
          true,
        );
      } else if (ev.key === 'Home') {
        ev.preventDefault();
        ativarAbaPainel(tabsPainel[0].dataset.painelTab as AbaPainel, true);
      } else if (ev.key === 'End') {
        ev.preventDefault();
        ativarAbaPainel(tabsPainel[tabsPainel.length - 1].dataset.painelTab as AbaPainel, true);
      }
    });
  });

  // Recolher / reabrir painel flutuante no desktop
  document.getElementById('btn-recolher-painel')?.addEventListener('click', () => {
    estado.painelRecolhidoDesktop = true;
    sincronizarEstadoSidebar();
  });

  elBtnReabrirPainel.addEventListener('click', () => {
    estado.painelRecolhidoDesktop = false;
    elPainelLateral.classList.remove('is-collapsed-desktop', 'is-auto-hidden');
    elWorkspace.classList.add('is-sidebar-visivel');
    elBtnReabrirPainel.hidden = true;
  });

  // Sincronização limpa no resize da janela throttled via requestAnimationFrame
  let resizeRaf: number | null = null;
  window.addEventListener('resize', () => {
    if (resizeRaf !== null) return;
    resizeRaf = window.requestAnimationFrame(() => {
      resizeRaf = null;
      sincronizarEstadoSidebar();
      ficha.sincronizarViewport();
    });
  });

  // Mobile sheet toggle (clique + swipe vertical sem duplo-toggle!)
  const procurar = document.getElementById('btn-buscar')!;
  procurar.addEventListener('click', () => {
    if (ficha.estaAberta()) fecharFichaLimpa(false);
    estado.painelRecolhidoDesktop = false;
    sincronizarEstadoSidebar();
    ativarAbaPainel('explorar');
    definirSheetMobile(true);
    elPainelConteudo.scrollTop = 0;
    document.getElementById('input-busca')?.focus({preventScroll:true});
  });
  let touchStartY = 0;
  let ignorarProximoClick = false;

  elBtnToggleSheet.addEventListener('click', () => {
    if (ignorarProximoClick) {
      ignorarProximoClick = false;
      return;
    }
    const meio = elPainelLateral.classList.contains('is-meio');
    definirSheetMobile(!estado.sheetExpandidoMobile || meio, !estado.sheetExpandidoMobile);
  });

  elBtnToggleSheet.addEventListener(
    'touchstart',
    (ev) => {
      touchStartY = ev.touches[0]?.clientY || 0;
    },
    { passive: true },
  );

  elBtnToggleSheet.addEventListener(
    'touchend',
    (ev) => {
      const dy = (ev.changedTouches[0]?.clientY || 0) - touchStartY;
      if (Math.abs(dy) > 30) {
        ignorarProximoClick = true;
        const meio = elPainelLateral.classList.contains('is-meio');
        if (dy < 0) definirSheetMobile(true, !estado.sheetExpandidoMobile);
        else definirSheetMobile(estado.sheetExpandidoMobile && !meio, true);
        window.setTimeout(() => {
          ignorarProximoClick = false;
        }, 320);
      }
    },
    { passive: true },
  );

  // Topbar
  document.getElementById('btn-reset-home')?.addEventListener('click', () => {
    estado.regiaoAtiva = 'todas';
    estado.categoriaAtiva = 'todas';
    estado.momentoAtivo = 'todos';
    estado.busca = '';
    estado.roteiroAtivoId = null;
    fecharFichaLimpa(false);
    renderizarBarraRegioes();
    estado.abaPainel = 'explorar';
    atualizarAbasPainelUI();
    montarAbaExplorar();
    sincronizarMapa();
    mapa.resetarVisao(false);
    atualizarUrl(false);
  });

  document.getElementById('btn-abrir-galeria')?.addEventListener('click', () => void abrirGaleria(null));
  document.getElementById('btn-abrir-passaporte')?.addEventListener('click', () => void abrirPassaporte());
  document.getElementById('btn-abrir-sobre')?.addEventListener('click', () => void abrirSobre('projeto'));

  // Controles do mapa
  document.getElementById('btn-onde-estou')?.addEventListener('click', () => {
    void solicitarLocalizacaoUsuario();
  });

  document.getElementById('btn-ver-tudo')?.addEventListener('click', () => {
    mapa.resetarVisao(ficha.estaAberta());
  });

  // Alternador responsável Atlas Terra Roxa <-> Satélite Híbrido (ruas + nomes visíveis por cima!)
  const btnSatelite = document.getElementById('btn-satelite') as HTMLButtonElement | null;
  const aplicarEstadoSateliteUI = (ativo: boolean, notificar = false) => {
    const aplicou = mapa.alternarSatelite(ativo);
    if (!aplicou) return;
    sincronizarControlesSatelite(ativo);
    if (notificar) {
      mostrarToast(
        ativo
          ? 'Satélite Híbrido ativado — ruas e nomes sobre imagens Esri.'
          : 'Mapa Atlas Terra Roxa ativado.',
      );
    }
  };
  btnSatelite?.addEventListener('click', () => {
    aplicarEstadoSateliteUI(!estado.modoSatelite, true);
    atualizarUrl(false);
  });

  if (lerEndereco().searchParams.get('satelite') === '1') {
    aplicarEstadoSateliteUI(true, false);
  }

  // Popover de Camadas (Distritos + Ferrovia 1935)
  const btnCamadas = document.getElementById('btn-camadas') as HTMLButtonElement;
  const popoverCamadas = document.getElementById('popover-camadas') as HTMLElement;
  btnCamadas.addEventListener('click', (ev) => {
    ev.stopPropagation();
    const abrir = popoverCamadas.hidden;
    popoverCamadas.hidden = !abrir;
    btnCamadas.setAttribute('aria-expanded', String(abrir));
  });
  popoverCamadas.addEventListener('click', e => {
    if ((e.target as Element).closest('a,button')) {
      popoverCamadas.hidden = true;
      btnCamadas.setAttribute('aria-expanded', 'false');
    }
  });
  document.addEventListener('click', (ev) => {
    if (!popoverCamadas.hidden && !popoverCamadas.contains(ev.target as Node) && ev.target !== btnCamadas) {
      popoverCamadas.hidden = true;
      btnCamadas.setAttribute('aria-expanded', 'false');
    }
  });

  const chkDistritos = document.getElementById('chk-distritos') as HTMLInputElement;
  const chkFerrovia = document.getElementById('chk-ferrovia') as HTMLInputElement;
  chkDistritos.addEventListener('change', () => mapa.alternarDistritos(chkDistritos.checked));
  chkFerrovia.addEventListener('change', () => mapa.alternarFerrovia(chkFerrovia.checked));

  // Boas-vindas opcionais na 1ª visita
  const params = lerEndereco().searchParams;
  elPainelConteudo.addEventListener('click', ev => {
    const capa = (ev.target as HTMLElement).closest<HTMLButtonElement>('[data-capa]');
    if (capa) void abrirGaleria(FOTOS_POR_ID.get(capa.dataset.capa || '') || null);
  });
  const abreAlbum = params.has('foto') || params.has('olhares') || params.has('galeria');
  if (abreAlbum && !params.has('lugar') && !params.has('aula') && !params.has('roteiro')) {
    void abrirGaleria(FOTOS_POR_ID.get(params.get('foto') || '') || null, params.get('olhares') || undefined);
  }
  const temDeepLink = abreAlbum || params.has('lugar') || params.has('roteiro');
  let abrirViagem: ((slug?: string, verso?: boolean) => void) | undefined;
  async function viajar(slug?: string) {
    try {
      const { montarTravessia } = await import('./components/Travessia');
      abrirViagem ??= montarTravessia(travessia, {
        lugar: (a) => selecionarAtrativo(a, true),
        galeria: (f, ensaio) => void abrirGaleria(f, ensaio),
        percurso: () => {
          estado.abaPainel = 'roteiros';
          atualizarAbasPainelUI();
          ativarRoteiro('um-dia-em-londrina');
          if (window.innerWidth < 960) definirSheetMobile(true);
        },
      });
      if (!document.querySelector('dialog[open]')) abrirViagem(slug, params.get('verso') === '1' && !!slug);
    } catch {
      mostrarToast('A viagem fotográfica precisa de conexão. O mapa continua disponível.');
    }
  }
  document.getElementById('btn-viagem')?.addEventListener('click', () => void viajar());
  if (!temDeepLink && !params.has('cidade') && !params.has('mapa') && !params.has('origem') && !params.has('satelite') &&
      params.has('viagem')) {
    void viajar(params.get('viagem') || undefined);
  }

  // Botão Voltar do navegador sincroniza TANTO ?lugar= QUANTO ?roteiro=
  window.addEventListener('popstate', evento => {
    const p = lerEndereco().searchParams;
    const lugarId = p.get('lugar');
    const roteiroId = p.get('roteiro');
    const sateliteParam = p.get('satelite') === '1';

    if (sateliteParam !== estado.modoSatelite) {
      aplicarEstadoSateliteUI(sateliteParam, false);
    }

    if (roteiroId !== estado.roteiroAtivoId) {
      if (roteiroId && ROTEIROS.some((r) => r.id === roteiroId)) {
        estado.abaPainel = 'roteiros';
        atualizarAbasPainelUI();
        ativarRoteiro(roteiroId, false);
      } else if (!roteiroId && estado.roteiroAtivoId) {
        ativarRoteiro(null, false);
      }
    }

    if (!lugarId && ficha.estaAberta()) {
      fecharFichaLimpa(false);
    } else if (lugarId && lugarId !== estado.atrativoSelecionadoId) {
      painelAnterior = evento.state?.painel;
      const a = ATRATIVOS_POR_ID.get(lugarId);
      if (a) selecionarAtrativo(a, true, false);
    }
    if (evento.state?.painel) {
      if (!ficha.estaAberta()) restaurarPainel(evento.state.painel);
      else painelAnterior = evento.state.painel;
    }
  });

  // Escape em pilha
  window.addEventListener('keydown', (ev) => {
    if (ev.key !== 'Escape' || travessia.open || document.querySelector('#minha-cidade[open]')) return;
    if (elDialogPassaporte.open || elDialogComtur.open || elDialogGaleria.open) return;
    if (!popoverCamadas.hidden) {
      popoverCamadas.hidden = true;
      btnCamadas.setAttribute('aria-expanded', 'false');
      return;
    }
    if (ficha.estaAberta()) {
      fecharFichaLimpa(true);
      return;
    }

  });
}

function aplicarDeepLinksIniciais(): void {
  const params = lerEndereco().searchParams;
  const roteiroParam = params.get('roteiro');
  const lugarParam = params.get('lugar');
  const regiao = params.get('regiao') as RegiaoId;
  if (!roteiroParam && REGIOES_POR_ID.has(regiao)) {
    estado.regiaoAtiva = regiao;
    renderizarBarraRegioes();
    montarAbaExplorar();
    sincronizarMapa();
    mapa.voarParaRegiao(REGIOES_POR_ID.get(regiao)!, false);
  }

  if (roteiroParam && ROTEIROS.some((r) => r.id === roteiroParam)) {
    estado.abaPainel = 'roteiros';
    atualizarAbasPainelUI();
    ativarRoteiro(roteiroParam, false);
  }
  if (lugarParam) {
    painelAnterior = history.state?.painel;
    if (params.get('retomarMapa') === '1' || params.get('daHistoria') === '1') {
      try {
        const k = 'te-amo:painel:' + lugarParam;
        const painel = JSON.parse(sessionStorage.getItem(k) || 'null');
        if (painel && typeof painel.busca === 'string' && ['explorar', 'roteiros'].includes(painel.aba)) {
          painelAnterior = painel;
          estado.abaPainel = painel.aba;
          estado.regiaoAtiva = painel.regiao;
        }
        sessionStorage.removeItem(k);
      } catch { /* o passeio continua na URL */ }
    }
    const a = ATRATIVOS_POR_ID.get(lugarParam);
    if (a) selecionarAtrativo(a, true, false);
  }
}

// Boot
atualizarContadorPassaporte();
renderizarBarraRegioes();
montarAbaExplorar();
sincronizarMapa();
inicializarEventosGlobais();
sincronizarEstadoSidebar();
aplicarDeepLinksIniciais();

function atualizarRegistros() {
  estado.passaporte = carregarPassaporte(ATRATIVOS_IDS);
  atualizarContadorPassaporte();
  const id = estado.atrativoSelecionadoId;
  if (id) {
    const data = dataRegistro(estado.passaporte, id);
    ficha.atualizarEstadoCarimbo(!!data, data);
  }
  if (estado.abaPainel === 'explorar') atualizarListaExplorarSeAtiva();
  else renderizarAbaRoteiros();
  sincronizarMapa();
}
window.addEventListener('pageshow', e => { if (e.persisted) atualizarRegistros(); });
window.addEventListener('storage', atualizarRegistros);
