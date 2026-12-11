import type { CategoriaId } from '../types';

/**
 * Gerador síncrono de sprites HiDPI (2x) em Canvas 2D para camadas nativas GPU do MapLibre GL.
 * - Reproduz 100% os 7 ícones autorais de Londrina, medalhões, pontos compactos 14x14 e clusters Terra Roxa.
 * - Assa a sombra suave (drop-shadow) UMA ÚNICA VEZ no bitmap em vez de calcular CSS filter a 60fps.
 * - Funciona 100% offline sem depender de glyphs PBF externos (números de roteiro e contagens de cluster).
 */

const PATHS_ICONE: Record<CategoriaId, string> = {
  patrimonio:
    'M3.5 18.5h17M4.5 18.5v-5.6c0-2.6 1.1-4.1 2.5-4.1s2.5 1.5 2.5 4.1v5.6M9.5 18.5v-6.4c0-2.7 1.1-4.3 2.5-4.3s2.5 1.6 2.5 4.3v6.4M14.5 18.5v-5.6c0-2.6 1.1-4.1 2.5-4.1s2.5 1.5 2.5 4.1v5.6',
  natureza:
    'M12 4.5v10.5M6.5 9.5c1.8-2.2 3.6-3.2 5.5-3.2s3.7 1 5.5 3.2M8 12.2c1.4-1.2 2.7-1.7 4-1.7s2.6.5 4 1.7M4.5 17.5c2.2 1.1 4.8 1.1 7.5 0 2.7-1.1 5.3-1.1 7.5 0M7 20c1.8.7 3.5.7 5 0 1.5-.7 3.2-.7 5 0',
  cultura: 'M5 17.5h14M6.5 17.5a5.5 5.5 0 0 1 11 0M9 17.5a3 3 0 0 1 6 0M12 5.2v2.2M7.2 7.2l1.4 1.6M16.8 7.2l-1.4 1.6',
  sabores:
    'M5.5 11h9v4.2a4.3 4.3 0 0 1-4.3 4.3h-.4a4.3 4.3 0 0 1-4.3-4.3V11zM14.5 12h1.9a2.1 2.1 0 0 1 0 4.2h-1.9M8.5 8c0-1.1.9-1.6.9-2.8M11.7 8c0-1.1.9-1.6.9-2.8',
  boemia: 'M7 5.5h10l-1.4 6.2a3.7 3.7 0 0 1-3.6 2.9 3.7 3.7 0 0 1-3.6-2.9L7 5.5zM12 14.6V19.5M8.8 19.5h6.4M7.7 8.8h8.6',
  lazer: 'M6 16l4-6.5h5l3 6.5M10 9.5l2 6.5H6M12 16l3-6.5M10 9.5L9.2 7.2M7.8 7.2h2.8M15 9.5l-.6-2.3h2.4',
  rural:
    'M12 4.5v2.8M10.7 5.8h2.6M7.5 12L12 8.2l4.5 3.8v6.5h-9V12zM10.8 18.5v-3.2h2.4v3.2M3.5 18.5c2.8-1 5.5-1.2 8.5 0s5.7 1 8.5 0',
};

const TEARDROP_PATH = 'M18 39.5L12.6 31.2A14.2 14.2 0 1 1 23.4 31.2L18 39.5Z';

let pathCache: Record<string, Path2D> | null = null;
function obterPath2D(chave: string, d: string): Path2D {
  if (!pathCache) pathCache = {};
  if (!pathCache[chave]) pathCache[chave] = new Path2D(d);
  return pathCache[chave];
}

export interface SpriteBitmap {
  width: number;
  height: number;
  data: Uint8Array;
}

function extrairBitmap(canvas: HTMLCanvasElement): SpriteBitmap {
  const ctx = canvas.getContext('2d');
  if (!ctx) return { width: 1, height: 1, data: new Uint8Array(4) };
  const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
  return { width: img.width, height: img.height, data: new Uint8Array(img.data.buffer) };
}

/**
 * Gera sprite HiDPI (pixelRatio=2) do Pino Medalhão Cartográfico (32x37 CSS px + margem de sombra).
 */
