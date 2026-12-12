import type maplibregl from 'maplibre-gl';
import type { Map as MapLibreMap, Marker } from 'maplibre-gl';
import { ATRATIVOS_POR_ID, CATEGORIAS_POR_ID } from '../data/catalogo';
import {
  LIMITES_LONDRINA,
  centroidesDistritos,
  criarMascaraMunicipal,
  estaEmLondrina,
  suavizarRota,
} from '../lib/geo';
import { escapeHtml } from '../lib/html';
import { criarSpriteCluster, criarSpriteMedalhao, criarSpritePontoCompacto } from '../lib/mapaSprites';
import type { Atrativo, CategoriaId, Regiao, Roteiro } from '../types';
import type { Mapa2DFallback } from './Mapa2DFallback';

const CENTRO_PADRAO: [number, number] = [-51.1615, -23.3185];
const ZOOM_PADRAO = 12.7;
const ZOOM_CLUSTER_LIMITE = 14.0;
const ZOOM_COMPACTO_LIMITE = 15.4;

const ESTILO_OPENFREEMAP = 'https://tiles.openfreemap.org/styles/positron';
const TILES_SATELITE_ESRI =
  'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
const ATRIBUICAO_SATELITE_ESRI = 'Tiles © Esri — Maxar, Earthstar Geographics, GIS User Community';

const CAMADAS_PROPRIAS = new Set([
  'mascara-municipal',
  'distritos-fill',
  'distritos-line',
  'distritos-labels',
  'ferrovia-carga-suave',
  'ferrovia-trilho',
  'ferrovia-dormentes',
  'ferrovia-rotulo',
  'roteiro-halo',
  'roteiro-linha',
  'roteiro-setas',
  'satelite-esri-layer',
  'verdes-fill',
  'aguas-fill',
  'atrativos-clusters',
  'atrativos-unclustered',
  'atrativos-flat-dots',
  'atrativos-flat-pins',
  'atrativos-flat-pins-zoom',
  'atrativos-selected-pin',
]);

const ESTILO_FALLBACK_LOCAL: maplibregl.StyleSpecification = {
  version: 8,
  name: 'Atlas Terra Roxa (Offline)',
  sources: {},
  layers: [
    {
      id: 'fundo-papel',
      type: 'background',
      paint: { 'background-color': '#EFE8DA' },
    },
  ],
};

