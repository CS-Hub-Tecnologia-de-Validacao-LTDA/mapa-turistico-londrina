import type { Atrativo, CategoriaId } from '../types';
import { formatarCoordsDms } from './geo';
import { escapeHtml } from './html';

/**
 * Identidade gráfica autoral de Londrina (v3):
 * - Marca: 3 arcos parabólicos perfeitamente simétricos (Vilanova Artigas) sobre o espelho d'água do Lago Igapó
 * - Ícones de categoria: grid 24x24, stroke 1.65 uniforme, legíveis em 13px
 * - Ícones de UI: 100% SVG (zero Unicode slop ✦ ★ ◎ ⌖ ✕ → ↗)
 * - Carimbos de passaporte: 7 geometrias distintas, margens ajustadas e anel curvo <textPath>
 * - Vinhetas litográficas: topografia única por local e quebra segura de títulos longos
 */

export function marcaLondrinaSvg(size = 30): string {
  return `<svg width="${size}" height="${size}" viewBox="0 0 36 36" aria-hidden="true">
    <rect x="1" y="1" width="34" height="34" rx="9" fill="#983622"/>
    <rect x="3.5" y="3.5" width="29" height="29" rx="6.5" fill="none" stroke="#F6F1E7" stroke-opacity="0.28" stroke-width="1"/>
    <!-- Três arcos parabólicos perfeitamente simétricos e modulares (Artigas / Museu de Arte) -->
    <path d="M7.2 22.2V16C7.2 12.4 8.9 10.6 10.8 10.6C12.7 10.6 14.4 12.4 14.4 16V22.2" fill="none" stroke="#FFFDF8" stroke-width="1.75" stroke-linecap="round"/>
    <path d="M14.4 22.2V14.8C14.4 11.2 16.1 9.4 18 9.4C19.9 9.4 21.6 11.2 21.6 14.8V22.2" fill="none" stroke="#FFFDF8" stroke-width="1.85" stroke-linecap="round"/>
    <path d="M21.6 22.2V16C21.6 12.4 23.3 10.6 25.2 10.6C27.1 10.6 28.8 12.4 28.8 16V22.2" fill="none" stroke="#FFFDF8" stroke-width="1.75" stroke-linecap="round"/>
    <!-- Espelho d'água do Lago Igapó -->
    <path d="M7.2 25H28.8" stroke="#E5B95C" stroke-width="1.65" stroke-linecap="round"/>
    <path d="M11.4 28H24.6" stroke="#F6F1E7" stroke-opacity="0.72" stroke-width="1.35" stroke-linecap="round"/>
  </svg>`;
}

export type UiIconNome =
  | 'close'
  | 'gps'
  | 'layers'
  | 'compass'
  | 'passport'
  | 'share'
  | 'copy'
  | 'route'
  | 'search'
  | 'check'
  | 'external'
  | 'back'
  | 'forward'
  | 'arrowRight'
  | 'clock'
  | 'ticket'
  | 'rain'
  | 'kids'
  | 'sunset'
  | 'free'
  | 'moon'
  | 'sun'
  | 'qr'
  | 'list'
  | 'pin'
  | 'camera'
  | 'utensils'
  | 'satellite';

