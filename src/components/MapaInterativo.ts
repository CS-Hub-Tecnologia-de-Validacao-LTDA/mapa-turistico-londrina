import maplibregl, { LngLatBounds, Map as MapLibreMap, Marker } from 'maplibre-gl';
import { ATRATIVOS_POR_ID, CATEGORIAS_POR_ID } from '../data/catalogo';
import {
  LIMITES_LONDRINA,
  centroidesDistritos,
  criarMascaraMunicipal,
  estaEmLondrina,
  suavizarRota,
} from '../lib/geo';
import { escapeHtml } from '../lib/html';
import { pinMedalhaoSvg } from '../lib/icones';
import type { Atrativo, Regiao, Roteiro } from '../types';
import type { Mapa2DFallback } from './Mapa2DFallback';

const CENTRO_PADRAO: [number, number] = [-51.1615, -23.3185];
const ZOOM_PADRAO = 12.7;
const ZOOM_COMPACTO_LIMITE = 15.6;

const ESTILO_OPENFREEMAP = 'https://tiles.openfreemap.org/styles/positron';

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

export interface OpcoesMapa {
  container: HTMLElement;
  onSelecionarAtrativo: (atrativo: Atrativo) => void;
  isSidebarVisivelDesktop?: () => boolean;
}

interface RegistroMarker {
  marker: Marker;
  root: HTMLDivElement;
  offsetEl: HTMLDivElement;
  btn: HTMLButtonElement;
  assinatura: string;
  atrativo: Atrativo;
  prioridade: number;
}

export class MapaInterativo {
  private map: MapLibreMap | null = null;
  private fallback2d: Mapa2DFallback | null = null;
  private usandoFallback2D = false;
  private destruido = false;
  private acaoPendenteFallback: (() => void) | null = null;
  private container: HTMLElement;
  private markers = new Map<string, RegistroMarker>();
  private userMarker: Marker | null = null;
  private onSelecionarAtrativo: (atrativo: Atrativo) => void;
  private isSidebarVisivelDesktop: () => boolean;

  private styleBaseCarregado = false;
  private camadasProntas = false;
  private ferroviaCarregada = false;
  private ferroviaCarregando = false;
  private estiloVersao = 0;
  private modoOffline = false;
  private roteiroPendente: Roteiro | null = null;
  private mostrarDistritos = false;
  private mostrarFerrovia = false;
  private selecionadoId: string | null = null;
  private ultimoEstadoCompacto = true;
  private ultimosAtrativos: Atrativo[] = [];
  private ultimosVisitados: Record<string, string> = {};
  private fallbackTimer: number | undefined;
  private beforeLabelsId: string | undefined;

