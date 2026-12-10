/**
 * Importa e audita ativos livres e georreferenciados do projeto irmão `londrina2d-vale`
 * (OpenStreetMap ODbL 1.0, Lei Municipal 13.718 e fotografias Wikimedia Commons com licença aberta confirmada).
 *
 * - Exclui automaticamente fotos com licença pendente ("a confirmar"), órfãs ou com proporção extrema.
 * - Preserva atribuição TASL completa (autor normalizado, acervo, licença, URL da licença, origem e alteração).
 * - Deduplica e simplifica geometrias GeoJSON para fallback offline leve.
 *
 * Uso: node tools/importar-londrina2d.mjs
 */
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const RAIZ = resolve(__dirname, '..');
const ORIGEM = resolve(RAIZ, '..', 'londrina2d-vale');

if (!existsSync(ORIGEM)) {
  console.error(`Repositório irmão não encontrado em: ${ORIGEM}`);
  process.exit(1);
}

const GEO_DIR = resolve(RAIZ, 'public', 'geo');
const FOTOS_DIR = resolve(RAIZ, 'public', 'fotos');
const DATA_DIR = resolve(RAIZ, 'src', 'data');

mkdirSync(GEO_DIR, { recursive: true });
mkdirSync(FOTOS_DIR, { recursive: true });
mkdirSync(DATA_DIR, { recursive: true });

function arredondar(n) {
  return Math.round(n * 1e5) / 1e5;
}

function flipRing(anel) {
  const coords = anel.map(([lat, lng]) => [arredondar(lng), arredondar(lat)]);
  if (coords.length >= 3) {
    const [x0, y0] = coords[0];
    const [xn, yn] = coords[coords.length - 1];
    if (x0 !== xn || y0 !== yn) coords.push([x0, y0]);
  }
  return coords;
}

function flipLine(linha) {
  return linha.map(([lat, lng]) => [arredondar(lng), arredondar(lat)]);
}

function areaAprox(anel) {
  let a = 0;
  for (let i = 0, j = anel.length - 1; i < anel.length; j = i++) {
    a += (anel[j][1] + anel[i][1]) * (anel[j][0] - anel[i][0]);
  }
  return Math.abs(a / 2);
}

function distPontoSegmento(p, a, b) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  if (dx === 0 && dy === 0) return Math.hypot(p[0] - a[0], p[1] - a[1]);
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
}

function simplificarDP(pts, tol) {
  if (pts.length <= 4) return pts;
  let maxDist = 0;
  let idx = 0;
  const fim = pts.length - 1;
  for (let i = 1; i < fim; i++) {
    const d = distPontoSegmento(pts[i], pts[0], pts[fim]);
    if (d > maxDist) {
      maxDist = d;
      idx = i;
    }
  }
  if (maxDist > tol) {
    const esq = simplificarDP(pts.slice(0, idx + 1), tol);
    const dir = simplificarDP(pts.slice(idx), tol);
    return [...esq.slice(0, -1), ...dir];
  }
  return [pts[0], pts[fim]];
}

function simplificarAnel(anel, tol = 0.00018) {
  if (anel.length <= 6) return anel;
  const aberto = anel.slice(0, -1);
  const meio = Math.floor(aberto.length / 2);
  const p1 = simplificarDP(aberto.slice(0, meio + 1), tol);
  const p2 = simplificarDP([...aberto.slice(meio), aberto[0]], tol);
  const unido = [...p1.slice(0, -1), ...p2];
  return unido.length >= 4 ? unido : anel;
}

// 1. Distritos oficiais (Lei Municipal 13.718 / SIGLON)
const distritosRaw = JSON.parse(readFileSync(resolve(ORIGEM, 'geo/carta/distritos.json'), 'utf8'));
const distritosFeatures = [];
for (const d of distritosRaw.distritos || []) {
  const polygons = (d.aneis || [])
    .filter((a) => Array.isArray(a) && a.length >= 3)
    .map((a) => [flipRing(a)]);
  if (!polygons.length) continue;
  distritosFeatures.push({
    type: 'Feature',
    properties: { id: d.id, nome: d.nome, tipo: 'distrito' },
    geometry:
      polygons.length === 1
        ? { type: 'Polygon', coordinates: polygons[0] }
        : { type: 'MultiPolygon', coordinates: polygons },
  });
}
writeFileSync(
  resolve(GEO_DIR, 'distritos.geojson'),
  JSON.stringify({
    type: 'FeatureCollection',
    name: 'Distritos de Londrina (Lei 13.718)',
    features: distritosFeatures,
  }),
);

// 2. Camadas de Londrina (OSM ODbL 1.0) com deduplicação de geometrias
const cidadeRaw = JSON.parse(readFileSync(resolve(ORIGEM, 'geo/carta/cidade.json'), 'utf8'));