const UI_PATHS: Record<UiIconNome, string> = {
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  gps: '<circle cx="12" cy="12" r="3.5"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3"/><circle cx="12" cy="12" r="7.5" stroke-opacity="0.45"/>',
  layers: '<path d="M12 3.5L3.5 8 12 12.5 20.5 8 12 3.5zM3.5 12.2L12 16.7l8.5-4.5M3.5 16.3L12 20.8l8.5-4.5"/>',
  compass: '<circle cx="12" cy="12" r="8.5"/><path d="M15.2 8.8l-2 5.4-4.4 1 2-5.4 4.4-1z"/>',
  passport: '<rect x="5" y="3.5" width="14" height="17" rx="2"/><circle cx="12" cy="10.5" r="3"/><path d="M8.5 16.5h7"/>',
  share: '<circle cx="17.5" cy="5.5" r="2.2"/><circle cx="6.5" cy="12" r="2.2"/><circle cx="17.5" cy="18.5" r="2.2"/><path d="M8.5 10.9l7-4.2M8.5 13.1l7 4.2"/>',
  copy: '<rect x="9" y="9" width="10.5" height="10.5" rx="2"/><path d="M5.5 15H5a1.5 1.5 0 0 1-1.5-1.5V5A1.5 1.5 0 0 1 5 3.5h8.5A1.5 1.5 0 0 1 15 5v.5"/>',
  route: '<circle cx="6" cy="18" r="2.5"/><circle cx="18" cy="6" r="2.5"/><path d="M6 15.5V12a4 4 0 0 1 4-4h4a4 4 0 0 0 4-4"/>',
  search: '<circle cx="10.8" cy="10.8" r="6.3"/><path d="M15.6 15.6L20 20"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  external: '<path d="M14 4.5h5.5V10M19.5 4.5L11 13M16.5 13.5v4a2 2 0 0 1-2 2h-8a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h4"/>',
  back: '<path d="M15 5.5L8.5 12 15 18.5"/>',
  forward: '<path d="M9 5.5L15.5 12 9 18.5"/>',
  arrowRight: '<path d="M5 12h14M13.5 6.5L19 12l-5.5 5.5"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5v4.8l3.2 1.8"/>',
  ticket: '<path d="M4 8.5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v1.8a1.7 1.7 0 0 0 0 3.4v1.8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-1.8a1.7 1.7 0 0 0 0-3.4V8.5zM10 7v10"/>',
  rain: '<path d="M7 15.5h10a3.5 3.5 0 0 0 .5-7A5 5 0 0 0 7.7 7.2 3.8 3.8 0 0 0 7 15.5zM9 18.5l-1 2M13 18.5l-1 2M17 18.5l-1 2"/>',
  kids: '<circle cx="12" cy="7" r="2.5"/><path d="M7.5 13c1.2-1.8 7.8-1.8 9 0M10 13.5v6M14 13.5v6"/>',
  sunset: '<path d="M3.5 16.5h17M6 19.5h12M7.5 16.5a4.5 4.5 0 0 1 9 0M12 6.5v2.2M6.2 9.2l1.6 1.6M17.8 9.2l-1.6 1.6"/>',
  free: '<circle cx="12" cy="12" r="8.5"/><path d="M8.8 12.2l2.1 2.2 4.5-4.8"/>',
  moon: '<path d="M19 14.5A7.2 7.2 0 0 1 9.5 5a7.5 7.5 0 1 0 9.5 9.5z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 3.5v2M12 18.5v2M3.5 12h2M18.5 12h2M6 6l1.4 1.4M16.6 16.6L18 18M18 6l-1.4 1.4M7.4 16.6L6 18"/>',
  qr: '<rect x="4" y="4" width="6" height="6" rx="1"/><rect x="14" y="4" width="6" height="6" rx="1"/><rect x="4" y="14" width="6" height="6" rx="1"/><path d="M14 14h2.5v2.5H14zM18.5 14H20v6h-6v-1.5"/>',
  list: '<path d="M4.5 7h15M4.5 12h15M4.5 17h10"/>',
  pin: '<path d="M12 20.5s6-5.6 6-10.5a6 6 0 1 0-12 0c0 4.9 6 10.5 6 10.5z"/><circle cx="12" cy="10" r="2.2"/>',
  camera: '<path d="M4 8.5A2 2 0 0 1 6 6.5h2.2l1.3-2h5l1.3 2H18a2 2 0 0 1 2 2v8.5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8.5z"/><circle cx="12" cy="12.8" r="3.2"/>',
  utensils: '<path d="M6.5 4v6.5a2.5 2.5 0 0 0 5 0V4M9 4v16M16 4v7.5a2 2 0 0 0 2 2h.5V20M18.5 4v9.5"/>',
  satellite: '<path d="M9.5 11.5L12.5 8.5L15.5 11.5L12.5 14.5Z"/><path d="M4.5 6.5L7.5 3.5L10.5 6.5L7.5 9.5Z"/><path d="M14.5 16.5L17.5 13.5L20.5 16.5L17.5 19.5Z"/><path d="M9 8L11 10M14 13L16 15"/><path d="M4.5 15.5a4 4 0 0 1 4 4M4.5 18.5a1 1 0 0 1 1 1"/>',
};

export function uiIconSvg(nome: UiIconNome, size = 16): string {
  return `<svg class="ui-icon" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${UI_PATHS[nome]}</svg>`;
}

