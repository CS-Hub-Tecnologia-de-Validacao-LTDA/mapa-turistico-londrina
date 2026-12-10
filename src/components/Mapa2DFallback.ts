import { ATRATIVOS_POR_ID, CATEGORIAS_POR_ID } from '../data/catalogo';
import {
  LIMITES_LONDRINA,
  centroidesDistritos,
  estaEmLondrina,
  suavizarRota,
} from '../lib/geo';
import { escapeHtml } from '../lib/html';
import { pinMedalhaoSvg } from '../lib/icones';
import type { Atrativo, Regiao, Roteiro } from '../types';

const CENTRO_PADRAO: [number, number] = [-51.1615, -23.3185];
const ZOOM_PADRAO = 12.7;
const MIN_ZOOM = 9.2;
const MAX_ZOOM = 17.5;
const ZOOM_COMPACTO_LIMITE = 15.6;
const MAX_TILES_CACHE = 140;

type PosicaoGeo = number[];

type GeometriaGeo2D =
  | { type: 'Point'; coordinates: [number, number] }
  | { type: 'LineString'; coordinates: PosicaoGeo[] }
  | { type: 'MultiLineString'; coordinates: PosicaoGeo[][] }
  | { type: 'Polygon'; coordinates: PosicaoGeo[][] }
  | { type: 'MultiPolygon'; coordinates: PosicaoGeo[][][] };

interface FeatureGeo2D {
  type: 'Feature';
  properties?: Record<string, unknown> | null;
  geometry: GeometriaGeo2D;
}

interface ColecaoGeo2D {
  type: 'FeatureCollection';
  features: FeatureGeo2D[];
}

interface RegistroMarker2D {
  root: HTMLDivElement;
  offsetEl: HTMLDivElement;
  btn: HTMLButtonElement;
  assinatura: string;
  atrativo: Atrativo;
  prioridade: number;
}

interface TileEntry {
  img: HTMLImageElement;
  loaded: boolean;
  failed: boolean;
}