  constructor(opcoes: OpcoesMapa) {
    this.container = opcoes.container;
    this.onSelecionarAtrativo = opcoes.onSelecionarAtrativo;
    this.isSidebarVisivelDesktop = opcoes.isSidebarVisivelDesktop || (() => window.innerWidth >= 960);

    const forcar2D =
      typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('modo') === '2d';

    if (forcar2D) {
      this.ativarFallback2D();
      return;
    }

    try {
      this.map = new maplibregl.Map({
        container: opcoes.container,
        style: ESTILO_OPENFREEMAP,
        center: CENTRO_PADRAO,
        zoom: ZOOM_PADRAO,
        minZoom: 9.2,
        maxZoom: 18,
        maxBounds: LIMITES_LONDRINA,
        attributionControl: false,
      });
    } catch (erro) {
      console.warn('[Visite Londrina] WebGL indisponível; ativando motor cartográfico 2D:', erro);
      this.ativarFallback2D();
      return;
    }

    const map = this.map;
    map.addControl(
      new maplibregl.AttributionControl({
        compact: true,
        customAttribution: 'Lei 13.718/IPPUL',
      }),
      'bottom-right',
    );
    map.addControl(new maplibregl.NavigationControl({ showCompass: true }), 'bottom-right');
    map.addControl(new maplibregl.ScaleControl({ maxWidth: 96, unit: 'metric' }), 'bottom-left');

    // No mobile (<960px), inicia a atribuição recolhida no ícone (i) para nunca cobrir a barra de escala
    if (window.innerWidth < 960) {
      window.requestAnimationFrame(() => {
        const attrib = this.container.querySelector<HTMLElement>('.maplibregl-ctrl-attrib');
        if (attrib) {
          attrib.classList.remove('maplibregl-compact-show');
          attrib.removeAttribute('open');
        }
      });
    }

    const acionarFallbackLocal = () => {
      if (this.modoOffline || this.styleBaseCarregado || !this.map) return;
      this.modoOffline = true;
      window.clearTimeout(this.fallbackTimer);
      this.map.setStyle(ESTILO_FALLBACK_LOCAL);
    };

    // Fallback resiliente apenas se o estilo base inicial realmente não carregar
    this.fallbackTimer = window.setTimeout(() => {
      if (!this.styleBaseCarregado) acionarFallbackLocal();
    }, 6000);

    map.on('error', () => {
      if (!this.styleBaseCarregado) acionarFallbackLocal();
    });

    map.on('style.load', () => {
      this.styleBaseCarregado = true;
      this.camadasProntas = false;
      this.ferroviaCarregada = false;
      this.ferroviaCarregando = false;
      window.clearTimeout(this.fallbackTimer);
      const versao = ++this.estiloVersao;
      void this.prepararEstiloECamadas(versao);
    });

    // Hierarquia inteligente de pinos + declutter espacial ao mudar zoom ou rotação
    map.on('zoomend', () => {
      const compacto = map.getZoom() < ZOOM_COMPACTO_LIMITE;
      if (compacto !== this.ultimoEstadoCompacto) {
        this.ultimoEstadoCompacto = compacto;
        this.atualizarMarcadores(
          this.ultimosAtrativos,
          this.ultimosVisitados,
          this.roteiroPendente,
          this.selecionadoId,
        );
      } else {
        this.aplicarDeclutterEspacial();
      }
    });

    map.on('rotateend', () => {
      this.aplicarDeclutterEspacial();
    });
  }