/**
 * 7 ícones autorais de Londrina (grid 24x24, stroke 1.65 uniforme):
 * - patrimonio: 3 arcos parabólicos idênticos de 5px (Museu de Arte / Vilanova Artigas)
 * - natureza: copa de araucária/peroba refletida sobre o Lago Igapó
 * - cultura: arcos sonoros da Concha Acústica
 * - sabores: xícara geométrica + vapor do café do Norte do Paraná
 * - boemia: taça tulipa de chope artesanal e vida noturna
 * - lazer: bicicleta minimalista limpa (ciclovias da orla do Igapó e Zerão)
 * - rural: capela de madeira pioneira (Heimtal) sobre colina
 */
const PATHS_CATEGORIA: Record<CategoriaId, string> = {
  patrimonio:
    '<path d="M3.5 18.5h17M4.5 18.5v-5.6c0-2.6 1.1-4.1 2.5-4.1s2.5 1.5 2.5 4.1v5.6M9.5 18.5v-6.4c0-2.7 1.1-4.3 2.5-4.3s2.5 1.6 2.5 4.3v6.4M14.5 18.5v-5.6c0-2.6 1.1-4.1 2.5-4.1s2.5 1.5 2.5 4.1v5.6"/>',
  natureza:
    '<path d="M12 4.5v10.5M6.5 9.5c1.8-2.2 3.6-3.2 5.5-3.2s3.7 1 5.5 3.2M8 12.2c1.4-1.2 2.7-1.7 4-1.7s2.6.5 4 1.7M4.5 17.5c2.2 1.1 4.8 1.1 7.5 0 2.7-1.1 5.3-1.1 7.5 0M7 20c1.8.7 3.5.7 5 0 1.5-.7 3.2-.7 5 0"/>',
  cultura:
    '<path d="M5 17.5h14M6.5 17.5a5.5 5.5 0 0 1 11 0M9 17.5a3 3 0 0 1 6 0M12 5.2v2.2M7.2 7.2l1.4 1.6M16.8 7.2l-1.4 1.6"/>',
  sabores:
    '<path d="M5.5 11h9v4.2a4.3 4.3 0 0 1-4.3 4.3h-.4a4.3 4.3 0 0 1-4.3-4.3V11zM14.5 12h1.9a2.1 2.1 0 0 1 0 4.2h-1.9M8.5 8c0-1.1.9-1.6.9-2.8M11.7 8c0-1.1.9-1.6.9-2.8"/>',
  boemia:
    '<path d="M7 5.5h10l-1.4 6.2a3.7 3.7 0 0 1-3.6 2.9 3.7 3.7 0 0 1-3.6-2.9L7 5.5zM12 14.6V19.5M8.8 19.5h6.4M7.7 8.8h8.6"/>',
  lazer:
    '<circle cx="6" cy="16" r="3.2"/><circle cx="18" cy="16" r="3.2"/><path d="M6 16l4-6.5h5l3 6.5M10 9.5l2 6.5H6M12 16l3-6.5M10 9.5L9.2 7.2M7.8 7.2h2.8M15 9.5l-.6-2.3h2.4"/>',
  rural:
    '<path d="M12 4.5v2.8M10.7 5.8h2.6M7.5 12L12 8.2l4.5 3.8v6.5h-9V12zM10.8 18.5v-3.2h2.4v3.2M3.5 18.5c2.8-1 5.5-1.2 8.5 0s5.7 1 8.5 0"/>',
};

export function iconeCategoriaSvg(cat: CategoriaId, size = 17): string {
  return `<svg class="cat-icon" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${PATHS_CATEGORIA[cat]}</svg>`;
}

/**
 * Pino Medalhão Cartográfico (enxuto 32x37 e compacto 14x14 para manter o Centro Histórico respirável).
 */