export function criarSpriteMedalhao(opts: {
  categoria: CategoriaId;
  cor: string;
  visitado: boolean;
  destaque: boolean;
  numeroRoteiro?: number;
  selecionado?: boolean;
}): SpriteBitmap {
  const pr = 2;
  const padX = 6;
  const padTop = 5;
  const padBottom = 6;
  const cssW = 36 + padX * 2;
  const cssH = 42 + padTop + padBottom;

  const canvas = document.createElement('canvas');
  canvas.width = cssW * pr;
  canvas.height = cssH * pr;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(pr, pr);
  ctx.translate(padX, padTop);

  const anel = opts.selecionado ? '#FFFDF8' : opts.visitado ? '#D89620' : opts.destaque ? '#F6F1E7' : '#FFFDF8';

  // Sombra assada 1x no sprite (zero custo de blur a 60fps!)
  ctx.save();
  ctx.shadowColor = opts.selecionado ? 'rgba(24, 15, 10, 0.45)' : 'rgba(36, 25, 20, 0.32)';
  ctx.shadowBlur = opts.selecionado ? 7 : 4.5;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 2.2;
  const gota = obterPath2D('teardrop', TEARDROP_PATH);
  ctx.fillStyle = opts.cor;
  ctx.fill(gota);
  ctx.restore();

  ctx.strokeStyle = anel;
  ctx.lineWidth = opts.selecionado ? 3 : 2.35;
  ctx.lineJoin = 'round';
  ctx.stroke(gota);

  if (opts.destaque && !opts.visitado) {
    ctx.beginPath();
    ctx.arc(18, 17.2, 11.2, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255, 253, 248, 0.48)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  if (typeof opts.numeroRoteiro === 'number') {
    ctx.fillStyle = '#FFFDF8';
    ctx.font = '700 13.5px "IBM Plex Mono", ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(opts.numeroRoteiro), 18, 17.5);
  } else {
    ctx.save();
    ctx.translate(8.5, 7.5);
    ctx.scale(0.8, 0.8);
    ctx.strokeStyle = '#FFFDF8';
    ctx.lineWidth = 1.95;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (opts.categoria === 'lazer') {
      ctx.beginPath();
      ctx.arc(6, 16, 3.2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(18, 16, 3.2, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.stroke(obterPath2D(`cat:${opts.categoria}`, PATHS_ICONE[opts.categoria]));
    ctx.restore();
  }

  if (opts.visitado) {
    ctx.beginPath();
    ctx.arc(29.5, 7.5, 6, 0, Math.PI * 2);
    ctx.fillStyle = '#D89620';
    ctx.fill();
    ctx.strokeStyle = '#FFFDF8';
    ctx.lineWidth = 1.8;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(26.9, 7.5);
    ctx.lineTo(28.6, 9.2);
    ctx.lineTo(32.0, 5.7);
    ctx.strokeStyle = '#FFFDF8';
    ctx.lineWidth = 1.9;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke();
  }

  return extrairBitmap(canvas);
}

/**
 * Gera sprite HiDPI (pixelRatio=2) do ponto cartográfico sólido 14x14 (com sombra assada).
 */
export function criarSpritePontoCompacto(cor: string, visitado: boolean): SpriteBitmap {
  const pr = 2;
  const cssSize = 22;
  const canvas = document.createElement('canvas');
  canvas.width = cssSize * pr;
  canvas.height = cssSize * pr;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(pr, pr);

  const cx = cssSize / 2;
  const cy = cssSize / 2;

  ctx.save();
  ctx.shadowColor = 'rgba(24, 15, 10, 0.34)';
  ctx.shadowBlur = 3.5;
  ctx.shadowOffsetY = 1.4;
  ctx.beginPath();
  ctx.arc(cx, cy, 5.2, 0, Math.PI * 2);
  ctx.fillStyle = cor;
  ctx.fill();
  ctx.restore();

  ctx.beginPath();
  ctx.arc(cx, cy, 5.2, 0, Math.PI * 2);
  ctx.strokeStyle = visitado ? '#D89620' : '#FFFDF8';
  ctx.lineWidth = 1.7;
  ctx.stroke();

  if (visitado) {
    ctx.beginPath();
    ctx.moveTo(cx - 2.3, cy + 0.1);
    ctx.lineTo(cx - 0.7, cy + 1.7);
    ctx.lineTo(cx + 2.5, cy - 1.7);
    ctx.strokeStyle = '#FFFDF8';
    ctx.lineWidth = 1.65;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke();
  }

  return extrairBitmap(canvas);
}

/**
 * Gera sprite HiDPI (pixelRatio=2) do badge de cluster Atlas Terra Roxa (100% independente de PBF glyphs).
 */
export function criarSpriteCluster(count: number): SpriteBitmap {
  const pr = 2;
  const grande = count >= 10;
  const diam = grande ? 40 : 34;
  const pad = 7;
  const cssSize = diam + pad * 2;

  const canvas = document.createElement('canvas');
  canvas.width = cssSize * pr;
  canvas.height = cssSize * pr;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(pr, pr);

  const cx = cssSize / 2;
  const cy = cssSize / 2;
  const r = diam / 2 - 1.2;

  ctx.save();
  ctx.shadowColor = 'rgba(24, 15, 10, 0.38)';
  ctx.shadowBlur = 6;
  ctx.shadowOffsetY = 2.4;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = grande ? '#722616' : '#983622';
  ctx.fill();
  ctx.restore();

  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.strokeStyle = '#FFFDF8';
  ctx.lineWidth = 2.2;
  ctx.stroke();

  // Segundo filete pontilhado, como os carimbos das duas capas.
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r - 3, 0, Math.PI * 2);
  ctx.lineWidth = 0.85;
  ctx.strokeStyle = '#fcd391';
  ctx.setLineDash([1.4, 2.6]);
  ctx.stroke();
  ctx.restore();
  ctx.fillStyle = '#FFFDF8';
  ctx.font = `700 ${grande ? 13.5 : 12.5}px "IBM Plex Mono", ui-monospace, monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(count), cx, cy + 0.5);

  return extrairBitmap(canvas);
}