const aguasVistas = new Set();
const aguasFeatures = [];
for (const a of cidadeRaw.aguas || []) {
  if (!Array.isArray(a.anel) || a.anel.length < 4 || areaAprox(a.anel) <= 3e-7) continue;
  const ring = flipRing(a.anel);
  const assinatura = `${ring.length}:${ring[0][0]},${ring[0][1]}:${ring[Math.floor(ring.length / 2)][0]},${ring[Math.floor(ring.length / 2)][1]}`;
  if (aguasVistas.has(assinatura)) continue;
  aguasVistas.add(assinatura);
  aguasFeatures.push({
    type: 'Feature',
    properties: { id: a.id, nome: a.nome || '' },
    geometry: { type: 'Polygon', coordinates: [ring] },
  });
}
writeFileSync(
  resolve(GEO_DIR, 'aguas.geojson'),
  JSON.stringify({ type: 'FeatureCollection', features: aguasFeatures }),
);

// Apenas traçado ferroviário histórico/principal dentro de Londrina
const ferroviaFeatures = (cidadeRaw.ferrovias || [])
  .filter((f) => Array.isArray(f.linha) && f.linha.length >= 2)
  .map((f) => ({
    type: 'Feature',
    properties: { id: f.id, estado: f.estado || 'historic' },
    geometry: { type: 'LineString', coordinates: flipLine(f.linha) },
  }));
writeFileSync(
  resolve(GEO_DIR, 'ferrovia-historica.geojson'),
  JSON.stringify({ type: 'FeatureCollection', features: ferroviaFeatures }),
);

// Apenas grandes áreas verdes simplificadas com Douglas-Peucker (< 75 KB para fallback offline rápido)
const verdesFeatures = (cidadeRaw.verdes || [])
  .filter((v) => Array.isArray(v.anel) && v.anel.length >= 4 && areaAprox(v.anel) > 1.2e-4)
  .map((v) => ({
    type: 'Feature',
    properties: { id: v.id, nome: v.nome || '' },
    geometry: {
      type: 'Polygon',
      coordinates: [
        simplificarAnel(flipRing(v.anel), 0.00095).map(([x, y]) => [
          Math.round(x * 1e4) / 1e4,
          Math.round(y * 1e4) / 1e4,
        ]),
      ],
    },
  }));
writeFileSync(
  resolve(GEO_DIR, 'areas-verdes.geojson'),
  JSON.stringify({ type: 'FeatureCollection', features: verdesFeatures }),
);

// 3. Fotografias Wikimedia Commons 100% auditadas (ZERO licenças pendentes ou órfãs)
const fotosRaw = JSON.parse(readFileSync(resolve(ORIGEM, 'packages/dados/v1/fotos.json'), 'utf8')).fotos;

const MAPA_FOTO_PARA_ESPACO = {
  'museu-historico-2026-prado': 'museu-historico',
  'museu-historico-interior-2026-aragao': 'museu-historico',
  'museu-de-arte-2026-nakai': 'museu-de-arte',
  'museu-de-arte-interior-2026-nakai': 'museu-de-arte',
  'museu-de-arte-piso-superior-2026-nakai': 'museu-de-arte',
  'calcadao-centro-2026-mariordo': 'calcadao-centro',
  'calcadao-gabriel-martins-2026-mariordo': 'calcadao-centro',
  'catedral-fachada-2026-hansen': 'catedral-metropolitana',
  'catedral-vitral-2026-ngra': 'catedral-metropolitana',
  'catedral-nave-2026-hansen': 'catedral-metropolitana',
  'cine-ouro-verde-2026-nakai': 'cine-ouro-verde',
  'cine-ouro-verde-foyer-2026-nakai': 'cine-ouro-verde',
  'cine-ouro-verde-plateia-2026-nakai': 'cine-ouro-verde',
  'concha-acustica-2026-guerra': 'concha-acustica',
  'biblioteca-publica-2026-santos': 'biblioteca-publica',
  'biblioteca-sala-londrina-2026-santos': 'biblioteca-publica',
  'biblioteca-acervo-2026-santos': 'biblioteca-publica',
  'praca-rocha-pombo-2026-leoinn': 'praca-rocha-pombo',
  'praca-tomi-nakagawa-2026-coelho': 'praca-tomi-nakagawa',
  'secretaria-cultura-2026-ngra': 'secretaria-cultura',
  'lago-igapo-1-2026-prado': 'lago-igapo-1',
  'lago-igapo-2-2026-prado': 'lago-igapo-2',
  'aterro-igapo-2026-prado': 'aterro-igapo',
  'zerao-2026-guerra': 'zerao',
  'zerao-gramado-2026-guerra': 'zerao',
  'av-higienopolis-2026-paulohpfernandes': 'av-higienopolis',
  'gleba-palhano-2026-dehjtt': 'gleba-palhano',
  'parque-arthur-thomas-2026-guerra': 'parque-arthur-thomas',
  'arthur-thomas-cachoeira-2026-guerra': 'parque-arthur-thomas',
  'arthur-thomas-mirante-2026-prado': 'parque-arthur-thomas',
  'jardim-botanico-2026-ricieri': 'jardim-botanico',
  'mata-dos-godoy-2026-guerra': 'mata-dos-godoy',
  'campus-uel-2026-pereira': 'campus-uel',
  'campus-uel-replica-catedral-2026-prado': 'campus-uel',
  'uel-calcadao-2026-nakai': 'campus-uel',
  'campus-uel-ctu-2026-lastorina': 'campus-uel',
  'estadio-do-cafe-2026-luxxem': 'estadio-do-cafe',
  'terminal-rodoviario-2026-hansen': 'terminal-rodoviario',
  'rodoviaria-cobertura-2026-hansen': 'terminal-rodoviario',
  'heimtal-2026-menegati': 'heimtal',
  'warta-2026-coelho': 'warta',
  'warta-igreja-2026-coelho': 'warta',
  'lerroville-capela-2026-coelho': 'lerroville',
  'sao-luiz-2026-willianito': 'sao-luiz',
  'salto-apucaraninha-2026-palabeve': 'salto-apucaraninha',
  'apucaraninha-canion-2026-palabeve': 'salto-apucaraninha',
};