export function pinMedalhaoSvg(
  cat: CategoriaId,
  cor: string,
  opts: { visitado?: boolean; numeroRoteiro?: number; destaque?: boolean; compacto?: boolean } = {},
): string {
  const { visitado = false, numeroRoteiro, destaque = false, compacto = false } = opts;

  if (compacto && typeof numeroRoteiro !== 'number') {
    const borda = visitado ? '#D89620' : '#FFFDF8';
    return `<svg class="pin-svg pin-svg-compact" width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
      <circle cx="7" cy="7" r="4.8" fill="${cor}" stroke="${borda}" stroke-width="1.6"/>
      ${visitado ? '<path d="M4.8 7.1l1.5 1.5 3-3.1" fill="none" stroke="#FFFDF8" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>' : ''}
    </svg>`;
  }

  const anelExterno = visitado ? '#D89620' : destaque ? '#F6F1E7' : '#FFFDF8';
  const badgeVisitado = visitado
    ? `<circle cx="29.5" cy="7.5" r="6" fill="#D89620" stroke="#FFFDF8" stroke-width="1.8"/><path d="M26.9 7.5l1.7 1.7 3.4-3.5" fill="none" stroke="#FFFDF8" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>`
    : '';

  const centro =
    typeof numeroRoteiro === 'number'
      ? `<text x="18" y="21.5" text-anchor="middle" font-family="'IBM Plex Mono', monospace" font-size="13.5" font-weight="700" fill="#FFFDF8">${numeroRoteiro}</text>`
      : `<g transform="translate(8.5, 7.5) scale(0.8)" color="#FFFDF8" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${PATHS_CATEGORIA[cat]}</g>`;

  return `<svg class="pin-svg" width="32" height="37" viewBox="0 0 36 42" aria-hidden="true">
    <path d="M18 39.5L12.6 31.2A14.2 14.2 0 1 1 23.4 31.2L18 39.5Z" fill="${cor}" stroke="${anelExterno}" stroke-width="2.4"/>
    ${destaque && !visitado ? '<circle cx="18" cy="17.2" r="11.2" fill="none" stroke="#FFFDF8" stroke-opacity="0.45" stroke-width="1"/>' : ''}
    ${centro}
    ${badgeVisitado}
  </svg>`;
}

export function hashSimples(str: string): number {
  let h = 0;
  for (let i = 0; i < str.length; i++) {
    h = (h * 31 + str.charCodeAt(i)) | 0;
  }
  return Math.abs(h);
}

function quebrarDuasLinhas(titulo: string, maxPorLinha = 13): [string, string] {
  const limpo = titulo.trim();
  if (limpo.length <= maxPorLinha) return [limpo, ''];
  const palavras = limpo.split(/\s+/);
  let l1 = '';
  let l2 = '';
  for (const p of palavras) {
    if (!l1 || (l1.length + 1 + p.length <= maxPorLinha && !l2)) {
      l1 = l1 ? `${l1} ${p}` : p;
    } else {
      l2 = l2 ? `${l2} ${p}` : p;
    }
  }
  if (l2.length > maxPorLinha + 2) {
    l2 = `${l2.slice(0, maxPorLinha + 1)}…`;
  }
  return [l1, l2];
}

function formatarDataCarimbo(dataIso: string): string {
  const meses = ['JAN', 'FEV', 'MAR', 'ABR', 'MAI', 'JUN', 'JUL', 'AGO', 'SET', 'OUT', 'NOV', 'DEZ'];
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dataIso);
  if (!m) return 'LONDRINA · PR';
  const mes = meses[Number(m[2]) - 1] || m[2];
  return `${m[3]} ${mes} ${m[1]}`;
}

/**
 * 7 geometrias distintas de carimbo de tinta por categoria, com margens calibradas e anel curvo.
 */