interface PaddingCamera {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

export interface OpcoesMapa2D {
  container: HTMLElement;
  onSelecionarAtrativo: (atrativo: Atrativo) => void;
  obterPaddingCamera: (fichaAberta: boolean) => PaddingCamera;
}

function prefereMovimentoReduzido(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function lngLatToWorld(lng: number, lat: number, zoom: number): [number, number] {
  const worldSize = 512 * Math.pow(2, zoom);
  const x = ((lng + 180) / 360) * worldSize;
  const sinLat = Math.sin((clamp(lat, -85.05112878, 85.05112878) * Math.PI) / 180);
  const y = (0.5 - Math.log((1 + sinLat) / (1 - sinLat)) / (4 * Math.PI)) * worldSize;
  return [x, y];
}

function worldToLngLat(x: number, y: number, zoom: number): [number, number] {
  const worldSize = 512 * Math.pow(2, zoom);
  const lng = (x / worldSize) * 360 - 180;
  const n = Math.PI - (2 * Math.PI * y) / worldSize;
  const lat = (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
  return [lng, lat];
}

function clampCentro(coords: [number, number]): [number, number] {
  return [
    clamp(coords[0], LIMITES_LONDRINA[0][0], LIMITES_LONDRINA[1][0]),
    clamp(coords[1], LIMITES_LONDRINA[0][1], LIMITES_LONDRINA[1][1]),
  ];
}

/**
 * Motor cartográfico 2D interativo (Canvas + DOM + Web Mercator, zero WebGL).
 * Acionado automaticamente quando o navegador/dispositivo está com WebGL desativado,
 * mantendo tiles editoriais CARTO/OSM, camadas GeoJSON do IPPUL, os 61 pinos clicáveis
 * e os 8 roteiros com curva suavizada e setas direcionais.
 */
export class Mapa2DFallback {
  private container: HTMLElement;
  private onSelecionarAtrativo: (atrativo: Atrativo) => void;
  private obterPaddingCamera: (fichaAberta: boolean) => PaddingCamera;

  private rootEl: HTMLDivElement;
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private markersLayer: HTMLDivElement;
  private scaleEl: HTMLDivElement;
  private userDotEl: HTMLDivElement | null = null;
  private userCoords: [number, number] | null = null;

  private center: [number, number] = [...CENTRO_PADRAO];
  private zoom = ZOOM_PADRAO;
  private width = 800;
  private height = 600;
  private dpr = 1;

  private markers = new Map<string, RegistroMarker2D>();
  private ultimosAtrativos: Atrativo[] = [];
  private ultimosVisitados: Record<string, string> = {};
  private roteiroAtivo: Roteiro | null = null;
  private rotaSuaveCache: [number, number][] = [];
  private selecionadoId: string | null = null;
  private ultimoEstadoCompacto = true;

  private mostrarDistritos = false;
  private mostrarFerrovia = false;
  private geoDistritos: ColecaoGeo2D | null = null;
  private geoCentroidesDistritos: ColecaoGeo2D | null = null;
  private geoAguas: ColecaoGeo2D | null = null;
  private geoVerdes: ColecaoGeo2D | null = null;
  private geoFerrovia: ColecaoGeo2D | null = null;
  private ferroviaCarregando = false;

  private tiles = new Map<string, TileEntry>();
  private rafRender = 0;
  private rafAnim = 0;
  private destruido = false;
  private resizeObserver: ResizeObserver | null = null;

  // Controle de pan / pinça touch
  private pointers = new Map<number, { x: number; y: number }>();
  private arrastando = false;
  private ultimoDragX = 0;
  private ultimoDragY = 0;
  private pinchDistInicial = 0;
  private pinchZoomInicial = 0;

  constructor(opcoes: OpcoesMapa2D) {
    this.container = opcoes.container;
    this.onSelecionarAtrativo = opcoes.onSelecionarAtrativo;
    this.obterPaddingCamera = opcoes.obterPaddingCamera;

    this.container.innerHTML = '';

    this.rootEl = document.createElement('div');
    this.rootEl.className = 'mapa2d-root';
    this.rootEl.setAttribute('role', 'region');
    this.rootEl.setAttribute('aria-label', 'Mapa turístico interativo de Londrina em modo 2D');

    this.canvas = document.createElement('canvas');
    this.canvas.className = 'mapa2d-canvas';
    const ctx = this.canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Contexto 2D indisponível');
    }
    this.ctx = ctx;

    this.markersLayer = document.createElement('div');
    this.markersLayer.className = 'mapa2d-markers';

    // Controles de zoom + / − no canto inferior direito
    const ctrlNav = document.createElement('div');
    ctrlNav.className = 'mapa2d-ctrl-nav';
    ctrlNav.innerHTML = `
      <button type="button" class="mapa2d-ctrl-btn" data-zoom-delta="1" aria-label="Aproximar mapa" title="Aproximar">+</button>
      <button type="button" class="mapa2d-ctrl-btn" data-zoom-delta="-1" aria-label="Afastar mapa" title="Afastar">−</button>
    `;
    ctrlNav.addEventListener('click', (ev) => {
      const btn = (ev.target as HTMLElement).closest<HTMLButtonElement>('[data-zoom-delta]');
      if (!btn) return;
      ev.stopPropagation();
      const delta = Number(btn.dataset.zoomDelta || '0');
      this.animarCamera(this.center, clamp(this.zoom + delta, MIN_ZOOM, MAX_ZOOM), 220);
    });

    // Barra de escala métrica no canto inferior esquerdo
    this.scaleEl = document.createElement('div');
    this.scaleEl.className = 'mapa2d-scale';
    this.scaleEl.textContent = '1 km';

    // Atribuição + aviso discreto de modo 2D sem WebGL
    const attrib = document.createElement('div');
    attrib.className = 'mapa2d-attrib';
    attrib.innerHTML = `
      <span class="mapa2d-modo-tag" title="Seu navegador está sem WebGL ativo; exibindo mapa interativo 2D">Modo 2D</span>
      <span>Lei 13.718/IPPUL · © OpenStreetMap © CARTO</span>
    `;

    this.rootEl.append(this.canvas, this.markersLayer, ctrlNav, this.scaleEl, attrib);
    this.container.appendChild(this.rootEl);

    this.atualizarDimensoes();
    this.vincularInteracoes();
    void this.carregarCamadasBase();
    this.agendarRender();
  }

  private atualizarDimensoes(): void {
    const rect = this.rootEl.getBoundingClientRect();
    this.width = Math.max(240, Math.round(rect.width || this.container.clientWidth || 800));
    this.height = Math.max(240, Math.round(rect.height || this.container.clientHeight || 600));
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(this.width * this.dpr);
    this.canvas.height = Math.round(this.height * this.dpr);
  }

  private vincularInteracoes(): void {
    this.resizeObserver = new ResizeObserver(() => {
      if (this.destruido) return;
      this.atualizarDimensoes();
      this.agendarRender();
    });
    this.resizeObserver.observe(this.rootEl);

    this.rootEl.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerUp);
    this.rootEl.addEventListener('wheel', this.onWheel, { passive: false });
    this.rootEl.addEventListener('dblclick', this.onDblClick);
  }

  private onPointerDown = (ev: PointerEvent): void => {
    const alvo = ev.target as HTMLElement | null;
    if (alvo?.closest('.mapa-pin-btn, .mapa2d-ctrl-nav, .mapa2d-attrib')) return;
    if (ev.button !== 0 && ev.pointerType === 'mouse') return;

    this.cancelarAnimacao();
    this.pointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });

    if (this.pointers.size === 1) {
      this.arrastando = true;
      this.ultimoDragX = ev.clientX;
      this.ultimoDragY = ev.clientY;
      this.rootEl.classList.add('is-dragging');
    } else if (this.pointers.size === 2) {
      this.arrastando = false;
      const pts = [...this.pointers.values()];
      this.pinchDistInicial = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      this.pinchZoomInicial = this.zoom;
    }
  };

  private onPointerMove = (ev: PointerEvent): void => {
    if (!this.pointers.has(ev.pointerId)) return;
    this.pointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });

    if (this.pointers.size === 2 && this.pinchDistInicial > 10) {
      const pts = [...this.pointers.values()];
      const distAtual = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const novoZoom = clamp(
        this.pinchZoomInicial + Math.log2(distAtual / this.pinchDistInicial),
        MIN_ZOOM,
        MAX_ZOOM,
      );
      this.zoom = novoZoom;
      this.sincronizarEstadoCompacto();
      this.agendarRender();
      return;
    }

    if (!this.arrastando) return;
    const dx = ev.clientX - this.ultimoDragX;
    const dy = ev.clientY - this.ultimoDragY;
    this.ultimoDragX = ev.clientX;
    this.ultimoDragY = ev.clientY;

    const [cx, cy] = lngLatToWorld(this.center[0], this.center[1], this.zoom);
    this.center = clampCentro(worldToLngLat(cx - dx, cy - dy, this.zoom));
    this.agendarRender();
  };

  private onPointerUp = (ev: PointerEvent): void => {
    if (!this.pointers.has(ev.pointerId)) return;
    this.pointers.delete(ev.pointerId);
    if (this.pointers.size === 0) {
      this.arrastando = false;
      this.rootEl.classList.remove('is-dragging');
    } else if (this.pointers.size === 1) {
      const [restante] = this.pointers.values();
      this.arrastando = true;
      this.ultimoDragX = restante.x;
      this.ultimoDragY = restante.y;
    }
  };

  private onWheel = (ev: WheelEvent): void => {
    ev.preventDefault();
    this.cancelarAnimacao();
    const rect = this.rootEl.getBoundingClientRect();
    const px = ev.clientX - rect.left;
    const py = ev.clientY - rect.top;

    const delta = clamp(-ev.deltaY * 0.0022, -0.75, 0.75);
    const novoZoom = clamp(this.zoom + delta, MIN_ZOOM, MAX_ZOOM);
    if (Math.abs(novoZoom - this.zoom) < 0.001) return;

    // Mantém o ponto sob o cursor fixo durante o zoom
    const [cx, cy] = lngLatToWorld(this.center[0], this.center[1], this.zoom);
    const focoWorldX = cx + (px - this.width / 2);
    const focoWorldY = cy + (py - this.height / 2);
    const [focoLng, focoLat] = worldToLngLat(focoWorldX, focoWorldY, this.zoom);

    this.zoom = novoZoom;
    const [novoFx, novoFy] = lngLatToWorld(focoLng, focoLat, this.zoom);
    const novoCx = novoFx - (px - this.width / 2);
    const novoCy = novoFy - (py - this.height / 2);
    this.center = clampCentro(worldToLngLat(novoCx, novoCy, this.zoom));

    this.sincronizarEstadoCompacto();
    this.agendarRender();
  };

  private onDblClick = (ev: MouseEvent): void => {
    const alvo = ev.target as HTMLElement | null;
    if (alvo?.closest('.mapa-pin-btn, .mapa2d-ctrl-nav, .mapa2d-attrib')) return;
    const rect = this.rootEl.getBoundingClientRect();
    const px = ev.clientX - rect.left;
    const py = ev.clientY - rect.top;
    const [cx, cy] = lngLatToWorld(this.center[0], this.center[1], this.zoom);
    const alvoCoords = clampCentro(worldToLngLat(cx + (px - this.width / 2), cy + (py - this.height / 2), this.zoom));
    this.animarCamera(alvoCoords, clamp(this.zoom + 1.1, MIN_ZOOM, MAX_ZOOM), 260);
  };

  private async carregarCamadasBase(): Promise<void> {
    try {
      const [resDist, resAguas, resVerdes] = await Promise.all([
        fetch('./geo/distritos.geojson'),
        fetch('./geo/aguas.geojson'),
        fetch('./geo/areas-verdes.geojson'),
      ]);
      if (this.destruido) return;
      if (resDist.ok) {
        const distJson = (await resDist.json()) as Parameters<typeof centroidesDistritos>[0];
        this.geoDistritos = distJson as unknown as ColecaoGeo2D;
        this.geoCentroidesDistritos = centroidesDistritos(distJson) as unknown as ColecaoGeo2D;
      }
      if (resAguas.ok) this.geoAguas = (await resAguas.json()) as ColecaoGeo2D;
      if (resVerdes.ok) this.geoVerdes = (await resVerdes.json()) as ColecaoGeo2D;
      this.agendarRender();
    } catch {
      // Silencioso: os tiles continuam operando mesmo se algum GeoJSON falhar
    }
  }

  private async carregarFerrovia(): Promise<void> {
    if (this.geoFerrovia || this.ferroviaCarregando) return;
    this.ferroviaCarregando = true;
    try {
      const res = await fetch('./geo/ferrovia-historica.geojson');
      if (!res.ok || this.destruido) return;
      const fc = (await res.json()) as ColecaoGeo2D;
      this.geoFerrovia = {
        type: 'FeatureCollection',
        features: fc.features.filter((f) => {
          const props = (f.properties || {}) as Record<string, unknown>;
          return props.railway !== 'abandoned' && props.railway !== 'razed';
        }),
      };
      this.agendarRender();
    } catch {
      // Silencioso
    } finally {
      this.ferroviaCarregando = false;
    }
  }

  private cancelarAnimacao(): void {
    if (this.rafAnim) {
      window.cancelAnimationFrame(this.rafAnim);
      this.rafAnim = 0;
    }
  }

  private aplicarPaddingCentro(
    destino: [number, number],
    zoomDestino: number,
    fichaAberta: boolean,
  ): [number, number] {
    const pad = this.obterPaddingCamera(fichaAberta);
    const offsetX = (pad.right - pad.left) / 2;
    const offsetY = (pad.bottom - pad.top) / 2;
    const [wx, wy] = lngLatToWorld(destino[0], destino[1], zoomDestino);
    return clampCentro(worldToLngLat(wx + offsetX, wy + offsetY, zoomDestino));
  }

  private animarCamera(destino: [number, number], zoomDestino: number, duracaoMs = 520): void {
    this.cancelarAnimacao();
    const alvoCenter = clampCentro(destino);
    const alvoZoom = clamp(zoomDestino, MIN_ZOOM, MAX_ZOOM);

    if (prefereMovimentoReduzido() || duracaoMs <= 0) {
      this.center = alvoCenter;
      this.zoom = alvoZoom;
      this.sincronizarEstadoCompacto();
      this.agendarRender();
      return;
    }

    const iniLng = this.center[0];
    const iniLat = this.center[1];
    const iniZoom = this.zoom;
    const inicio = performance.now();

    const passo = (agora: number) => {
      if (this.destruido) return;
      const t = clamp((agora - inicio) / duracaoMs, 0, 1);
      const ease = 1 - Math.pow(1 - t, 3);
      this.center = [iniLng + (alvoCenter[0] - iniLng) * ease, iniLat + (alvoCenter[1] - iniLat) * ease];
      this.zoom = iniZoom + (alvoZoom - iniZoom) * ease;
      this.sincronizarEstadoCompacto();
      this.renderizar();
      if (t < 1) {
        this.rafAnim = window.requestAnimationFrame(passo);
      } else {
        this.rafAnim = 0;
      }
    };

    this.rafAnim = window.requestAnimationFrame(passo);
  }

  private sincronizarEstadoCompacto(): void {
    const compacto = this.zoom < ZOOM_COMPACTO_LIMITE;
    if (compacto !== this.ultimoEstadoCompacto) {
      this.ultimoEstadoCompacto = compacto;
      this.atualizarMarcadores(
        this.ultimosAtrativos,
        this.ultimosVisitados,
        this.roteiroAtivo,
        this.selecionadoId,
      );
    }
  }

  private agendarRender(): void {
    if (this.rafRender || this.destruido) return;
    this.rafRender = window.requestAnimationFrame(() => {
      this.rafRender = 0;
      this.renderizar();
    });
  }

  private projetar(lng: number, lat: number, cx: number, cy: number): [number, number] {
    const [wx, wy] = lngLatToWorld(lng, lat, this.zoom);
    return [wx - cx + this.width / 2, wy - cy + this.height / 2];
  }

  private obterTile(z: number, tx: number, ty: number): TileEntry {
    const key = `${z}/${tx}/${ty}`;
    const cached = this.tiles.get(key);
    if (cached) {
      // Atualiza recência no LRU
      this.tiles.delete(key);
      this.tiles.set(key, cached);
      return cached;
    }

    if (this.tiles.size >= MAX_TILES_CACHE) {
      const oldest = this.tiles.keys().next().value;
      if (oldest) this.tiles.delete(oldest);
    }

    const sub = ['a', 'b', 'c', 'd'][(tx + ty) & 3];
    const retina = this.dpr > 1.25 ? '@2x' : '';
    const img = new Image();
    img.decoding = 'async';

    const entry: TileEntry = { img, loaded: false, failed: false };
    img.onload = () => {
      entry.loaded = true;
      this.agendarRender();
    };
    img.onerror = () => {
      entry.failed = true;
    };
    img.src = `https://${sub}.basemaps.cartocdn.com/rastertiles/voyager/${z}/${tx}/${ty}${retina}.png`;
    this.tiles.set(key, entry);
    return entry;
  }

  private renderizar(): void {
    if (this.destruido) return;
    const ctx = this.ctx;
    const W = this.width;
    const H = this.height;
    const [cx, cy] = lngLatToWorld(this.center[0], this.center[1], this.zoom);

    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    // 1. Fundo papel quente Atlas Terra Roxa
    ctx.fillStyle = '#EFE8DA';
    ctx.fillRect(0, 0, W, H);

    // 2. Base vetorial local (garante mapa legível imediatamente e offline)
    if (this.geoVerdes) this.desenharPoligonos(ctx, this.geoVerdes, cx, cy, '#BFD7AF', null, 0);
    if (this.geoAguas) this.desenharAguas(ctx, this.geoAguas, cx, cy);

    // 3. Tiles raster editoriais CARTO Voyager com matiz Terra Roxa suave
    const zTile = clamp(Math.round(this.zoom + 1), 10, 18);
    const nTiles = Math.pow(2, zTile);
    const worldSize = 512 * Math.pow(2, this.zoom);
    const tilePx = worldSize / nTiles;
    const worldLeft = cx - W / 2;
    const worldTop = cy - H / 2;
    const txMin = Math.max(0, Math.floor(worldLeft / tilePx));
    const txMax = Math.min(nTiles - 1, Math.floor((cx + W / 2) / tilePx));
    const tyMin = Math.max(0, Math.floor(worldTop / tilePx));
    const tyMax = Math.min(nTiles - 1, Math.floor((cy + H / 2) / tilePx));

    ctx.save();
    if ('filter' in ctx) {
      ctx.filter = 'sepia(0.18) saturate(0.84) brightness(1.01) contrast(0.97)';
    }
    for (let tx = txMin; tx <= txMax; tx++) {
      for (let ty = tyMin; ty <= tyMax; ty++) {
        const tile = this.obterTile(zTile, tx, ty);
        if (tile.loaded && !tile.failed) {
          const dx = tx * tilePx - worldLeft;
          const dy = ty * tilePx - worldTop;
          ctx.drawImage(tile.img, dx, dy, tilePx + 0.6, tilePx + 0.6);
        }
      }
    }
    ctx.restore();

    // 4. Camada opcional de Distritos Oficiais (Lei 13.718/IPPUL)
    if (this.mostrarDistritos && this.geoDistritos) {
      this.desenharPoligonos(ctx, this.geoDistritos, cx, cy, 'rgba(152, 54, 34, 0.05)', '#8B6F52', 1.4, [6, 4]);
      if (this.geoCentroidesDistritos) {
        ctx.save();
        ctx.font = '600 11px "Instrument Sans", system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        for (const feat of this.geoCentroidesDistritos.features) {
          if (feat.geometry.type !== 'Point') continue;
          const [lng, lat] = feat.geometry.coordinates as [number, number];
          const [sx, sy] = this.projetar(lng, lat, cx, cy);
          if (sx < -60 || sx > W + 60 || sy < -30 || sy > H + 30) continue;
          const nome = String((feat.properties as Record<string, unknown>)?.nome || '').toUpperCase();
          if (!nome) continue;
          ctx.lineWidth = 3;
          ctx.strokeStyle = 'rgba(246, 241, 231, 0.92)';
          ctx.strokeText(nome, sx, sy);
          ctx.fillStyle = '#5C4332';
          ctx.fillText(nome, sx, sy);
        }
        ctx.restore();
      }
    }

    // 5. Camada opcional do Ramal Ferroviário 1935
    if (this.mostrarFerrovia && this.geoFerrovia) {
      this.desenharFerrovia(ctx, this.geoFerrovia, cx, cy);
    }

    // 6. Traçado suavizado do roteiro ativo + setas direcionais
    if (this.roteiroAtivo && this.rotaSuaveCache.length >= 2) {
      this.desenharRoteiro(ctx, this.rotaSuaveCache, this.roteiroAtivo.cor, cx, cy);
    }

    ctx.restore();

    // 7. Reposicionar marcadores DOM + declutter radial + escala
    this.posicionarMarcadores(cx, cy);
    this.atualizarEscala();
  }

  private desenharPoligonos(
    ctx: CanvasRenderingContext2D,
    fc: ColecaoGeo2D,
    cx: number,
    cy: number,
    fill: string | null,
    stroke: string | null,
    lineWidth: number,
    dash?: number[],
  ): void {
    ctx.save();
    if (dash) ctx.setLineDash(dash);
    ctx.lineWidth = lineWidth;

    const tracarAnel = (ring: PosicaoGeo[]) => {
      if (ring.length < 2) return;
      const [x0, y0] = this.projetar(ring[0][0], ring[0][1], cx, cy);
      ctx.moveTo(x0, y0);
      for (let i = 1; i < ring.length; i++) {
        const [x, y] = this.projetar(ring[i][0], ring[i][1], cx, cy);
        ctx.lineTo(x, y);
      }
      ctx.closePath();
    };

    ctx.beginPath();
    for (const f of fc.features) {
      const g = f.geometry;
      if (g.type === 'Polygon') {
        for (const ring of g.coordinates) tracarAnel(ring);
      } else if (g.type === 'MultiPolygon') {
        for (const poly of g.coordinates) {
          for (const ring of poly) tracarAnel(ring);
        }
      }
    }
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill('evenodd');
    }
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.stroke();
    }
    ctx.restore();
  }

  private desenharAguas(ctx: CanvasRenderingContext2D, fc: ColecaoGeo2D, cx: number, cy: number): void {
    ctx.save();
    ctx.fillStyle = '#84B4CA';
    ctx.strokeStyle = '#6A9DB5';
    ctx.lineWidth = 1.6;

    for (const f of fc.features) {
      const g = f.geometry;
      if (g.type === 'Polygon' || g.type === 'MultiPolygon') {
        const polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
        ctx.beginPath();
        for (const poly of polys) {
          for (const ring of poly) {
            if (ring.length < 2) continue;
            const [x0, y0] = this.projetar(ring[0][0], ring[0][1], cx, cy);
            ctx.moveTo(x0, y0);
            for (let i = 1; i < ring.length; i++) {
              const [x, y] = this.projetar(ring[i][0], ring[i][1], cx, cy);
              ctx.lineTo(x, y);
            }
            ctx.closePath();
          }
        }
        ctx.fill();
      } else if (g.type === 'LineString' || g.type === 'MultiLineString') {
        const lines = g.type === 'LineString' ? [g.coordinates] : g.coordinates;
        ctx.beginPath();
        for (const line of lines) {
          if (line.length < 2) continue;
          const [x0, y0] = this.projetar(line[0][0], line[0][1], cx, cy);
          ctx.moveTo(x0, y0);
          for (let i = 1; i < line.length; i++) {
            const [x, y] = this.projetar(line[i][0], line[i][1], cx, cy);
            ctx.lineTo(x, y);
          }
        }
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  private desenharFerrovia(ctx: CanvasRenderingContext2D, fc: ColecaoGeo2D, cx: number, cy: number): void {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const desenharLinhas = () => {
      ctx.beginPath();
      for (const f of fc.features) {
        const g = f.geometry;
        const lines =
          g.type === 'LineString' ? [g.coordinates] : g.type === 'MultiLineString' ? g.coordinates : [];
        for (const line of lines) {
          if (line.length < 2) continue;
          const [x0, y0] = this.projetar(line[0][0], line[0][1], cx, cy);
          ctx.moveTo(x0, y0);
          for (let i = 1; i < line.length; i++) {
            const [x, y] = this.projetar(line[i][0], line[i][1], cx, cy);
            ctx.lineTo(x, y);
          }
        }
      }
    };

    // Base contínua do trilho
    desenharLinhas();
    ctx.strokeStyle = 'rgba(92, 67, 50, 0.85)';
    ctx.lineWidth = 2.4;
    ctx.setLineDash([]);
    ctx.stroke();

    // Dormentes tracejados
    desenharLinhas();
    ctx.strokeStyle = '#5C4332';
    ctx.lineWidth = 5.4;
    ctx.setLineDash([1.6, 8]);
    ctx.stroke();
    ctx.restore();
  }

  private desenharRoteiro(
    ctx: CanvasRenderingContext2D,
    coords: [number, number][],
    cor: string,
    cx: number,
    cy: number,
  ): void {
    const pts = coords.map(([lng, lat]) => this.projetar(lng, lat, cx, cy));
    if (pts.length < 2) return;

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Halo marfim para leitura nítida
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.strokeStyle = 'rgba(255, 253, 248, 0.94)';
    ctx.lineWidth = 7;
    ctx.stroke();

    // Traçado tracejado na cor do roteiro
    ctx.strokeStyle = cor;
    ctx.lineWidth = 3.2;
    ctx.setLineDash([8, 6]);
    ctx.stroke();
    ctx.setLineDash([]);

    // Setas direcionais espaçadas ao longo da curva
    let distAcum = 28;
    const espaco = 64;
    ctx.fillStyle = cor;
    ctx.strokeStyle = '#FFFDF8';
    ctx.lineWidth = 1.6;
    for (let i = 1; i < pts.length; i++) {
      const [x1, y1] = pts[i - 1];
      const [x2, y2] = pts[i];
      const seg = Math.hypot(x2 - x1, y2 - y1);
      if (seg < 0.5) continue;
      const ang = Math.atan2(y2 - y1, x2 - x1);
      while (distAcum + seg >= espaco) {
        const t = (espaco - distAcum) / seg;
        const px = x1 + (x2 - x1) * t;
        const py = y1 + (y2 - y1) * t;
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(ang);
        ctx.beginPath();
        ctx.moveTo(5.5, 0);
        ctx.lineTo(-4, -4.5);
        ctx.lineTo(-1.8, 0);
        ctx.lineTo(-4, 4.5);
        ctx.closePath();
        ctx.stroke();
        ctx.fill();
        ctx.restore();
        distAcum -= espaco;
      }
      distAcum += seg;
    }
    ctx.restore();
  }

  private posicionarMarcadores(cx: number, cy: number): void {
    const itens: { reg: RegistroMarker2D; x: number; y: number; visivel: boolean }[] = [];

    for (const reg of this.markers.values()) {
      const [sx, sy] = this.projetar(reg.atrativo.coords[0], reg.atrativo.coords[1], cx, cy);
      const visivel = sx >= -48 && sx <= this.width + 48 && sy >= -48 && sy <= this.height + 64;
      if (!visivel) {
        reg.root.style.display = 'none';
      } else {
        reg.root.style.display = '';
        reg.root.style.transform = `translate(${Math.round(sx)}px, ${Math.round(sy)}px) translate(-50%, -100%)`;
      }
      itens.push({ reg, x: sx, y: sy, visivel });
    }

    // Declutter radial determinístico em pixels (mesma lógica do MapLibre)
    const ativos = itens.filter((i) => i.visivel).sort((a, b) => b.reg.prioridade - a.reg.prioridade);
    const colocados: { x: number; y: number }[] = [];
    const raioMin = this.zoom < ZOOM_COMPACTO_LIMITE ? 22 : 28;

    for (const item of ativos) {
      let ox = 0;
      let oy = 0;
      const colide = (tx: number, ty: number) =>
        colocados.some((p) => Math.hypot(p.x - tx, p.y - ty) < raioMin);

      if (colide(item.x, item.y)) {
        let encontrou = false;
        for (let anel = 1; anel <= 2 && !encontrou; anel++) {
          const r = raioMin * 0.88 * anel;
          for (let k = 0; k < 8; k++) {
            const ang = (k * Math.PI) / 4;
            const cxOff = Math.round(Math.cos(ang) * r);
            const cyOff = Math.round(Math.sin(ang) * r);
            if (!colide(item.x + cxOff, item.y + cyOff)) {
              ox = cxOff;
              oy = cyOff;
              encontrou = true;
              break;
            }
          }
        }
      }

      item.reg.offsetEl.style.transform = ox !== 0 || oy !== 0 ? `translate(${ox}px, ${oy}px)` : '';
      colocados.push({ x: item.x + ox, y: item.y + oy });
    }

    if (this.userDotEl && this.userCoords) {
      const [ux, uy] = this.projetar(this.userCoords[0], this.userCoords[1], cx, cy);
      this.userDotEl.style.transform = `translate(${Math.round(ux)}px, ${Math.round(uy)}px) translate(-50%, -50%)`;
    }
  }

  private atualizarEscala(): void {
    const metrosPorPx =
      (156543.03392 * Math.cos((this.center[1] * Math.PI) / 180)) / Math.pow(2, this.zoom + 1);
    const maxMetros = metrosPorPx * 92;
    const degraus = [50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000, 50000];
    let escolhido = degraus[0];
    for (const d of degraus) {
      if (d <= maxMetros) escolhido = d;
    }
    const larguraPx = Math.max(36, Math.round(escolhido / metrosPorPx));
    this.scaleEl.style.width = `${larguraPx}px`;
    this.scaleEl.textContent = escolhido >= 1000 ? `${escolhido / 1000} km` : `${escolhido} m`;
  }

  public atualizarMarcadores(
    atrativosVisiveis: Atrativo[],
    visitados: Record<string, string>,
    roteiroAtivo: Roteiro | null,
    selecionadoId: string | null,
  ): void {
    this.ultimosAtrativos = atrativosVisiveis;
    this.ultimosVisitados = visitados;
    this.roteiroAtivo = roteiroAtivo;
    this.selecionadoId = selecionadoId;

    // Recalcula curva suavizada do roteiro ativo
    if (roteiroAtivo) {
      const pontos: [number, number][] = [];
      for (const id of roteiroAtivo.paradas) {
        const a = ATRATIVOS_POR_ID.get(id);
        if (a) pontos.push(a.coords);
      }
      this.rotaSuaveCache = suavizarRota(pontos, 14);
    } else {
      this.rotaSuaveCache = [];
    }

    const compactoGlobal = this.zoom < ZOOM_COMPACTO_LIMITE && !roteiroAtivo;
    this.ultimoEstadoCompacto = this.zoom < ZOOM_COMPACTO_LIMITE;

    const ordemRoteiro = new Map<string, number>();
    if (roteiroAtivo) {
      roteiroAtivo.paradas.forEach((id, idx) => ordemRoteiro.set(id, idx + 1));
    }

    const visiveisIds = new Set(atrativosVisiveis.map((a) => a.id));
    for (const [id, reg] of this.markers.entries()) {
      if (!visiveisIds.has(id)) {
        reg.root.remove();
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

      const root = document.createElement('div');
      root.className = 'mapa-marker-root mapa2d-marker';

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
      this.markersLayer.appendChild(root);

      this.markers.set(atrativo.id, { root, offsetEl, btn, assinatura, atrativo, prioridade });
    }

    this.agendarRender();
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

  public voarParaAtrativo(atrativo: Atrativo, fichaAberta = true): void {
    this.selecionadoId = atrativo.id;
    const zoomAlvo = Math.max(this.zoom, atrativo.regiao === 'distritos-rurais' ? 12.6 : 15.1);
    const centroAjustado = this.aplicarPaddingCentro(atrativo.coords, zoomAlvo, fichaAberta);
    this.animarCamera(centroAjustado, zoomAlvo, 540);
  }

  public voarParaRegiao(regiao: Regiao, fichaAberta = false): void {
    const centroAjustado = this.aplicarPaddingCentro(regiao.centro, regiao.zoom, fichaAberta);
    this.animarCamera(centroAjustado, regiao.zoom, 560);
  }

  public enquadrarRoteiro(roteiro: Roteiro, fichaAberta = false): void {
    const coords: [number, number][] = [];
    for (const id of roteiro.paradas) {
      const a = ATRATIVOS_POR_ID.get(id);
      if (a) coords.push(a.coords);
    }
    if (coords.length === 0) return;

    let minLng = Infinity;
    let maxLng = -Infinity;
    let minLat = Infinity;
    let maxLat = -Infinity;
    for (const [lng, lat] of coords) {
      if (lng < minLng) minLng = lng;
      if (lng > maxLng) maxLng = lng;
      if (lat < minLat) minLat = lat;
      if (lat > maxLat) maxLat = lat;
    }

    const pad = this.obterPaddingCamera(fichaAberta);
    const dispW = Math.max(180, this.width - pad.left - pad.right - 64);
    const dispH = Math.max(180, this.height - pad.top - pad.bottom - 72);

    const [x1, y1] = lngLatToWorld(minLng, maxLat, 0);
    const [x2, y2] = lngLatToWorld(maxLng, minLat, 0);
    const spanX = Math.max(x2 - x1, 1e-6);
    const spanY = Math.max(y2 - y1, 1e-6);
    const zoomX = Math.log2(dispW / spanX);
    const zoomY = Math.log2(dispH / spanY);
    const zoomAlvo = clamp(Math.min(zoomX, zoomY), MIN_ZOOM, 15.4);

    const centroMeio: [number, number] = [(minLng + maxLng) / 2, (minLat + maxLat) / 2];
    const centroAjustado = this.aplicarPaddingCentro(centroMeio, zoomAlvo, fichaAberta);
    this.animarCamera(centroAjustado, zoomAlvo, 620);
  }

  public resetarVisao(fichaAberta = false): void {
    const centroAjustado = this.aplicarPaddingCentro(CENTRO_PADRAO, ZOOM_PADRAO, fichaAberta);
    this.animarCamera(centroAjustado, ZOOM_PADRAO, 520);
  }

  public alternarDistritos(visivel: boolean): void {
    this.mostrarDistritos = visivel;
    this.agendarRender();
  }

  public alternarFerrovia(visivel: boolean): void {
    this.mostrarFerrovia = visivel;
    if (visivel && !this.geoFerrovia) {
      void this.carregarFerrovia();
    }
    this.agendarRender();
  }

  public centralizarUsuario(): Promise<{ coords: [number, number] | null; mensagem: string }> {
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
          this.userCoords = coords;
          if (!this.userDotEl) {
            this.userDotEl = document.createElement('div');
            this.userDotEl.className = 'mapa-user-dot mapa2d-user-dot';
            this.userDotEl.title = 'Você está aqui';
            this.markersLayer.appendChild(this.userDotEl);
          }
          const centroAjustado = this.aplicarPaddingCentro(coords, 14.5, false);
          this.animarCamera(centroAjustado, 14.5, 560);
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

  public destroy(): void {
    this.destruido = true;
    this.cancelarAnimacao();
    if (this.rafRender) {
      window.cancelAnimationFrame(this.rafRender);
      this.rafRender = 0;
    }
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    this.rootEl.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerUp);
    this.rootEl.removeEventListener('wheel', this.onWheel);
    this.rootEl.removeEventListener('dblclick', this.onDblClick);
    this.markers.clear();
    this.tiles.clear();
    this.rootEl.remove();
  }
}