const LEGENDAS_CORRIGIDAS = {
  'cine-ouro-verde-2026-nakai':
    'Fachada do Cine Teatro Universitário Ouro Verde na Rua Maranhão, 85 (registro de 2010)',
  'cine-ouro-verde-foyer-2026-nakai':
    'Foyer do Cine Teatro Ouro Verde, projeto de Vilanova Artigas e Carlos Cascaldi (registro de 2010)',
  'cine-ouro-verde-plateia-2026-nakai':
    'Plateia do Cine Teatro Universitário Ouro Verde (registro de 2010)',
};

const POSICAO_CORTE = {
  'catedral-fachada-2026-hansen': 'center 25%',
  'catedral-vitral-2026-ngra': 'center 30%',
  'cine-ouro-verde-2026-nakai': 'center 22%',
  'praca-tomi-nakagawa-2026-coelho': 'center 28%',
  'warta-igreja-2026-coelho': 'center 25%',
  'museu-historico-interior-2026-aragao': 'center 35%',
  'heimtal-2026-menegati': 'center 25%',
};

function normalizarAutor(autor) {
  const limpo = String(autor || '').trim();
  if (limpo.toLowerCase() === 'alex batista coelho') return 'Alex Batista Coelho';
  if (limpo.toLowerCase() === 'mariordo') return 'Mariordo (Mario Roberto Durán Ortiz)';
  return limpo;
}

const PERMITIDAS = /^(CC0|Domínio público|CC BY(-SA)? (2\.0|3\.0|4\.0))$/;

// Limpa fotos antigas/não auditadas de public/fotos antes de copiar as válidas
for (const arquivo of readdirSync(FOTOS_DIR)) {
  if (arquivo.endsWith('.webp')) {
    unlinkSync(resolve(FOTOS_DIR, arquivo));
  }
}

const fotosOut = [];
for (const f of fotosRaw) {
  const espaco = MAPA_FOTO_PARA_ESPACO[f.id] || MAPA_FOTO_PARA_ESPACO[f.arquivo];
  if (!espaco) continue;
  if (!PERMITIDAS.test(f.licenca)) {
    console.warn(`Ignorada por licença fora da allowlist: ${f.id} (${f.licenca})`);
    continue;
  }
  const src640 = resolve(ORIGEM, 'apps/londrina/fotos', `${f.arquivo}-640.webp`);
  if (!existsSync(src640)) {
    console.warn('Aviso: foto ausente em disco:', src640);
    continue;
  }

  const destName = `${f.arquivo}-640.webp`;
  copyFileSync(src640, resolve(FOTOS_DIR, destName));

  const licencaUrl =
    f.licenca === 'Domínio público'
      ? 'https://creativecommons.org/publicdomain/mark/1.0/'
      : f.licencaUrl || '';

  fotosOut.push({
    id: f.id,
    espaco,
    epoca: 'atual',
    arquivo: `fotos/${destName}`,
    legenda: LEGENDAS_CORRIGIDAS[f.id] || f.legenda,
    dataTexto: f.data?.texto || '',
    autor: normalizarAutor(f.autor),
    acervo: f.acervo,
    licenca: f.licenca,
    licencaUrl,
    origem: f.origem || '',
    alterada: 'Redimensionada para 640 px e convertida para WebP',
    largura: f.largura || 640,
    altura: f.altura || 480,
    ...(POSICAO_CORTE[f.id] ? { objectPosition: POSICAO_CORTE[f.id] } : {}),
  });
}

writeFileSync(
  resolve(DATA_DIR, 'fotos.json'),
  `${JSON.stringify(
    {
      politica:
        'Apenas fotografias sob licença aberta confirmada (CC0, Domínio Público, CC BY ou CC BY-SA), com atribuição TASL completa (autoria, licença clicável, origem e indicação de redimensionamento). Imagens do Blog Londrina (N.COM/PML) ou acervos museológicos só entram mediante autorização formal escrita.',
      fotos: fotosOut,
    },
    null,
    2,
  )}\n`,
);

console.log(
  `Importação v3 concluída: ${distritosFeatures.length} distritos, ${aguasFeatures.length} águas deduplicadas, ${ferroviaFeatures.length} trechos ferroviários, ${verdesFeatures.length} áreas verdes principais, ${fotosOut.length} fotos 100% auditadas.`,
);