export function seloCarimboSvg(
  id: string,
  cat: CategoriaId,
  cor: string,
  tituloCurto: string,
  dataIso: string,
): string {
  const h = hashSimples(id);
  const angulo = (h % 11) - 5;
  const compacto = cat === 'rural' || cat === 'natureza';
  const [linha1, linha2] = quebrarDuasLinhas(tituloCurto.toUpperCase(), compacto ? 11 : 13);
  const fontSize = compacto ? 7.6 : 8.4;
  const dataFmt = formatarDataCarimbo(dataIso);
  const t1 = escapeHtml(linha1);
  const t2 = escapeHtml(linha2);
  const dt = escapeHtml(dataFmt);
  const arcId = `arc-${h}`;

  let moldura = '';
  let anelCurvo = '';
  if (cat === 'patrimonio') {
    moldura = `
      <polygon points="16,10 104,10 112,18 112,102 104,110 16,110 8,102 8,18" fill="${cor}0E" stroke="${cor}" stroke-width="2.4"/>
      <polygon points="20,15 100,15 106,21 106,99 100,105 20,105 14,99 14,21" fill="none" stroke="${cor}" stroke-width="1" stroke-dasharray="3 2"/>
    `;
  } else if (cat === 'natureza') {
    moldura = `
      <ellipse cx="60" cy="60" rx="53" ry="47" fill="${cor}0E" stroke="${cor}" stroke-width="2.5"/>
      <ellipse cx="60" cy="60" rx="46" ry="40" fill="none" stroke="${cor}" stroke-width="1.1"/>
    `;
  } else if (cat === 'sabores') {
    moldura = `
      <rect x="10" y="12" width="100" height="96" rx="4" fill="${cor}0E" stroke="${cor}" stroke-width="2.4" stroke-dasharray="4 3"/>
      <rect x="16" y="18" width="88" height="84" rx="2" fill="none" stroke="${cor}" stroke-width="1.2"/>
    `;
  } else if (cat === 'boemia') {
    moldura = `
      <polygon points="60,8 110,36 102,94 60,112 18,94 10,36" fill="${cor}0E" stroke="${cor}" stroke-width="2.4"/>
      <polygon points="60,15 103,40 96,89 60,105 24,89 17,40" fill="none" stroke="${cor}" stroke-width="1" stroke-dasharray="3 2"/>
    `;
  } else if (cat === 'lazer') {
    moldura = `
      <rect x="13" y="13" width="94" height="94" rx="22" fill="${cor}0E" stroke="${cor}" stroke-width="2.4"/>
      <rect x="19" y="19" width="82" height="82" rx="17" fill="none" stroke="${cor}" stroke-width="1.1" stroke-dasharray="5 2.5"/>
    `;
  } else if (cat === 'rural') {
    moldura = `
      <polygon points="60,7 107,33 107,87 60,113 13,87 13,33" fill="${cor}0E" stroke="${cor}" stroke-width="2.4"/>
      <polygon points="60,14 101,37 101,83 60,106 19,83 19,37" fill="none" stroke="${cor}" stroke-width="1"/>
    `;
  } else {
    moldura = `
      <defs>
        <path id="${arcId}" d="M 22,56 A 38,38 0 0,1 98,56"/>
      </defs>
      <circle cx="60" cy="60" r="52" fill="${cor}0E" stroke="${cor}" stroke-width="2.5"/>
      <circle cx="60" cy="60" r="45" fill="none" stroke="${cor}" stroke-width="1.1" stroke-dasharray="4 2.5"/>
    `;
    anelCurvo = `<text font-family="'IBM Plex Mono', monospace" font-size="6.4" font-weight="600" letter-spacing="1.6" fill="${cor}" fill-opacity="0.82"><textPath href="#${arcId}" startOffset="50%" text-anchor="middle">LONDRINA · PARANÁ</textPath></text>`;
  }

  return `<svg viewBox="0 0 120 120" class="carimbo-svg" style="transform: rotate(${angulo}deg)" aria-hidden="true">
    ${moldura}
    ${anelCurvo}
    <g transform="translate(46, 25) scale(1.12)" color="${cor}" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">${PATHS_CATEGORIA[cat]}</g>
    <text x="60" y="${t2 ? '69' : '74'}" text-anchor="middle" font-family="'Plus Jakarta Sans', system-ui, sans-serif" font-size="${fontSize}" font-weight="800" fill="${cor}">${t1}</text>
    ${t2 ? `<text x="60" y="79" text-anchor="middle" font-family="'Plus Jakarta Sans', system-ui, sans-serif" font-size="${fontSize}" font-weight="800" fill="${cor}">${t2}</text>` : ''}
    <line x1="34" y1="86" x2="86" y2="86" stroke="${cor}" stroke-opacity="0.45" stroke-width="1"/>
    <text x="60" y="96" text-anchor="middle" font-family="'IBM Plex Mono', monospace" font-size="7" font-weight="600" fill="${cor}">${dt}</text>
  </svg>`;
}

/**
 * Prancha litográfica editorial única para cada local sem fotografia,
 * com topografia variada por hash e quebra segura para nomes longos.
 */