  public destroy(): void {
    this.destruido = true;
    this.acaoPendenteFallback = null;
    window.clearTimeout(this.fallbackTimer);
    this.estiloVersao++;
    if (this.fallback2d) {
      this.fallback2d.destroy();
      this.fallback2d = null;
    }
    for (const reg of this.markers.values()) {
      reg.marker.remove();
    }
    this.markers.clear();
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
    void import('./Mapa2DFallback')
      .then(({ Mapa2DFallback }) => {
        if (this.destruido) return;
        const mapa2d = new Mapa2DFallback({
          container: this.container,
          onSelecionarAtrativo: this.onSelecionarAtrativo,
          obterPaddingCamera: (fichaAberta) => this.obterPaddingCamera(fichaAberta),
        });
        this.fallback2d = mapa2d;
        mapa2d.alternarDistritos(this.mostrarDistritos);
        mapa2d.alternarFerrovia(this.mostrarFerrovia);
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
      })
      .catch(() => {
        if (!this.destruido) this.renderizarFallbackSemWebGL();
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

  /**
   * Calcula o padding real da câmera levando em conta se a sidebar esquerda e/ou
   * a ficha direita estão visíveis, mantendo pinos e roteiros sempre centrados na área livre.
   */
  private obterPaddingCamera(fichaAberta: boolean): { top: number; bottom: number; left: number; right: number } {
    if (window.innerWidth < 960) {
      return { top: 64, bottom: 132, left: 26, right: 26 };
    }
    const left = this.isSidebarVisivelDesktop() ? 396 : 48;
    const right = fichaAberta ? 464 : 48;
    return { top: 70, bottom: 56, left, right };
  }

  /**
   * Recolore o OpenFreeMap Positron em runtime para a direção de arte "Atlas Terra Roxa"
   * com contraste litográfico reforçado e extrusão 3D sutil dos edifícios em zoom alto.
   */
  private recolorirBasemapEditorial(map: MapLibreMap): void {
    const estilo = map.getStyle();
    if (!estilo || !Array.isArray(estilo.layers)) return;

    let buildingSource: string | undefined;
    let buildingSourceLayer: string | undefined;

    for (const layer of estilo.layers) {
      const id = layer.id.toLowerCase();
      try {
        if (layer.type === 'background') {
          map.setPaintProperty(layer.id, 'background-color', '#EFE8DA');
        } else if (layer.type === 'fill') {
          if (id.includes('water')) {
            map.setPaintProperty(layer.id, 'fill-color', '#84B4CA');
          } else if (id.includes('park') || id.includes('wood') || id.includes('forest') || id.includes('grass') || id.includes('green')) {
            map.setPaintProperty(layer.id, 'fill-color', '#BFD7AF');
          } else if (id.includes('building')) {
            map.setPaintProperty(layer.id, 'fill-color', '#DFD2BC');
            if (!buildingSource && 'source' in layer && typeof layer.source === 'string') {
              buildingSource = layer.source;
              buildingSourceLayer = 'source-layer' in layer ? String(layer['source-layer'] || '') : undefined;
            }
          } else if (id.includes('landuse') || id.includes('residential') || id.includes('landcover')) {
            map.setPaintProperty(layer.id, 'fill-color', '#EAE1D2');
          }
        } else if (layer.type === 'line') {
          if (id.includes('water')) {
            map.setPaintProperty(layer.id, 'line-color', '#6699B2');
          } else if (id.includes('motorway') || id.includes('trunk')) {
            if (id.includes('casing')) map.setPaintProperty(layer.id, 'line-color', '#B07449');
            else map.setPaintProperty(layer.id, 'line-color', '#E8C5A2');
          } else if (id.includes('primary') || id.includes('secondary')) {
            if (id.includes('casing')) map.setPaintProperty(layer.id, 'line-color', '#CBBAA2');
            else map.setPaintProperty(layer.id, 'line-color', '#FFFFFF');
          } else if (id.includes('road') || id.includes('street') || id.includes('minor') || id.includes('tertiary')) {
            if (id.includes('casing')) map.setPaintProperty(layer.id, 'line-color', '#D7C9B4');
            else map.setPaintProperty(layer.id, 'line-color', '#FAF5EB');
          }
        } else if (layer.type === 'symbol') {
          if (id.includes('poi')) {
            map.setLayoutProperty(layer.id, 'visibility', 'none');
          } else if (id.includes('label') || id.includes('place') || id.includes('road') || id.includes('water')) {
            map.setPaintProperty(layer.id, 'text-color', id.includes('water') ? '#2D5C70' : '#4A3B31');
            map.setPaintProperty(layer.id, 'text-halo-color', '#F5EFE3');
            map.setPaintProperty(layer.id, 'text-halo-width', 1.45);
          }
        }
      } catch {
        // Ignora propriedades inexistentes na camada específica
      }
    }

    // Extrusão 3D editorial sutil nos edifícios em zoom urbano (>= 14.8)
    if (buildingSource && buildingSourceLayer && !map.getLayer('londrina-edificios-3d')) {
      try {
        const beforeLabels = this.encontrarPrimeiraCamadaRotulo(map);
        map.addLayer(
          {
            id: 'londrina-edificios-3d',
            type: 'fill-extrusion',
            source: buildingSource,
            'source-layer': buildingSourceLayer,
            minzoom: 14.8,
            paint: {
              'fill-extrusion-color': '#DFD2BC',
              'fill-extrusion-height': ['coalesce', ['get', 'render_height'], ['get', 'height'], 10],
              'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0],
              'fill-extrusion-opacity': 0.36,
            },
          },
          beforeLabels,
        );
      } catch {
        // Ignora caso a source vetorial não suporte extrusão
      }
    }
  }

  private encontrarPrimeiraCamadaRotulo(map: MapLibreMap): string | undefined {
    const layers = map.getStyle()?.layers || [];
    const rotulo = layers.find((l) => l.type === 'symbol');
    return rotulo?.id;
  }

  /**
   * Registra um ícone SDF vetorial nítido (canvas offscreen) para setas direcionais de roteiro,
   * 100% independente de fontes/gliphos PBF e funcional inclusive offline.
   */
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

  private async prepararEstiloECamadas(versao: number): Promise<void> {
    const map = this.map;
    if (!map || versao !== this.estiloVersao) return;

    if (!this.modoOffline) {
      this.recolorirBasemapEditorial(map);
    }

    const beforeLabels = this.encontrarPrimeiraCamadaRotulo(map);
    this.beforeLabelsId = beforeLabels;

    // 1. No modo offline, carrega áreas verdes simplificadas e águas locais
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

    // 2. Distritos oficiais (Lei 13.718) + Spotlight Municipal + Toponímia de Atlas
    try {
      const resp = await fetch('./geo/distritos.geojson');
      if (versao !== this.estiloVersao || !this.map) return;
      if (resp.ok) {
        const distritosData = await resp.json();
        if (versao !== this.estiloVersao || !this.map) return;

        const mascara = criarMascaraMunicipal(distritosData);
        const centroides = centroidesDistritos(distritosData);

        if (!map.getSource('londrina-mascara')) {
          map.addSource('londrina-mascara', { type: 'geojson', data: mascara });
          map.addLayer(
            {
              id: 'mascara-municipal',
              type: 'fill',
              source: 'londrina-mascara',
              paint: { 'fill-color': '#D7CBB6', 'fill-opacity': 0.4 },
            },
            beforeLabels,
          );
        }

        if (!map.getSource('londrina-distritos')) {
          map.addSource('londrina-distritos', { type: 'geojson', data: distritosData });
          map.addLayer(
            {
              id: 'distritos-fill',
              type: 'fill',
              source: 'londrina-distritos',
              paint: { 'fill-color': '#983622', 'fill-opacity': 0.03 },
              layout: { visibility: this.mostrarDistritos ? 'visible' : 'none' },
            },
            beforeLabels,
          );
          map.addLayer(
            {
              id: 'distritos-line',
              type: 'line',
              source: 'londrina-distritos',
              paint: {
                'line-color': '#8C3E2A',
                'line-width': ['interpolate', ['linear'], ['zoom'], 9.2, 1.3, 13, 1.7],
                'line-dasharray': [5, 3],
                'line-opacity': 0.65,
              },
              layout: { visibility: this.mostrarDistritos ? 'visible' : 'none' },
            },
            beforeLabels,
          );
        }

        if (!map.getSource('distritos-nomes') && this.temSuporteGlyphs(map)) {
          map.addSource('distritos-nomes', { type: 'geojson', data: centroides });
          map.addLayer({
            id: 'distritos-labels',
            type: 'symbol',
            source: 'distritos-nomes',
            minzoom: 9.2,
            maxzoom: 12.8,
            layout: {
              visibility: this.mostrarDistritos ? 'visible' : 'none',
              'text-field': ['get', 'nome'],
              'text-size': ['interpolate', ['linear'], ['zoom'], 9.5, 10, 12, 12],
              'text-letter-spacing': 0.18,
              'text-allow-overlap': false,
            },
            paint: {
              'text-color': '#6E3323',
              'text-halo-color': '#F5EFE3',
              'text-halo-width': 1.8,
            },
          });
        }
      }
    } catch {
      // Silencioso se GeoJSON falhar
    }

    if (versao !== this.estiloVersao || !this.map) return;

    // 3. Rota temática suavizada (Catmull-Rom) com setas direcionais discretas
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

    this.camadasProntas = true;
    if (this.mostrarFerrovia) {
      void this.carregarCamadaFerrovia();
    }
    if (this.roteiroPendente) {
      this.desenharLinhaRoteiro(this.roteiroPendente);
    }
  }

  /**
   * Lazy-load da Ferrovia Histórica (1935) somente quando o usuário ativa a camada:
   * atenua pátios de carga modernos e destaca o ramal histórico com dormentes + rótulo linear.
   */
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

      // Pátios/trechos de carga ativos em opacidade muito suave para não poluir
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

      // Ramal histórico (disused/abandoned/historic) em destaque com dormentes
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
        map.addLayer({
          id: 'ferrovia-rotulo',
          type: 'symbol',
          source: 'londrina-ferrovia',
          filter: ['!=', ['get', 'estado'], 'rail'],
          minzoom: 12.2,
          layout: {
            visibility: vis,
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
        });
      }
      this.ferroviaCarregada = true;
    } catch {
      // Silencioso
    } finally {
      this.ferroviaCarregando = false;
    }
  }

  /**
   * Separação espacial determinística em pixels de tela (declutter radial) para que
   * pinos vizinhos no Centro Histórico nunca fiquem empilhados bloqueando cliques.
   * Atua apenas no wrapper interno `.mapa-pin-offset` (jamais no `.mapa-marker-root` do MapLibre).
   */
  private aplicarDeclutterEspacial(): void {
    const map = this.map;
    if (!map || this.markers.size === 0) return;

    const lista = Array.from(this.markers.values()).sort((a, b) => {
      if (b.prioridade !== a.prioridade) return b.prioridade - a.prioridade;
      return a.atrativo.id.localeCompare(b.atrativo.id);
    });

    const zoom = map.getZoom();
    const minDist = zoom >= 14.4 ? 30 : 21;
    const colocados: Array<{ x: number; y: number }> = [];

    for (const reg of lista) {
      const p = map.project(reg.atrativo.coords);
      let ox = 0;
      let oy = 0;

      const colide = (cx: number, cy: number) =>
        colocados.some((o) => Math.hypot(o.x - cx, o.y - cy) < minDist);

      if (colide(p.x, p.y)) {
        let achou = false;
        const aneis = [minDist, minDist * 1.65, minDist * 2.25];
        for (const raio of aneis) {
          for (let k = 0; k < 12; k++) {
            const ang = (k / 12) * Math.PI * 2 - Math.PI / 2;
            const tx = Math.round(Math.cos(ang) * raio);
            const ty = Math.round(Math.sin(ang) * raio);
            if (!colide(p.x + tx, p.y + ty)) {
              ox = tx;
              oy = ty;
              achou = true;
              break;
            }
          }
          if (achou) break;
        }
      }

      colocados.push({ x: p.x + ox, y: p.y + oy });
      reg.offsetEl.style.transform = ox !== 0 || oy !== 0 ? `translate(${ox}px, ${oy}px)` : '';
    }
  }

  /**
   * Atualiza marcadores com diff inteligente por ID + declutter radial no Centro Histórico.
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
    if (!map) return;

    const compactoGlobal = map.getZoom() < ZOOM_COMPACTO_LIMITE && !roteiroAtivo;
    this.ultimoEstadoCompacto = map.getZoom() < ZOOM_COMPACTO_LIMITE;

    const ordemRoteiro = new Map<string, number>();
    if (roteiroAtivo) {
      roteiroAtivo.paradas.forEach((id, idx) => ordemRoteiro.set(id, idx + 1));
    }

    const visiveisIds = new Set(atrativosVisiveis.map((a) => a.id));

    for (const [id, reg] of this.markers.entries()) {
      if (!visiveisIds.has(id)) {
        reg.marker.remove();
        this.markers.delete(id);
      }
    }

    for (const atrativo of atrativosVisiveis) {
      const cat = CATEGORIAS_POR_ID.get(atrativo.categoria);
      const numeroRoteiro = ordemRoteiro.get(atrativo.id);
      const emRoteiro = typeof numeroRoteiro === 'number';
      const corPin = emRoteiro && roteiroAtivo ? roteiroAtivo.cor : cat?.cor || '#983622';
      const visitado = Boolean(visitados[atrativo.id]);
      const selecionado = selecionadoId === atrativo.id;
      const atenuado = Boolean(roteiroAtivo && !emRoteiro);
      const compacto = compactoGlobal && !atrativo.destaque && !selecionado && !visitado;
      const prioridade = selecionado ? 4 : emRoteiro ? 3 : atrativo.destaque ? 2 : atenuado ? 0 : 1;

      const assinatura = `${corPin}|${visitado}|${numeroRoteiro ?? ''}|${selecionado}|${atenuado}|${compacto}`;
      const existente = this.markers.get(atrativo.id);

      if (existente) {
        existente.prioridade = prioridade;
        if (existente.assinatura !== assinatura) {
          this.aplicarEstadoPin(existente.root, existente.btn, atrativo, cat?.nome || '', {
            corPin,
            visitado,
            numeroRoteiro,
            selecionado,
            atenuado,
            emRoteiro,
            compacto,
          });
          existente.assinatura = assinatura;
        }
        continue;
      }

      // Root limpo exclusivo para o transform inline do MapLibre
      const root = document.createElement('div');
      root.className = 'mapa-marker-root';

      // Wrapper interno exclusivo para declutter radial (nunca conflita com MapLibre!)
      const offsetEl = document.createElement('div');
      offsetEl.className = 'mapa-pin-offset';

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'mapa-pin-btn';
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        this.onSelecionarAtrativo(atrativo);
      });

      this.aplicarEstadoPin(root, btn, atrativo, cat?.nome || '', {
        corPin,
        visitado,
        numeroRoteiro,
        selecionado,
        atenuado,
        emRoteiro,
        compacto,
      });

      offsetEl.appendChild(btn);
      root.appendChild(offsetEl);

      const marker = new maplibregl.Marker({
        element: root,
        anchor: 'bottom',
      })
        .setLngLat(atrativo.coords)
        .addTo(map);

      this.markers.set(atrativo.id, { marker, root, offsetEl, btn, assinatura, atrativo, prioridade });
    }

    this.aplicarDeclutterEspacial();

    if (this.camadasProntas) {
      this.desenharLinhaRoteiro(roteiroAtivo);
    }
  }

  private aplicarEstadoPin(
    root: HTMLDivElement,
    btn: HTMLButtonElement,
    atrativo: Atrativo,
    catNome: string,
    opts: {
      corPin: string;
      visitado: boolean;
      numeroRoteiro?: number;
      selecionado: boolean;
      atenuado: boolean;
      emRoteiro: boolean;
      compacto: boolean;
    },
  ): void {
    root.style.zIndex = opts.selecionado
      ? '24'
      : opts.emRoteiro
        ? '18'
        : atrativo.destaque
          ? '12'
          : opts.atenuado
            ? '2'
            : '6';

    btn.className = 'mapa-pin-btn';
    if (opts.selecionado) btn.classList.add('is-selected');
    if (opts.atenuado) btn.classList.add('is-dimmed');
    if (opts.emRoteiro) btn.classList.add('is-route-stop');
    if (opts.compacto) btn.classList.add('is-compact');

    btn.setAttribute(
      'aria-label',
      `${atrativo.nomeCurto} (${catNome})${opts.visitado ? ' — carimbado no passaporte' : ''}`,
    );

    const svg = pinMedalhaoSvg(atrativo.categoria, opts.corPin, {
      visitado: opts.visitado,
      numeroRoteiro: opts.numeroRoteiro,
      destaque: atrativo.destaque,
      compacto: opts.compacto,
    });

    btn.innerHTML = `
      <span class="mapa-pin-visual">${svg}</span>
      <span class="mapa-pin-label">${escapeHtml(atrativo.nomeCurto)}</span>
    `;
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
    if (!map) return;

    const zoomAlvo = Math.max(map.getZoom(), atrativo.regiao === 'distritos-rurais' ? 12.6 : 15.1);

    map.flyTo({
      center: atrativo.coords,
      zoom: zoomAlvo,
      padding: this.obterPaddingCamera(fichaAberta),
      duration: prefereMovimentoReduzido() ? 0 : 680,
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
    if (!map) return;
    map.flyTo({
      center: regiao.centro,
      zoom: regiao.zoom,
      padding: this.obterPaddingCamera(fichaAberta),
      duration: prefereMovimentoReduzido() ? 0 : 720,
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
    if (!map) return;
    const bounds = new LngLatBounds();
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
        duration: prefereMovimentoReduzido() ? 0 : 780,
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
    if (!map) return;
    map.flyTo({
      center: CENTRO_PADRAO,
      zoom: ZOOM_PADRAO,
      padding: this.obterPaddingCamera(fichaAberta),
      duration: prefereMovimentoReduzido() ? 0 : 650,
    });
  }

  public alternarDistritos(visivel: boolean): void {
    this.mostrarDistritos = visivel;
    if (this.fallback2d) {
      this.fallback2d.alternarDistritos(visivel);
      return;
    }
    const map = this.map;
    if (!map || !this.camadasProntas) return;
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

  public centralizarUsuario(): Promise<{ coords: [number, number] | null; mensagem: string }> {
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
            this.userMarker = new maplibregl.Marker({ element: dot }).setLngLat(coords).addTo(this.map);
            this.map.flyTo({
              center: coords,
              zoom: 14.5,
              padding: this.obterPaddingCamera(false),
              duration: prefereMovimentoReduzido() ? 0 : 700,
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