function prefereMovimentoReduzido(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Aplica a paleta "Atlas Terra Roxa" diretamente no JSON do estilo OpenFreeMap ANTES de entregá-lo
 * ao MapLibre — remove camadas `poi` e `building-3d` para que os Web Workers nem processem esses dados
 * e evita ~100 chamadas síncronas de setPaintProperty no boot.
 */
function patchearEstiloAtlasEmMemoria(estilo: maplibregl.StyleSpecification): maplibregl.StyleSpecification {
  if (!Array.isArray(estilo.layers)) return estilo;
  const camadasFiltradas: maplibregl.LayerSpecification[] = [];

  for (const raw of estilo.layers) {
    const id = raw.id.toLowerCase();
    // Remove POIs comerciais e extrusões 3D já na entrada do estilo (zero processamento nos workers)
    if (raw.type === 'symbol' && id.includes('poi')) continue;
    if (raw.type === 'fill-extrusion' || id.includes('building-3d')) continue;

    const layer = { ...raw, paint: { ...(raw.paint as Record<string, unknown> | undefined) } } as maplibregl.LayerSpecification;
    const paint = (layer.paint || {}) as Record<string, unknown>;

    if (layer.type === 'background') {
      paint['background-color'] = '#EFE8DA';
    } else if (layer.type === 'fill') {
      if (id.includes('water')) {
        paint['fill-color'] = '#84B4CA';
      } else if (id.includes('park') || id.includes('wood') || id.includes('forest') || id.includes('grass') || id.includes('green')) {
        paint['fill-color'] = '#BFD7AF';
      } else if (id.includes('building')) {
        paint['fill-color'] = '#DFD2BC';
        paint['fill-outline-color'] = '#CFC0A7';
      } else if (id.includes('landuse') || id.includes('residential') || id.includes('landcover')) {
        paint['fill-color'] = '#EAE1D2';
      }
    } else if (layer.type === 'line') {
      if (id.includes('water')) {
        paint['line-color'] = '#6699B2';
      } else if (id.includes('motorway') || id.includes('trunk')) {
        paint['line-color'] = id.includes('casing') ? '#B07449' : '#E8C5A2';
      } else if (id.includes('primary') || id.includes('secondary')) {
        paint['line-color'] = id.includes('casing') ? '#CBBAA2' : '#FFFFFF';
      } else if (id.includes('road') || id.includes('street') || id.includes('minor') || id.includes('tertiary') || id.includes('highway')) {
        paint['line-color'] = id.includes('casing') ? '#D7C9B4' : '#FAF5EB';
      }
    } else if (layer.type === 'symbol') {
      paint['text-color'] = id.includes('water') ? '#2D5C70' : '#4A3B31';
      paint['text-halo-color'] = '#F5EFE3';
      paint['text-halo-width'] = 1.45;
      paint['text-halo-blur'] = 0;
    }

    (layer as { paint?: Record<string, unknown> }).paint = paint;
    camadasFiltradas.push(layer);
  }

  return { ...estilo, layers: camadasFiltradas };
}

/**
 * Micro-separação geográfica determinística O(N) aplicada UMA ÚNICA VEZ ao montar o GeoJSON
 * para pontos quase coincidentes (< 28 m, ex.: Praça 1º de Maio / Concha / Memorial),
 * substituindo o antigo declutter O(N²×72) a cada zoomend.
 */
function separarCoordenadasQuaseCoincidentes(lista: Atrativo[]): Map<string, [number, number]> {
  const resultado = new Map<string, [number, number]>();
  const celulas = new Map<string, number>();
  const passo = 0.00028; // ~28m em Londrina

  for (const a of lista) {
    const gx = Math.round(a.coords[0] / passo);
    const gy = Math.round(a.coords[1] / passo);
    const chave = `${gx}:${gy}`;
    const idx = celulas.get(chave) || 0;
    celulas.set(chave, idx + 1);

    if (idx === 0) {
      resultado.set(a.id, a.coords);
    } else {
      const ang = ((idx - 1) * 137.5 * Math.PI) / 180;
      const raio = 0.00018 * Math.sqrt(idx);
      resultado.set(a.id, [a.coords[0] + Math.cos(ang) * raio, a.coords[1] + Math.sin(ang) * raio]);
    }
  }
  return resultado;
}

export interface OpcoesMapa {
  container: HTMLElement;
  onSelecionarAtrativo: (atrativo: Atrativo) => void;
  isSidebarVisivelDesktop?: () => boolean;
  onAviso?: (mensagem: string) => void;
  onSateliteAlterado?: (ativo: boolean) => void;
}

export class MapaInterativo {
  private ml!: typeof maplibregl;
  private recuperar: number | undefined;
  private map: MapLibreMap | null = null;
  private fallback2d: Mapa2DFallback | null = null;
  private fallback2dPromise: Promise<Mapa2DFallback | null> | null = null;
  private usandoFallback2D = false;
  private destruido = false;
  private acaoPendenteFallback: (() => void) | null = null;
  private container: HTMLElement;

  // Apenas 0–2 elementos DOM ultraleves (label do item selecionado + ponto GPS do usuário) — ZERO DOM Markers para 121 pinos!
  private selectedLabelMarker: Marker | null = null;
  private hoverTooltipEl: HTMLDivElement | null = null;
  private userMarker: Marker | null = null;

  private onSelecionarAtrativo: (atrativo: Atrativo) => void;
  private isSidebarVisivelDesktop: () => boolean;
  private onAviso?: (mensagem: string) => void;
  private onSateliteAlterado?: (ativo: boolean) => void;

  private camadasProntas = false;
  private distritosCarregados = false;
  private distritosCarregando = false;
  private ferroviaCarregada = false;
  private ferroviaCarregando = false;
  private estiloVersao = 0;
  private modoOffline = false;
  private modoSatelite = false;
  private erroSateliteNotificado = false;
  private roteiroPendente: Roteiro | null = null;
  private mostrarDistritos = false;
  private mostrarFerrovia = false;
  private selecionadoId: string | null = null;
  private ultimosAtrativos: Atrativo[] = [];
  private ultimosVisitados: Record<string, string> = {};
  private beforeLabelsId: string | undefined;
  private acaoPendenteBootWebGL: (() => void) | null = null;
  private coordsAjustadas = new Map<string, [number, number]>();
  private eventosGpuVinculados = false;
  private hoverRafId: number | null = null;
  private hoverPontoPendente: { x: number; y: number } | null = null;
  private ultimoModoCamadasKey = '';
  private ultimoRoteiroLinhaId: string | null | undefined = undefined;
  private clusterTinhaDados = false;

  constructor(opcoes: OpcoesMapa) {
    this.container = opcoes.container;
    this.onSelecionarAtrativo = opcoes.onSelecionarAtrativo;
    this.isSidebarVisivelDesktop = opcoes.isSidebarVisivelDesktop || (() => window.innerWidth >= 960);
    this.onAviso = opcoes.onAviso;
    this.onSateliteAlterado = opcoes.onSateliteAlterado;

    const forcar2D =
      typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('modo') === '2d';

    if (forcar2D || !this.temSuporteWebGL()) {
      this.ativarFallback2D();
      return;
    }

    void this.inicializarMapaWebGL();
  }

  private temSuporteWebGL(): boolean {
    try {
      const c = document.createElement('canvas');
      const gl = c.getContext('webgl2') || c.getContext('webgl');
      if (!gl) return false;
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return true;
    } catch {
      return false;
    }
  }

  private async carregarEstiloBase(): Promise<maplibregl.StyleSpecification> {
    const ctrl = new AbortController();
    const timer = window.setTimeout(() => ctrl.abort(), 5500);
    try {
      const resp = await fetch(ESTILO_OPENFREEMAP, { signal: ctrl.signal });
      window.clearTimeout(timer);
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const json = (await resp.json()) as maplibregl.StyleSpecification;
      return patchearEstiloAtlasEmMemoria(json);
    } catch {
      window.clearTimeout(timer);
      this.modoOffline = true;
      return ESTILO_FALLBACK_LOCAL;
    }
  }

  private async inicializarMapaWebGL(): Promise<void> {
    const [motor, estiloInicial] = await Promise.all([
      import('maplibre-gl').catch(() => null), this.carregarEstiloBase(),
    ]);
    if (!motor) {
      if (!this.destruido) this.ativarFallback2D();
      return;
    }
    this.ml = motor.default || motor;
    if (this.destruido) return;

    const dprTeto = window.innerWidth < 960 ? 1.75 : 2;
    const pixelRatio = Math.min(window.devicePixelRatio || 1, dprTeto);

    try {
      this.map = new this.ml.Map({
        container: this.container,
        style: estiloInicial,
        center: CENTRO_PADRAO,
        zoom: ZOOM_PADRAO,
        minZoom: 9.2,
        maxZoom: 18,
        maxPitch: 0,
        pitchWithRotate: false,
        fadeDuration: 80,
        refreshExpiredTiles: false,
        pixelRatio,
        maxBounds: LIMITES_LONDRINA,
        attributionControl: false,
        locale: {
          'Map.Title': 'Mapa interativo',
          'NavigationControl.ZoomIn': 'Aproximar',
          'NavigationControl.ZoomOut': 'Afastar',
          'NavigationControl.ResetBearing': 'Orientar para o norte',
          'AttributionControl.ToggleAttribution': 'Mostrar créditos do mapa',
        },
      });
    } catch (erro) {
      console.warn('[Visite Londrina] WebGL indisponível; ativando motor cartográfico 2D:', erro);
      this.ativarFallback2D();
      return;
    }

    const map = this.map;
    map.addControl(
      new this.ml.AttributionControl({
        compact: true,
        customAttribution: 'Lei 13.718/IPPUL',
      }),
      'bottom-right',
    );
    map.addControl(new this.ml.NavigationControl({ showCompass: true }), 'bottom-right');
    map.addControl(new this.ml.ScaleControl({ maxWidth: 96, unit: 'metric' }), 'bottom-left');

    if (window.innerWidth < 960) {
      window.requestAnimationFrame(() => {
        const attrib = this.container.querySelector<HTMLElement>('.maplibregl-ctrl-attrib');
        if (attrib) {
          attrib.classList.remove('maplibregl-compact-show');
          attrib.removeAttribute('open');
        }
      });
    }

    // Tooltip único ultraleve reutilizável para hover em desktop (0 blur, 0 mutação durante pan)
    this.hoverTooltipEl = document.createElement('div');
    this.hoverTooltipEl.className = 'mapa-gpu-tooltip';
    this.hoverTooltipEl.hidden = true;
    this.container.appendChild(this.hoverTooltipEl);

    // Geração sob demanda de sprites HiDPI de cluster (`cluster-N`) na GPU (100% offline-ready)
    map.on('styleimagemissing', (ev) => {
      const id = ev.id;
      if (id.startsWith('cluster-')) {
        const n = Number(id.slice(8)) || 2;
        if (!map.hasImage(id)) {
          map.addImage(id, criarSpriteCluster(n), { pixelRatio: 2 });
        }
      }
    });

    map.on('webglcontextlost', () => {
      window.clearTimeout(this.recuperar);
      this.recuperar = window.setTimeout(() => {
        if (this.destruido || this.map !== map || this.usandoFallback2D) return;
        this.estiloVersao++;
        this.map = null;
        this.selectedLabelMarker?.remove();
        this.userMarker?.remove();
        map.remove();
        this.onAviso?.('O mapa passou para o modo 2D.');
        this.ativarFallback2D();
      }, 2500);
    });
    map.on('webglcontextrestored', () => window.clearTimeout(this.recuperar));
    map.on('error', (ev) => {
      const sourceId = (ev as { sourceId?: string })?.sourceId;
      if (sourceId === 'satelite-esri') {
        if (this.modoSatelite && !this.erroSateliteNotificado) {
          this.erroSateliteNotificado = true;
          this.restaurarPreenchimentosBaseSobErroSatelite(map);
          this.onAviso?.('Imagens de satélite indisponíveis no momento; mantendo ruas e base legíveis.');
        }
      }
    });

    map.on('style.load', () => {
      this.camadasProntas = false;
      this.distritosCarregados = false;
      this.distritosCarregando = false;
      this.ferroviaCarregada = false;
      this.ferroviaCarregando = false;
      this.ultimoModoCamadasKey = '';
      this.ultimoRoteiroLinhaId = undefined;
      this.clusterTinhaDados = false;
      const versao = ++this.estiloVersao;
      void this.prepararEstiloECamadas(versao);
    });

    map.on('movestart', () => {
      this.ocultarHoverTooltip();
    });
  }

  public destroy(): void {
    this.destruido = true;
    window.clearTimeout(this.recuperar);
    this.acaoPendenteFallback = null;
    this.acaoPendenteBootWebGL = null;
    this.estiloVersao++;
    if (this.hoverRafId !== null) {
      window.cancelAnimationFrame(this.hoverRafId);
      this.hoverRafId = null;
    }
    if (this.fallback2d) {
      this.fallback2d.destroy();
      this.fallback2d = null;
    }
    if (this.selectedLabelMarker) {
      this.selectedLabelMarker.remove();
      this.selectedLabelMarker = null;
    }
    if (this.hoverTooltipEl) {
      this.hoverTooltipEl.remove();
      this.hoverTooltipEl = null;
    }
    if (this.userMarker) {
      this.userMarker.remove();
      this.userMarker = null;
    }
    if (this.map) {
      this.map.remove();
      this.map = null;
    }
  }

  private ativarFallback2D(): void {
    this.usandoFallback2D = true;
    this.acaoPendenteFallback ??= this.acaoPendenteBootWebGL;
    this.acaoPendenteBootWebGL = null;
    this.fallback2dPromise = import('./Mapa2DFallback')
      .then(({ Mapa2DFallback }) => {
        if (this.destruido) return null;
        const mapa2d = new Mapa2DFallback({
          container: this.container,
          onSelecionarAtrativo: this.onSelecionarAtrativo,
          obterPaddingCamera: (fichaAberta) => this.obterPaddingCamera(fichaAberta),
          onAviso: this.onAviso,
        });
        this.fallback2d = mapa2d;
        mapa2d.alternarDistritos(this.mostrarDistritos);
        mapa2d.alternarFerrovia(this.mostrarFerrovia);
        mapa2d.alternarSatelite(this.modoSatelite);
        if (this.ultimosAtrativos.length > 0) {
          mapa2d.atualizarMarcadores(
            this.ultimosAtrativos,
            this.ultimosVisitados,
            this.roteiroPendente,
            this.selecionadoId,
          );
        }
        if (this.acaoPendenteFallback) {
          const acao = this.acaoPendenteFallback;
          this.acaoPendenteFallback = null;
          acao();
        }
        return mapa2d;
      })
      .catch(() => {
        if (!this.destruido) this.renderizarFallbackSemWebGL();
        return null;
      });
  }

  private renderizarFallbackSemWebGL(): void {
    this.container.innerHTML = `
      <div class="mapa-sem-webgl">
        <h2>Mapa interativo indisponível neste navegador</h2>
        <p>Seu dispositivo está com WebGL desativado. Você ainda pode explorar todos os atrativos, roteiros, fotos e o botão "Como chegar" pelo painel ao lado.</p>
      </div>
    `;
  }

  private obterPaddingCamera(fichaAberta: boolean): { top: number; bottom: number; left: number; right: number } {
    if (window.innerWidth < 960) {
      return { top: 64, bottom: 132, left: 26, right: 26 };
    }
    const left = this.isSidebarVisivelDesktop() ? 396 : 48;
    const right = fichaAberta ? 464 : 48;
    return { top: 70, bottom: 56, left, right };
  }

  /**
   * Restaura as cores editoriais do Atlas Terra Roxa ao retornar do modo Satélite.
   */
  private recolorirBasemapEditorial(map: MapLibreMap): void {
    const estilo = map.getStyle();
    if (!estilo || !Array.isArray(estilo.layers)) return;

    for (const layer of estilo.layers) {
      if (CAMADAS_PROPRIAS.has(layer.id)) continue;
      const id = layer.id.toLowerCase();
      try {
        if (layer.type === 'background') {
          map.setPaintProperty(layer.id, 'background-color', '#EFE8DA');
        } else if (layer.type === 'fill') {
          map.setLayoutProperty(layer.id, 'visibility', 'visible');
          if (id.includes('water')) {
            map.setPaintProperty(layer.id, 'fill-color', '#84B4CA');
          } else if (id.includes('park') || id.includes('wood') || id.includes('forest') || id.includes('grass') || id.includes('green')) {
            map.setPaintProperty(layer.id, 'fill-color', '#BFD7AF');
          } else if (id.includes('building')) {
            map.setPaintProperty(layer.id, 'fill-color', '#DFD2BC');
          } else if (id.includes('landuse') || id.includes('residential') || id.includes('landcover')) {
            map.setPaintProperty(layer.id, 'fill-color', '#EAE1D2');
          }
        } else if (layer.type === 'line') {
          map.setLayoutProperty(layer.id, 'visibility', 'visible');
          if (id.includes('water')) {
            map.setPaintProperty(layer.id, 'line-color', '#6699B2');
          } else if (id.includes('motorway') || id.includes('trunk')) {
            map.setPaintProperty(layer.id, 'line-color', id.includes('casing') ? '#B07449' : '#E8C5A2');
          } else if (id.includes('primary') || id.includes('secondary')) {
            map.setPaintProperty(layer.id, 'line-color', id.includes('casing') ? '#CBBAA2' : '#FFFFFF');
          } else if (id.includes('road') || id.includes('street') || id.includes('minor') || id.includes('tertiary') || id.includes('highway')) {
            map.setPaintProperty(layer.id, 'line-color', id.includes('casing') ? '#D7C9B4' : '#FAF5EB');
          }
        } else if (layer.type === 'symbol') {
          map.setPaintProperty(layer.id, 'text-color', id.includes('water') ? '#2D5C70' : '#4A3B31');
          map.setPaintProperty(layer.id, 'text-halo-color', '#F5EFE3');
          map.setPaintProperty(layer.id, 'text-halo-width', 1.45);
          map.setPaintProperty(layer.id, 'text-halo-blur', 0);
        }
      } catch {
        // Ignora propriedades inexistentes na camada específica
      }
    }
  }

  private encontrarPrimeiraCamadaRotulo(map: MapLibreMap): string | undefined {
    const layers = map.getStyle()?.layers || [];
    const rotulo = layers.find((l) => l.type === 'symbol' && !CAMADAS_PROPRIAS.has(l.id));
    return rotulo?.id;
  }

  private registrarSetaRoteiroSdf(map: MapLibreMap): void {
    if (map.hasImage('roteiro-seta')) return;
    const size = 24;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, size, size);
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 3.6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(8, 5.5);
    ctx.lineTo(16.5, 12);
    ctx.lineTo(8, 18.5);
    ctx.stroke();

    const imgData = ctx.getImageData(0, 0, size, size);
    map.addImage('roteiro-seta', imgData, { pixelRatio: 2, sdf: true });
  }

  private temSuporteGlyphs(map: MapLibreMap): boolean {
    return !this.modoOffline && Boolean(map.getStyle()?.glyphs);
  }

  private obterFonteEstilo(map: MapLibreMap): string[] {
    const layers = map.getStyle()?.layers || [];
    for (const l of layers) {
      if (l.type === 'symbol' && !CAMADAS_PROPRIAS.has(l.id)) {
        const font = (l.layout as Record<string, unknown> | undefined)?.['text-font'];
        if (Array.isArray(font) && font.length > 0 && typeof font[0] === 'string') {
          return font as string[];
        }
      }
    }
    return ['Noto Sans Regular'];
  }

  private garantirSpritePin(
    map: MapLibreMap,
    opts: {
      categoria: CategoriaId;
      cor: string;
      visitado: boolean;
      destaque: boolean;
      compacto: boolean;
      numeroRoteiro?: number;
      selecionado: boolean;
    },
  ): string {
    if (opts.compacto && typeof opts.numeroRoteiro !== 'number' && !opts.selecionado) {
      const id = `dot|${opts.cor}|${opts.visitado ? 1 : 0}`;
      if (!map.hasImage(id)) {
        map.addImage(id, criarSpritePontoCompacto(opts.cor, opts.visitado), { pixelRatio: 2 });
      }
      return id;
    }
    const id = `med|${opts.categoria}|${opts.cor}|${opts.visitado ? 1 : 0}|${opts.destaque ? 1 : 0}|${opts.numeroRoteiro ?? ''}|${opts.selecionado ? 1 : 0}`;
    if (!map.hasImage(id)) {
      map.addImage(
        id,
        criarSpriteMedalhao({
          categoria: opts.categoria,
          cor: opts.cor,
          visitado: opts.visitado,
          destaque: opts.destaque,
          numeroRoteiro: opts.numeroRoteiro,
          selecionado: opts.selecionado,
        }),
        { pixelRatio: 2 },
      );
    }
    return id;
  }

  private ocultarHoverTooltip(): void {
    if (this.hoverTooltipEl && !this.hoverTooltipEl.hidden) {
      this.hoverTooltipEl.hidden = true;
    }
  }

  private mostrarHoverTooltip(nome: string, x: number, y: number): void {
    if (!this.hoverTooltipEl || window.innerWidth < 960) return;
    if (this.hoverTooltipEl.textContent !== nome) {
      this.hoverTooltipEl.textContent = nome;
    }
    this.hoverTooltipEl.style.transform = `translate3d(${Math.round(x)}px, ${Math.round(y - 38)}px, 0) translate(-50%, -100%)`;
    this.hoverTooltipEl.hidden = false;
  }

  private camadasInterativasPresentes(map: MapLibreMap): string[] {
    const candidatas = [
      'atrativos-selected-pin',
      'atrativos-clusters',
      'atrativos-flat-pins',
      'atrativos-flat-pins-zoom',
      'atrativos-unclustered',
      'atrativos-flat-dots',
    ];
    return candidatas.filter((id) => Boolean(map.getLayer(id)));
  }

  private montarCamadasGpuAtrativos(map: MapLibreMap): void {
    const vazio = { type: 'FeatureCollection' as const, features: [] };

    if (!map.getSource('atrativos-clustered')) {
      map.addSource('atrativos-clustered', {
        type: 'geojson',
        data: vazio,
        cluster: true,
        clusterMaxZoom: 13,
        clusterRadius: window.innerWidth < 960 ? 48 : 52,
      });
    }

    if (!map.getSource('atrativos-flat')) {
      map.addSource('atrativos-flat', {
        type: 'geojson',
        data: vazio,
      });
    }

    // 1. Pontos avulsos não clusterizados (zoom < 14, modo cidade inteira)
    if (!map.getLayer('atrativos-unclustered')) {
      map.addLayer({
        id: 'atrativos-unclustered',
        type: 'symbol',
        source: 'atrativos-clustered',
        maxzoom: ZOOM_CLUSTER_LIMITE,
        filter: ['!', ['has', 'point_count']],
        layout: {
          'icon-image': ['get', 'spriteCompacto'],
          'icon-anchor': ['case', ['==', ['get', 'isCompacto'], 1], 'center', 'bottom'],
          'icon-offset': ['case', ['==', ['get', 'isCompacto'], 1], ['literal', [0, 0]], ['literal', [0, 5]]],
          'icon-size': 0.92,
          'icon-allow-overlap': true,
          'icon-ignore-placement': true,
          'symbol-sort-key': ['-', 10, ['get', 'prioridade']],
        },
        paint: {
          'icon-opacity': ['case', ['==', ['get', 'atenuado'], 1], 0.4, 1],
        },
      });
    }

    // 2. Badges de cluster nativos na GPU (zoom < 14, zero DOM markers!)
    if (!map.getLayer('atrativos-clusters')) {
      map.addLayer({
        id: 'atrativos-clusters',
        type: 'symbol',
        source: 'atrativos-clustered',
        maxzoom: ZOOM_CLUSTER_LIMITE,
        filter: ['has', 'point_count'],
        layout: {
          'icon-image': ['concat', 'cluster-', ['to-string', ['get', 'point_count']]],
          'icon-anchor': 'center',
          'icon-allow-overlap': true,
          'icon-ignore-placement': true,
        },
      });
    }

    // 3. Pontos compactos em zoom 14.0–15.4 (desenha abaixo dos medalhões de destaque)
    if (!map.getLayer('atrativos-flat-dots')) {
      map.addLayer({
        id: 'atrativos-flat-dots',
        type: 'symbol',
        source: 'atrativos-flat',
        minzoom: ZOOM_CLUSTER_LIMITE,
        maxzoom: ZOOM_COMPACTO_LIMITE,
        filter: ['all', ['==', ['get', 'isCompacto'], 1], ['!=', ['get', 'selecionado'], 1]],
        layout: {
          'icon-image': ['get', 'spriteCompacto'],
          'icon-anchor': 'center',
          'icon-size': ['case', ['==', ['get', 'atenuado'], 1], 0.85, 1],
          'icon-allow-overlap': true,
          'icon-ignore-placement': true,
        },
        paint: {
          'icon-opacity': ['case', ['==', ['get', 'atenuado'], 1], 0.4, 1],
        },
      });
    }

    // 4a. Medalhões completos na GPU (destaques, visitados, roteiro ativo e listas filtradas)
    if (!map.getLayer('atrativos-flat-pins')) {
      map.addLayer({
        id: 'atrativos-flat-pins',
        type: 'symbol',
        source: 'atrativos-flat',
        minzoom: ZOOM_CLUSTER_LIMITE,
        filter: ['all', ['==', ['get', 'isCompacto'], 0], ['!=', ['get', 'selecionado'], 1]],
        layout: {
          'icon-image': ['get', 'spriteFull'],
          'icon-anchor': 'bottom',
          'icon-offset': [0, 5],
          'icon-size': ['case', ['==', ['get', 'atenuado'], 1], 0.78, 0.92],
          'icon-allow-overlap': true,
          'icon-ignore-placement': true,
          'symbol-sort-key': ['-', 10, ['get', 'prioridade']],
        },
        paint: {
          'icon-opacity': ['case', ['==', ['get', 'atenuado'], 1], 0.38, 1],
        },
      });
    }

    // 4b. Upgrade automático dos pontos compactos para medalhões completos em zoom >= 15.4
    if (!map.getLayer('atrativos-flat-pins-zoom')) {
      map.addLayer({
        id: 'atrativos-flat-pins-zoom',
        type: 'symbol',
        source: 'atrativos-flat',
        minzoom: ZOOM_COMPACTO_LIMITE,
        filter: ['all', ['==', ['get', 'isCompacto'], 1], ['!=', ['get', 'selecionado'], 1]],
        layout: {
          'icon-image': ['get', 'spriteFull'],
          'icon-anchor': 'bottom',
          'icon-offset': [0, 5],
          'icon-size': ['case', ['==', ['get', 'atenuado'], 1], 0.78, 0.9],
          'icon-allow-overlap': true,
          'icon-ignore-placement': true,
          'symbol-sort-key': ['-', 10, ['get', 'prioridade']],
        },
        paint: {
          'icon-opacity': ['case', ['==', ['get', 'atenuado'], 1], 0.38, 1],
        },
      });
    }

    // 5. Pino selecionado sempre visível no topo em QUALQUER zoom (zero double-draw!)
    if (!map.getLayer('atrativos-selected-pin')) {
      map.addLayer({
        id: 'atrativos-selected-pin',
        type: 'symbol',
        source: 'atrativos-flat',
        filter: ['==', ['get', 'selecionado'], 1],
        layout: {
          'icon-image': ['get', 'spriteFull'],
          'icon-anchor': 'bottom',
          'icon-offset': [0, 5],
          'icon-size': 1.15,
          'icon-allow-overlap': true,
          'icon-ignore-placement': true,
        },
      });
    }

    if (!this.eventosGpuVinculados) {
      this.eventosGpuVinculados = true;

      // Único listener unificado de clique com hitbox confortável (12x12px) — zero cliques duplicados!
      map.on('click', async (ev) => {
        const layers = this.camadasInterativasPresentes(map);
        if (layers.length === 0) return;
        const pad = 6;
        const hits = map.queryRenderedFeatures(
          [
            [ev.point.x - pad, ev.point.y - pad],
            [ev.point.x + pad, ev.point.y + pad],
          ],
          { layers },
        );
        if (hits.length === 0) return;

        // Prioridade: cluster se clicado diretamente, senão o pino de maior precedência
        const clusterHit = hits.find((f) => f.layer.id === 'atrativos-clusters');
        const selectedHit = hits.find((f) => f.layer.id === 'atrativos-selected-pin');
        const pinHit = selectedHit || hits.find((f) => f.layer.id !== 'atrativos-clusters');

        if (clusterHit && !selectedHit) {
          const clusterId = clusterHit.properties?.cluster_id;
          if (typeof clusterId === 'number' && clusterHit.geometry.type === 'Point') {
            const src = map.getSource('atrativos-clustered') as maplibregl.GeoJSONSource | undefined;
            const centro = clusterHit.geometry.coordinates as [number, number];
            if (src) {
              try {
                const expZoom = await src.getClusterExpansionZoom(clusterId);
                const alvoZoom = Math.min(15.6, Math.max(expZoom + 0.4, ZOOM_CLUSTER_LIMITE + 0.25));
                map.flyTo({
                  center: centro,
                  zoom: alvoZoom,
                  padding: this.obterPaddingCamera(Boolean(this.selecionadoId)),
                  duration: prefereMovimentoReduzido() ? 0 : 520,
                });
                return;
              } catch {
                map.flyTo({
                  center: centro,
                  zoom: Math.min(15.6, Math.max(map.getZoom() + 2, ZOOM_CLUSTER_LIMITE + 0.3)),
                  padding: this.obterPaddingCamera(Boolean(this.selecionadoId)),
                  duration: prefereMovimentoReduzido() ? 0 : 520,
                });
                return;
              }
            }
          }
        }

        const id = pinHit?.properties?.id;
        if (id) {
          const a = ATRATIVOS_POR_ID.get(String(id));
          if (a) this.onSelecionarAtrativo(a);
        }
      });

      // Hover desktop único throttled via requestAnimationFrame (zero hit-test durante drag-pan ou em touch/mobile)
      const temMouseFino = typeof window !== 'undefined' && window.matchMedia('(pointer: fine)').matches;
      if (temMouseFino) {
        let ultimoCursor = '';
        const definirCursor = (c: string) => {
          if (!this.map || ultimoCursor === c) return;
          ultimoCursor = c;
          this.map.getCanvas().style.cursor = c;
        };

        map.on('mousemove', (ev) => {
          if (ev.originalEvent.buttons !== 0 || map.isMoving()) {
            this.ocultarHoverTooltip();
            definirCursor('');
            return;
          }
          this.hoverPontoPendente = { x: ev.point.x, y: ev.point.y };
          if (this.hoverRafId !== null) return;
          this.hoverRafId = window.requestAnimationFrame(() => {
            this.hoverRafId = null;
            const pt = this.hoverPontoPendente;
            if (!pt || !this.map || this.map.isMoving()) return;
            const layers = this.camadasInterativasPresentes(this.map);
            if (layers.length === 0) return;
            const hits = this.map.queryRenderedFeatures([pt.x, pt.y], { layers });
            if (hits.length === 0) {
              definirCursor('');
              this.ocultarHoverTooltip();
              return;
            }
            definirCursor('pointer');
            const top = hits[0];
            if (top.layer.id === 'atrativos-clusters') {
              const qtd = Number(top.properties?.point_count || 0);
              this.mostrarHoverTooltip(`${qtd} lugares nesta área — clique para aproximar`, pt.x, pt.y);
              return;
            }
            const id = String(top.properties?.id || '');
            const nome = String(top.properties?.nomeCurto || '');
            if (!id || !nome || id === this.selecionadoId) {
              this.ocultarHoverTooltip();
              return;
            }
            this.mostrarHoverTooltip(nome, pt.x, pt.y);
          });
        });

        map.getCanvas().addEventListener('mouseleave', () => {
          definirCursor('');
          this.ocultarHoverTooltip();
        });
      }
    }
  }

  private async prepararEstiloECamadas(versao: number): Promise<void> {
    const map = this.map;
    if (!map || versao !== this.estiloVersao) return;

    const beforeLabels = this.encontrarPrimeiraCamadaRotulo(map);
    this.beforeLabelsId = beforeLabels;

    // 1. No modo offline, carrega áreas verdes e águas locais
    if (this.modoOffline) {
      if (!map.getSource('londrina-verdes')) {
        map.addSource('londrina-verdes', { type: 'geojson', data: './geo/areas-verdes.geojson' });
        map.addLayer({
          id: 'verdes-fill',
          type: 'fill',
          source: 'londrina-verdes',
          paint: { 'fill-color': '#BFD7AF', 'fill-opacity': 0.85 },
        });
      }
      if (!map.getSource('londrina-aguas')) {
        map.addSource('londrina-aguas', { type: 'geojson', data: './geo/aguas.geojson' });
        map.addLayer({
          id: 'aguas-fill',
          type: 'fill',
          source: 'londrina-aguas',
          paint: { 'fill-color': '#84B4CA', 'fill-opacity': 0.9 },
        });
      }
    }

    // 2. Máscara municipal ultraleve (contorno único contínuo de 156 vértices, 3,2 KB!)
    try {
      const resp = await fetch('./geo/contorno-londrina.geojson');
      if (versao !== this.estiloVersao || !this.map) return;
      if (resp.ok) {
        const contornoData = await resp.json();
        if (versao !== this.estiloVersao || !this.map) return;
        const mascara = criarMascaraMunicipal(contornoData);

        if (!map.getSource('londrina-mascara')) {
          map.addSource('londrina-mascara', { type: 'geojson', data: mascara });
          map.addLayer(
            {
              id: 'mascara-municipal',
              type: 'fill',
              source: 'londrina-mascara',
              paint: { 'fill-color': '#D7CBB6', 'fill-opacity': 0.36 },
            },
            beforeLabels,
          );
        }
      }
    } catch {
      // Silencioso
    }

    if (versao !== this.estiloVersao || !this.map) return;

    // 3. Rota temática suavizada (Catmull-Rom) com setas direcionais SDF
    if (!map.getSource('roteiro-ativo')) {
      map.addSource('roteiro-ativo', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      });
      map.addLayer(
        {
          id: 'roteiro-halo',
          type: 'line',
          source: 'roteiro-ativo',
          layout: { 'line-cap': 'round', 'line-join': 'round' },
          paint: {
            'line-color': '#FFFDF8',
            'line-width': 7.5,
            'line-opacity': 0.92,
          },
        },
        beforeLabels,
      );
      map.addLayer(
        {
          id: 'roteiro-linha',
          type: 'line',
          source: 'roteiro-ativo',
          layout: { 'line-cap': 'round', 'line-join': 'round' },
          paint: {
            'line-color': ['coalesce', ['get', 'cor'], '#983622'],
            'line-width': 3.5,
            'line-dasharray': [2.4, 1.4],
          },
        },
        beforeLabels,
      );
      this.registrarSetaRoteiroSdf(map);
      if (map.hasImage('roteiro-seta')) {
        map.addLayer({
          id: 'roteiro-setas',
          type: 'symbol',
          source: 'roteiro-ativo',
          layout: {
            'symbol-placement': 'line',
            'symbol-spacing': 82,
            'icon-image': 'roteiro-seta',
            'icon-size': 0.92,
            'icon-rotation-alignment': 'map',
            'icon-keep-upright': false,
            'icon-allow-overlap': true,
            'icon-ignore-placement': true,
          },
          paint: {
            'icon-color': ['coalesce', ['get', 'cor'], '#983622'],
            'icon-halo-color': '#FFFDF8',
            'icon-halo-width': 1.5,
          },
        });
      }
    }

    // 4. Camadas nativas GPU para todos os 121 atrativos e clusters
    this.montarCamadasGpuAtrativos(map);

    this.camadasProntas = true;
    if (this.mostrarDistritos) {
      void this.carregarCamadaDistritos();
    }
    if (this.mostrarFerrovia) {
      void this.carregarCamadaFerrovia();
    }
    if (this.modoSatelite) {
      if (this.modoOffline) {
        this.modoSatelite = false;
        this.onSateliteAlterado?.(false);
        this.onAviso?.('O modo Satélite requer conexão com a internet; exibindo mapa local.');
      } else {
        this.aplicarModoSatelite(map);
      }
    }
    if (this.ultimosAtrativos.length > 0) {
      this.atualizarMarcadores(
        this.ultimosAtrativos,
        this.ultimosVisitados,
        this.roteiroPendente,
        this.selecionadoId,
      );
    }
    if (this.roteiroPendente) {
      this.desenharLinhaRoteiro(this.roteiroPendente);
    }
    if (this.acaoPendenteBootWebGL) {
      const acao = this.acaoPendenteBootWebGL;
      this.acaoPendenteBootWebGL = null;
      acao();
    }
  }

  /**
   * Lazy-load dos 9 Distritos (Lei 13.718, 47 KB) somente quando o usuário marca o checkbox.
   */
  private async carregarCamadaDistritos(): Promise<void> {
    const map = this.map;
    if (!map || this.distritosCarregados || this.distritosCarregando) return;
    this.distritosCarregando = true;
    const versao = this.estiloVersao;

    try {
      const resp = await fetch('./geo/distritos.geojson');
      if (!resp.ok || versao !== this.estiloVersao || !this.map) return;
      const distritosData = await resp.json();
      if (versao !== this.estiloVersao || !this.map || map.getSource('londrina-distritos')) return;

      const centroides = centroidesDistritos(distritosData);
      const vis = this.mostrarDistritos ? 'visible' : 'none';

      map.addSource('londrina-distritos', { type: 'geojson', data: distritosData });
      map.addLayer(
        {
          id: 'distritos-fill',
          type: 'fill',
          source: 'londrina-distritos',
          paint: { 'fill-color': this.modoSatelite ? '#F4C97A' : '#983622', 'fill-opacity': this.modoSatelite ? 0.06 : 0.03 },
          layout: { visibility: vis },
        },
        this.beforeLabelsId,
      );
      map.addLayer(
        {
          id: 'distritos-line',
          type: 'line',
          source: 'londrina-distritos',
          paint: {
            'line-color': this.modoSatelite ? '#F4C97A' : '#8C3E2A',
            'line-width': ['interpolate', ['linear'], ['zoom'], 9.2, 1.3, 13, 1.7],
            'line-dasharray': [5, 3],
            'line-opacity': this.modoSatelite ? 0.88 : 0.65,
          },
          layout: { visibility: vis },
        },
        this.beforeLabelsId,
      );

      if (!map.getSource('distritos-nomes') && this.temSuporteGlyphs(map)) {
        map.addSource('distritos-nomes', { type: 'geojson', data: centroides });
        map.addLayer(
          {
            id: 'distritos-labels',
            type: 'symbol',
            source: 'distritos-nomes',
            minzoom: 9.2,
            maxzoom: 12.8,
            layout: {
              visibility: vis,
              'text-font': this.obterFonteEstilo(map),
              'text-field': ['get', 'nome'],
              'text-size': ['interpolate', ['linear'], ['zoom'], 9.5, 10, 12, 12],
              'text-letter-spacing': 0.18,
              'text-allow-overlap': false,
            },
            paint: {
              'text-color': this.modoSatelite ? '#FFFDF8' : '#6E3323',
              'text-halo-color': this.modoSatelite ? 'rgba(16, 11, 8, 0.92)' : '#F5EFE3',
              'text-halo-width': 1.8,
            },
          },
          map.getLayer('atrativos-unclustered') ? 'atrativos-unclustered' : undefined,
        );
      }

      this.distritosCarregados = true;
    } catch {
      // Silencioso
    } finally {
      this.distritosCarregando = false;
    }
  }

  private async carregarCamadaFerrovia(): Promise<void> {
    const map = this.map;
    if (!map || this.ferroviaCarregada || this.ferroviaCarregando) return;
    this.ferroviaCarregando = true;
    const versao = this.estiloVersao;

    try {
      const resp = await fetch('./geo/ferrovia-historica.geojson');
      if (!resp.ok || versao !== this.estiloVersao || !this.map) return;
      const data = await resp.json();
      if (versao !== this.estiloVersao || !this.map || map.getSource('londrina-ferrovia')) return;

      map.addSource('londrina-ferrovia', { type: 'geojson', data });
      const vis = this.mostrarFerrovia ? 'visible' : 'none';

      map.addLayer(
        {
          id: 'ferrovia-carga-suave',
          type: 'line',
          source: 'londrina-ferrovia',
          filter: ['==', ['get', 'estado'], 'rail'],
          paint: {
            'line-color': '#8B6B56',
            'line-width': 1.2,
            'line-opacity': 0.24,
          },
          layout: { visibility: vis },
        },
        this.beforeLabelsId,
      );
      map.addLayer(
        {
          id: 'ferrovia-trilho',
          type: 'line',
          source: 'londrina-ferrovia',
          filter: ['!=', ['get', 'estado'], 'rail'],
          paint: {
            'line-color': '#6D4630',
            'line-width': 1.7,
            'line-opacity': 0.86,
          },
          layout: { visibility: vis },
        },
        this.beforeLabelsId,
      );
      map.addLayer(
        {
          id: 'ferrovia-dormentes',
          type: 'line',
          source: 'londrina-ferrovia',
          filter: ['!=', ['get', 'estado'], 'rail'],
          paint: {
            'line-color': '#6D4630',
            'line-width': 6.5,
            'line-dasharray': [0.25, 2.2],
            'line-opacity': 0.78,
          },
          layout: { visibility: vis },
        },
        this.beforeLabelsId,
      );
      if (this.temSuporteGlyphs(map)) {
        map.addLayer(
          {
            id: 'ferrovia-rotulo',
            type: 'symbol',
            source: 'londrina-ferrovia',
            filter: ['!=', ['get', 'estado'], 'rail'],
            minzoom: 12.2,
            layout: {
              visibility: vis,
              'text-font': this.obterFonteEstilo(map),
              'symbol-placement': 'line',
              'symbol-spacing': 360,
              'text-field': 'RAMAL FERROVIÁRIO · 1935',
              'text-size': 10,
              'text-letter-spacing': 0.14,
            },
            paint: {
              'text-color': '#6D4630',
              'text-halo-color': '#F5EFE3',
              'text-halo-width': 1.6,
            },
          },
          map.getLayer('atrativos-unclustered') ? 'atrativos-unclustered' : undefined,
        );
      }
      this.ferroviaCarregada = true;
      if (this.modoSatelite) {
        this.estilizarCamadasPropriasSatelite(map, true);
      }
    } catch {
      // Silencioso
    } finally {
      this.ferroviaCarregando = false;
    }
  }

  /**
   * Atualiza as fontes GeoJSON nativas na GPU em um único passo (0 DOM Markers para 121 atrativos!).
   */
  public atualizarMarcadores(
    atrativosVisiveis: Atrativo[],
    visitados: Record<string, string>,
    roteiroAtivo: Roteiro | null,
    selecionadoId: string | null,
  ): void {
    this.ultimosAtrativos = atrativosVisiveis;
    this.ultimosVisitados = visitados;
    this.roteiroPendente = roteiroAtivo;
    this.selecionadoId = selecionadoId;

    if (this.fallback2d) {
      this.fallback2d.atualizarMarcadores(atrativosVisiveis, visitados, roteiroAtivo, selecionadoId);
      return;
    }

    const map = this.map;
    if (!map || !this.camadasProntas) return;

    const ordemRoteiro = new Map<string, number>();
    if (roteiroAtivo) {
      roteiroAtivo.paradas.forEach((id, idx) => ordemRoteiro.set(id, idx + 1));
    }

    const usarCluster = !roteiroAtivo && atrativosVisiveis.length > 35;
    const permitirCompacto = !roteiroAtivo && atrativosVisiveis.length > 26;
    this.coordsAjustadas = separarCoordenadasQuaseCoincidentes(atrativosVisiveis);

    type FeaturePontoAtrativo = {
      type: 'Feature';
      geometry: { type: 'Point'; coordinates: [number, number] };
      properties: {
        id: string;
        nomeCurto: string;
        spriteFull: string;
        spriteCompacto: string;
        isCompacto: number;
        selecionado: number;
        atenuado: number;
        prioridade: number;
      };
    };

    const featuresFlat: FeaturePontoAtrativo[] = [];
    const featuresCluster: FeaturePontoAtrativo[] = [];

    for (const a of atrativosVisiveis) {
      const cat = CATEGORIAS_POR_ID.get(a.categoria);
      const numeroRoteiro = ordemRoteiro.get(a.id);
      const emRoteiro = typeof numeroRoteiro === 'number';
      const corPin = emRoteiro && roteiroAtivo ? roteiroAtivo.cor : cat?.cor || '#983622';
      const visitado = Boolean(visitados[a.id]);
      const selecionado = selecionadoId === a.id;
      const atenuado = Boolean(roteiroAtivo && !emRoteiro);
      const isCompacto = (permitirCompacto && !a.destaque && !selecionado && !visitado && !emRoteiro) || (atenuado && !selecionado) ? 1 : 0;
      const prioridade = selecionado ? 5 : emRoteiro ? 4 : a.destaque ? 3 : atenuado ? 0 : 1;

      const spriteFull = this.garantirSpritePin(map, {
        categoria: a.categoria,
        cor: corPin,
        visitado,
        destaque: Boolean(a.destaque),
        compacto: false,
        numeroRoteiro,
        selecionado,
      });

      const spriteCompacto =
        isCompacto === 1
          ? this.garantirSpritePin(map, {
              categoria: a.categoria,
              cor: corPin,
              visitado,
              destaque: false,
              compacto: true,
              selecionado: false,
            })
          : spriteFull;

      const coords = this.coordsAjustadas.get(a.id) || a.coords;
      const feat: FeaturePontoAtrativo = {
        type: 'Feature',
        geometry: { type: 'Point', coordinates: coords },
        properties: {
          id: a.id,
          nomeCurto: a.nomeCurto,
          spriteFull,
          spriteCompacto,
          isCompacto,
          selecionado: selecionado ? 1 : 0,
          atenuado: atenuado ? 1 : 0,
          prioridade,
        },
      };

      featuresFlat.push(feat);
      if (usarCluster && !selecionado) {
        featuresCluster.push({
          ...feat,
          geometry: { type: 'Point', coordinates: a.coords },
        });
      }
    }

    const srcCluster = map.getSource('atrativos-clustered') as maplibregl.GeoJSONSource | undefined;
    const srcFlat = map.getSource('atrativos-flat') as maplibregl.GeoJSONSource | undefined;

    if (srcCluster) {
      if (usarCluster) {
        srcCluster.setData({ type: 'FeatureCollection', features: featuresCluster });
        this.clusterTinhaDados = true;
      } else if (this.clusterTinhaDados) {
        srcCluster.setData({ type: 'FeatureCollection', features: [] });
        this.clusterTinhaDados = false;
      }
    }
    if (srcFlat) {
      srcFlat.setData({ type: 'FeatureCollection', features: featuresFlat });
    }

    // Só reconfigura visibilidade/faixa de zoom quando o modo de camadas efetivamente muda (evita stutters no frame 0 do flyTo)
    const modoCamadasKey = `${usarCluster ? 1 : 0}|${permitirCompacto ? 1 : 0}|${roteiroAtivo ? 1 : 0}`;
    if (modoCamadasKey !== this.ultimoModoCamadasKey) {
      this.ultimoModoCamadasKey = modoCamadasKey;
      if (map.getLayer('atrativos-clusters')) {
        map.setLayoutProperty('atrativos-clusters', 'visibility', usarCluster ? 'visible' : 'none');
      }
      if (map.getLayer('atrativos-unclustered')) {
        map.setLayoutProperty('atrativos-unclustered', 'visibility', usarCluster ? 'visible' : 'none');
      }
      if (map.getLayer('atrativos-flat-dots')) {
        map.setLayerZoomRange(
          'atrativos-flat-dots',
          usarCluster ? ZOOM_CLUSTER_LIMITE : 0,
          roteiroAtivo ? 24 : ZOOM_COMPACTO_LIMITE,
        );
        map.setLayoutProperty('atrativos-flat-dots', 'visibility', permitirCompacto || roteiroAtivo ? 'visible' : 'none');
      }
      if (map.getLayer('atrativos-flat-pins')) {
        map.setLayerZoomRange('atrativos-flat-pins', usarCluster ? ZOOM_CLUSTER_LIMITE : 0, 24);
      }
      if (map.getLayer('atrativos-flat-pins-zoom')) {
        map.setLayoutProperty('atrativos-flat-pins-zoom', 'visibility', permitirCompacto ? 'visible' : 'none');
      }
    }

    // Label única ultraleve apenas para o ponto selecionado (1 elemento DOM no máximo!)
    this.atualizarLabelSelecionado(map, selecionadoId);

    const roteiroLinhaId = roteiroAtivo?.id ?? null;
    if (roteiroLinhaId !== this.ultimoRoteiroLinhaId) {
      this.ultimoRoteiroLinhaId = roteiroLinhaId;
      this.desenharLinhaRoteiro(roteiroAtivo);
    }
  }

  private atualizarLabelSelecionado(map: MapLibreMap, selecionadoId: string | null): void {
    if (!selecionadoId) {
      if (this.selectedLabelMarker) {
        this.selectedLabelMarker.remove();
        this.selectedLabelMarker = null;
      }
      return;
    }
    const a = ATRATIVOS_POR_ID.get(selecionadoId);
    if (!a) return;
    const coords = this.coordsAjustadas.get(a.id) || a.coords;

    if (!this.selectedLabelMarker) {
      const el = document.createElement('div');
      el.className = 'mapa-selected-pill';
      el.innerHTML = escapeHtml(a.nomeCurto);
      this.selectedLabelMarker = new this.ml.Marker({
        element: el,
        anchor: 'bottom',
        offset: [0, -54],
      })
        .setLngLat(coords)
        .addTo(map);
    } else {
      this.selectedLabelMarker.getElement().textContent = a.nomeCurto;
      this.selectedLabelMarker.setLngLat(coords);
    }
  }

  private desenharLinhaRoteiro(roteiro: Roteiro | null): void {
    const map = this.map;
    if (!map) return;
    const src = map.getSource('roteiro-ativo') as maplibregl.GeoJSONSource | undefined;
    if (!src) return;

    if (!roteiro) {
      src.setData({ type: 'FeatureCollection', features: [] });
      return;
    }

    const pontos: [number, number][] = [];
    for (const id of roteiro.paradas) {
      const a = ATRATIVOS_POR_ID.get(id);
      if (a) pontos.push(a.coords);
    }

    const linhaSuave = suavizarRota(pontos, 14);
    src.setData({
      type: 'FeatureCollection',
      features:
        linhaSuave.length >= 2
          ? [
              {
                type: 'Feature',
                properties: { id: roteiro.id, cor: roteiro.cor },
                geometry: { type: 'LineString', coordinates: linhaSuave },
              },
            ]
          : [],
    });
  }

  public voarParaAtrativo(atrativo: Atrativo, fichaAberta = true): void {
    this.selecionadoId = atrativo.id;
    if (this.fallback2d) {
      this.fallback2d.voarParaAtrativo(atrativo, fichaAberta);
      return;
    }
    if (this.usandoFallback2D) {
      this.acaoPendenteFallback = () => this.fallback2d?.voarParaAtrativo(atrativo, fichaAberta);
      return;
    }
    const map = this.map;
    if (!map) {
      this.acaoPendenteBootWebGL = () => this.voarParaAtrativo(atrativo, fichaAberta);
      return;
    }

    const zoomAlvo = Math.max(map.getZoom(), atrativo.regiao === 'distritos-rurais' ? 12.6 : 15.1);

    map.flyTo({
      center: atrativo.coords,
      zoom: zoomAlvo,
      padding: this.obterPaddingCamera(fichaAberta),
      duration: prefereMovimentoReduzido() ? 0 : 600,
    });
  }

  public voarParaRegiao(regiao: Regiao, fichaAberta = false): void {
    if (this.fallback2d) {
      this.fallback2d.voarParaRegiao(regiao, fichaAberta);
      return;
    }
    if (this.usandoFallback2D) {
      this.acaoPendenteFallback = () => this.fallback2d?.voarParaRegiao(regiao, fichaAberta);
      return;
    }
    const map = this.map;
    if (!map) {
      this.acaoPendenteBootWebGL = () => this.voarParaRegiao(regiao, fichaAberta);
      return;
    }
    map.flyTo({
      center: regiao.centro,
      zoom: regiao.zoom,
      padding: this.obterPaddingCamera(fichaAberta),
      duration: prefereMovimentoReduzido() ? 0 : 620,
    });
  }

  public enquadrarRoteiro(roteiro: Roteiro, fichaAberta = false): void {
    if (this.fallback2d) {
      this.fallback2d.enquadrarRoteiro(roteiro, fichaAberta);
      return;
    }
    if (this.usandoFallback2D) {
      this.acaoPendenteFallback = () => this.fallback2d?.enquadrarRoteiro(roteiro, fichaAberta);
      return;
    }
    const map = this.map;
    if (!map) {
      this.acaoPendenteBootWebGL = () => this.enquadrarRoteiro(roteiro, fichaAberta);
      return;
    }
    const bounds = new this.ml.LngLatBounds();
    let count = 0;
    for (const id of roteiro.paradas) {
      const a = ATRATIVOS_POR_ID.get(id);
      if (a) {
        bounds.extend(a.coords);
        count++;
      }
    }
    if (count > 0) {
      const pad = this.obterPaddingCamera(fichaAberta);
      map.fitBounds(bounds, {
        padding: {
          top: pad.top + 26,
          bottom: pad.bottom + 20,
          left: pad.left + 20,
          right: pad.right + 20,
        },
        maxZoom: 15.4,
        duration: prefereMovimentoReduzido() ? 0 : 680,
      });
    }
  }

  public resetarVisao(fichaAberta = false): void {
    if (this.fallback2d) {
      this.fallback2d.resetarVisao(fichaAberta);
      return;
    }
    if (this.usandoFallback2D) {
      this.acaoPendenteFallback = () => this.fallback2d?.resetarVisao(fichaAberta);
      return;
    }
    const map = this.map;
    if (!map) {
      this.acaoPendenteBootWebGL = () => this.resetarVisao(fichaAberta);
      return;
    }
    map.flyTo({
      center: CENTRO_PADRAO,
      zoom: ZOOM_PADRAO,
      padding: this.obterPaddingCamera(fichaAberta),
      duration: prefereMovimentoReduzido() ? 0 : 580,
    });
  }

  private encontrarCamadaAncoraSatelite(map: MapLibreMap): string | undefined {
    const layers = map.getStyle()?.layers || [];
    const primeiraVia = layers.find((l) => {
      if (l.type !== 'line' || CAMADAS_PROPRIAS.has(l.id)) return false;
      const id = l.id.toLowerCase();
      if (id.includes('water')) return false;
      return /highway|road|street|motorway|trunk|primary|secondary|tertiary|minor|aeroway|rail|tunnel|bridge/.test(id);
    });
    if (primeiraVia) return primeiraVia.id;
    return this.beforeLabelsId || this.encontrarPrimeiraCamadaRotulo(map);
  }

  private estilizarCamadasPropriasSatelite(map: MapLibreMap, ativo: boolean): void {
    try {
      if (map.getLayer('mascara-municipal')) {
        map.setPaintProperty('mascara-municipal', 'fill-color', ativo ? '#120D0A' : '#D7CBB6');
        map.setPaintProperty('mascara-municipal', 'fill-opacity', ativo ? 0.46 : 0.36);
      }
      if (map.getLayer('distritos-fill')) {
        map.setPaintProperty('distritos-fill', 'fill-color', ativo ? '#F4C97A' : '#983622');
        map.setPaintProperty('distritos-fill', 'fill-opacity', ativo ? 0.06 : 0.03);
      }
      if (map.getLayer('distritos-line')) {
        map.setPaintProperty('distritos-line', 'line-color', ativo ? '#F4C97A' : '#8C3E2A');
        map.setPaintProperty('distritos-line', 'line-opacity', ativo ? 0.88 : 0.65);
      }
      if (map.getLayer('distritos-labels')) {
        map.setPaintProperty('distritos-labels', 'text-color', ativo ? '#FFFDF8' : '#6E3323');
        map.setPaintProperty('distritos-labels', 'text-halo-color', ativo ? 'rgba(16, 11, 8, 0.92)' : '#F5EFE3');
      }
      if (map.getLayer('ferrovia-carga-suave')) {
        map.setPaintProperty('ferrovia-carga-suave', 'line-color', ativo ? '#E5C38A' : '#8B6B56');
        map.setPaintProperty('ferrovia-carga-suave', 'line-opacity', ativo ? 0.4 : 0.24);
      }
      if (map.getLayer('ferrovia-trilho')) {
        map.setPaintProperty('ferrovia-trilho', 'line-color', ativo ? '#F4C97A' : '#6D4630');
      }
      if (map.getLayer('ferrovia-dormentes')) {
        map.setPaintProperty('ferrovia-dormentes', 'line-color', ativo ? '#F4C97A' : '#6D4630');
      }
      if (map.getLayer('ferrovia-rotulo')) {
        map.setPaintProperty('ferrovia-rotulo', 'text-color', ativo ? '#FDE68A' : '#6D4630');
        map.setPaintProperty('ferrovia-rotulo', 'text-halo-color', ativo ? 'rgba(16, 11, 8, 0.92)' : '#F5EFE3');
      }
    } catch {
      // Silencioso
    }
  }

  private restaurarPreenchimentosBaseSobErroSatelite(map: MapLibreMap): void {
    const estilo = map.getStyle();
    for (const layer of estilo?.layers || []) {
      if (CAMADAS_PROPRIAS.has(layer.id)) continue;
      const id = layer.id.toLowerCase();
      try {
        if (layer.type === 'fill' && (id.includes('water') || id.includes('park') || id.includes('wood') || id.includes('forest') || id.includes('green'))) {
          map.setLayoutProperty(layer.id, 'visibility', 'visible');
        }
      } catch {
        // Silencioso
      }
    }
  }

  private aplicarModoSatelite(map: MapLibreMap): void {
    const ativo = this.modoSatelite;

    if (ativo) {
      if (!map.getSource('satelite-esri')) {
        map.addSource('satelite-esri', {
          type: 'raster',
          tiles: [TILES_SATELITE_ESRI],
          tileSize: 256,
          maxzoom: 19,
          attribution: ATRIBUICAO_SATELITE_ESRI,
        });
      }
      if (!map.getLayer('satelite-esri-layer')) {
        map.addLayer(
          {
            id: 'satelite-esri-layer',
            type: 'raster',
            source: 'satelite-esri',
            paint: { 'raster-opacity': 1, 'raster-fade-duration': 150 },
          },
          this.encontrarCamadaAncoraSatelite(map),
        );
      } else {
        map.setLayoutProperty('satelite-esri-layer', 'visibility', 'visible');
      }

      const estilo = map.getStyle();
      for (const layer of estilo?.layers || []) {
        if (CAMADAS_PROPRIAS.has(layer.id)) {
          if (layer.id === 'verdes-fill' || layer.id === 'aguas-fill') {
            try {
              map.setLayoutProperty(layer.id, 'visibility', 'none');
            } catch {
              // silencioso
            }
          }
          continue;
        }
        const id = layer.id.toLowerCase();
        try {
          if (layer.type === 'background') {
            map.setPaintProperty(layer.id, 'background-color', '#181E1B');
          } else if (layer.type === 'fill') {
            map.setLayoutProperty(layer.id, 'visibility', 'none');
          } else if (layer.type === 'line') {
            if (/path|footway|pedestrian|steps|service|track|aeroway|runway|taxiway/.test(id)) {
              map.setLayoutProperty(layer.id, 'visibility', 'none');
            } else if (id.includes('water')) {
              map.setPaintProperty(layer.id, 'line-color', 'rgba(125, 211, 252, 0.48)');
            } else if (id.includes('motorway') || id.includes('trunk')) {
              map.setPaintProperty(layer.id, 'line-color', id.includes('casing') ? 'rgba(18, 13, 10, 0.58)' : '#F4C97A');
            } else if (id.includes('primary') || id.includes('secondary')) {
              map.setPaintProperty(layer.id, 'line-color', id.includes('casing') ? 'rgba(18, 13, 10, 0.28)' : 'rgba(255, 250, 240, 0.58)');
            } else if (id.includes('road') || id.includes('street') || id.includes('minor') || id.includes('tertiary') || id.includes('highway')) {
              map.setPaintProperty(layer.id, 'line-color', id.includes('casing') ? 'rgba(18, 13, 10, 0.18)' : 'rgba(255, 250, 240, 0.26)');
            }
          } else if (layer.type === 'symbol') {
            map.setPaintProperty(layer.id, 'text-color', id.includes('water') ? '#BAE6FD' : '#FFFDF8');
            map.setPaintProperty(layer.id, 'text-halo-color', 'rgba(15, 11, 9, 0.82)');
            map.setPaintProperty(layer.id, 'text-halo-width', 1.45);
            map.setPaintProperty(layer.id, 'text-halo-blur', 0.85);
          }
        } catch {
          // Ignora propriedades inexistentes
        }
      }
      this.estilizarCamadasPropriasSatelite(map, true);
    } else {
      if (map.getLayer('satelite-esri-layer')) {
        map.removeLayer('satelite-esri-layer');
      }
      if (map.getSource('satelite-esri')) {
        map.removeSource('satelite-esri');
      }
      if (!this.modoOffline) {
        this.recolorirBasemapEditorial(map);
      } else {
        for (const id of ['verdes-fill', 'aguas-fill']) {
          if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', 'visible');
        }
        if (map.getLayer('fundo-papel')) {
          map.setPaintProperty('fundo-papel', 'background-color', '#EFE8DA');
        }
      }
      this.estilizarCamadasPropriasSatelite(map, false);
    }
  }

  public alternarSatelite(ativo: boolean): boolean {
    if (ativo && this.modoOffline) {
      this.onAviso?.('O modo Satélite requer conexão com a internet.');
      return false;
    }
    this.modoSatelite = ativo;
    this.erroSateliteNotificado = false;
    if (this.fallback2d) {
      this.fallback2d.alternarSatelite(ativo);
      return true;
    }
    const map = this.map;
    if (!map || !this.camadasProntas) return true;
    this.aplicarModoSatelite(map);
    return true;
  }

  public alternarDistritos(visivel: boolean): void {
    this.mostrarDistritos = visivel;
    if (this.fallback2d) {
      this.fallback2d.alternarDistritos(visivel);
      return;
    }
    const map = this.map;
    if (!map || !this.camadasProntas) return;
    if (visivel && !this.distritosCarregados) {
      void this.carregarCamadaDistritos();
      return;
    }
    const v = visivel ? 'visible' : 'none';
    for (const id of ['distritos-fill', 'distritos-line', 'distritos-labels']) {
      if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', v);
    }
  }

  public alternarFerrovia(visivel: boolean): void {
    this.mostrarFerrovia = visivel;
    if (this.fallback2d) {
      this.fallback2d.alternarFerrovia(visivel);
      return;
    }
    const map = this.map;
    if (!map || !this.camadasProntas) return;
    if (visivel && !this.ferroviaCarregada) {
      void this.carregarCamadaFerrovia();
      return;
    }
    const v = visivel ? 'visible' : 'none';
    for (const id of ['ferrovia-carga-suave', 'ferrovia-trilho', 'ferrovia-dormentes', 'ferrovia-rotulo']) {
      if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', v);
    }
  }

  public async centralizarUsuario(): Promise<{ coords: [number, number] | null; mensagem: string }> {
    if (this.usandoFallback2D) {
      const m2d = this.fallback2d || (this.fallback2dPromise ? await this.fallback2dPromise : null);
      if (m2d) return m2d.centralizarUsuario();
    }
    if (this.fallback2d) {
      return this.fallback2d.centralizarUsuario();
    }
    return new Promise((resolve) => {
      if (!('geolocation' in navigator)) {
        resolve({ coords: null, mensagem: 'Seu navegador não suporta geolocalização.' });
        return;
      }
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const coords: [number, number] = [pos.coords.longitude, pos.coords.latitude];
          if (!estaEmLondrina(coords)) {
            resolve({
              coords,
              mensagem: 'Você está fora de Londrina — calculamos as distâncias a partir da sua localização.',
            });
            return;
          }
          if (this.map) {
            if (this.userMarker) this.userMarker.remove();
            const dot = document.createElement('div');
            dot.className = 'mapa-user-dot';
            dot.title = 'Você está aqui';
            this.userMarker = new this.ml.Marker({ element: dot }).setLngLat(coords).addTo(this.map);
            this.map.flyTo({
              center: coords,
              zoom: 14.5,
              padding: this.obterPaddingCamera(false),
              duration: prefereMovimentoReduzido() ? 0 : 620,
            });
          }
          resolve({ coords, mensagem: 'Posição exibida no mapa · lista ordenada por proximidade.' });
        },
        () => {
          resolve({
            coords: null,
            mensagem: 'Não foi possível obter sua localização. Verifique a permissão do navegador.',
          });
        },
        { enableHighAccuracy: true, timeout: 8000 },
      );
    });
  }
}