export function vinhetaCartograficaSvg(atrativo: Atrativo, cor: string, categoriaNome: string): string {
  const h = hashSimples(atrativo.id);
  const anoMatch = /\d{4}/.exec(atrativo.anoMarco);
  const anoDestaque = anoMatch ? anoMatch[0] : 'LONDRINA';
  const dms = escapeHtml(formatarCoordsDms(atrativo.coords));
  const catLabel = escapeHtml(categoriaNome.toUpperCase());

  // Quebra inteligente sem jamais vazar para fora da moldura x=158..596
  const [t1Raw, t2Raw] = quebrarDuasLinhas(atrativo.nomeCurto, 21);
  const t1 = escapeHtml(t1Raw);
  const t2 = escapeHtml(t2Raw);
  const tamTitulo = t2 ? (Math.max(t1Raw.length, t2Raw.length) > 19 ? 24 : 26) : t1Raw.length > 17 ? 26 : 30;

  // Variação topográfica determinística por atrativo
  const cxAnel = 470 + (h % 95);
  const cyAnel = 85 + ((h >> 3) % 75);
  const dy1 = ((h >> 5) % 44) - 22;
  const dy2 = ((h >> 7) % 36) - 18;
  const cota = 540 + (h % 115);

  return `<svg class="vinheta-svg" viewBox="0 0 640 340" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <rect width="640" height="340" fill="#F4ECE0"/>
    <rect width="640" height="340" fill="${cor}" fill-opacity="0.08"/>
    <!-- Curvas de nível topográficas únicas para este ponto -->
    <g fill="none" stroke="${cor}" stroke-opacity="0.15" stroke-width="1.2">
      <path d="M-20 ${255 + dy1} C110 ${205 + dy2}, 220 ${290 - dy1}, 360 ${235 + dy2} C490 ${185 + dy1}, 560 ${245 - dy2}, 670 ${195 + dy1}"/>
      <path d="M-20 ${287 + dy1} C120 ${240 + dy2}, 235 ${318 - dy1}, 375 ${266 + dy2} C500 ${218 + dy1}, 575 ${275 - dy2}, 670 ${228 + dy1}"/>
      <path d="M-20 ${106 - dy2} C95 ${64 + dy1}, 220 ${136 + dy2}, 345 ${90 - dy1} C480 ${44 + dy2}, 565 ${106 + dy1}, 670 ${68 - dy2}"/>
      <circle cx="${cxAnel}" cy="${cyAnel}" r="94"/>
      <circle cx="${cxAnel}" cy="${cyAnel}" r="66"/>
      <circle cx="${cxAnel}" cy="${cyAnel}" r="38"/>
    </g>
    <text x="${cxAnel}" y="${cyAnel + 4}" text-anchor="middle" font-family="'IBM Plex Mono', monospace" font-size="10" fill="${cor}" fill-opacity="0.34">${cota} m</text>
    <!-- Moldura editorial interna -->
    <rect x="18" y="18" width="604" height="304" rx="8" fill="none" stroke="${cor}" stroke-opacity="0.28" stroke-width="1.2"/>
    <!-- Ano-marco monumental em marca d'água -->
    <text x="598" y="294" text-anchor="end" font-family="'Fraunces', Georgia, serif" font-size="108" font-weight="700" fill="${cor}" fill-opacity="0.10">${escapeHtml(anoDestaque)}</text>
    <!-- Emblema arquitetônico da categoria -->
    <circle cx="94" cy="148" r="42" fill="#FFFDF8" stroke="${cor}" stroke-width="1.8"/>
    <g transform="translate(70, 124) scale(2)" color="${cor}" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${PATHS_CATEGORIA[atrativo.categoria]}</g>
    <!-- Tipografia editorial de prancha (sem overflow) -->
    <text x="156" y="${t2 ? 116 : 128}" font-family="'IBM Plex Mono', monospace" font-size="12.5" font-weight="600" letter-spacing="1.6" fill="${cor}">${catLabel}</text>
    <text x="156" y="${t2 ? 150 : 164}" font-family="'Fraunces', Georgia, serif" font-size="${tamTitulo}" font-weight="700" fill="#241914">${t1}</text>
    ${t2 ? `<text x="156" y="180" font-family="'Fraunces', Georgia, serif" font-size="${tamTitulo}" font-weight="700" fill="#241914">${t2}</text>` : ''}
    <text x="156" y="${t2 ? 208 : 194}" font-family="'IBM Plex Mono', monospace" font-size="13" fill="#635347">${dms}</text>
    <!-- Trama geométrica inspirada no Calçadão -->
    <g transform="translate(36, 286)" fill="${cor}" fill-opacity="0.48">
      <polygon points="0,0 18,0 14,5 -4,5"/>
      <polygon points="22,0 40,0 36,5 18,5" fill-opacity="0.26"/>
      <polygon points="44,0 62,0 58,5 40,5"/>
      <polygon points="66,0 84,0 80,5 62,5" fill-opacity="0.26"/>
      <polygon points="88,0 106,0 102,5 84,5"/>
    </g>
  </svg>`;
}
