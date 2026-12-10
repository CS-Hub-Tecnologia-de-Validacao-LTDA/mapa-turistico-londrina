#!/usr/bin/env node
/**
 * Colheita auditável de fotografias públicas de Londrina (PR) sob licença aberta
 * verificada (CC0, Domínio Público, CC BY, CC BY-SA) na Wikimedia Commons e Openverse.
 *
 * Modos:
 *   node tools/colher-fotos-abertas.mjs --descoberta <caminho-saida.json>
 *   node tools/colher-fotos-abertas.mjs --baixar <caminho-selecao.json>
 */

import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const RAIZ = resolve(__dirname, '..');
const FOTOS_JSON = resolve(RAIZ, 'src/data/fotos.json');
const DIR_FOTOS = resolve(RAIZ, 'public/fotos');

const USER_AGENT = 'VisiteLondrinaGuiaTuristico/2.0 (https://teamolondrina.com.br; contato@ncs.org.br)';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const LICENCAS_PERMITIDAS = new Map([
  ['cc0', { nome: 'CC0 1.0', url: 'https://creativecommons.org/publicdomain/zero/1.0/' }],
  ['cc-zero', { nome: 'CC0 1.0', url: 'https://creativecommons.org/publicdomain/zero/1.0/' }],
  ['cc0 1.0', { nome: 'CC0 1.0', url: 'https://creativecommons.org/publicdomain/zero/1.0/' }],
  ['pd', { nome: 'Domínio público', url: 'https://creativecommons.org/publicdomain/mark/1.0/' }],
  ['pdm', { nome: 'Domínio público', url: 'https://creativecommons.org/publicdomain/mark/1.0/' }],
  ['public domain', { nome: 'Domínio público', url: 'https://creativecommons.org/publicdomain/mark/1.0/' }],
  ['domínio público', { nome: 'Domínio público', url: 'https://creativecommons.org/publicdomain/mark/1.0/' }],
  ['dominio publico', { nome: 'Domínio público', url: 'https://creativecommons.org/publicdomain/mark/1.0/' }],
  ['cc by 2.0', { nome: 'CC BY 2.0', url: 'https://creativecommons.org/licenses/by/2.0/' }],
  ['cc-by-2.0', { nome: 'CC BY 2.0', url: 'https://creativecommons.org/licenses/by/2.0/' }],
  ['cc by 2.5', { nome: 'CC BY 2.5', url: 'https://creativecommons.org/licenses/by/2.5/' }],
  ['cc by 3.0', { nome: 'CC BY 3.0', url: 'https://creativecommons.org/licenses/by/3.0/' }],
  ['cc-by-3.0', { nome: 'CC BY 3.0', url: 'https://creativecommons.org/licenses/by/3.0/' }],
  ['cc by 4.0', { nome: 'CC BY 4.0', url: 'https://creativecommons.org/licenses/by/4.0/' }],
  ['cc-by-4.0', { nome: 'CC BY 4.0', url: 'https://creativecommons.org/licenses/by/4.0/' }],
  ['cc by-sa 2.0', { nome: 'CC BY-SA 2.0', url: 'https://creativecommons.org/licenses/by-sa/2.0/' }],
  ['cc-by-sa-2.0', { nome: 'CC BY-SA 2.0', url: 'https://creativecommons.org/licenses/by-sa/2.0/' }],
  ['cc by-sa 2.5', { nome: 'CC BY-SA 2.5', url: 'https://creativecommons.org/licenses/by-sa/2.5/' }],
  ['cc by-sa 3.0', { nome: 'CC BY-SA 3.0', url: 'https://creativecommons.org/licenses/by-sa/3.0/' }],
  ['cc-by-sa-3.0', { nome: 'CC BY-SA 3.0', url: 'https://creativecommons.org/licenses/by-sa/3.0/' }],
  ['cc by-sa 4.0', { nome: 'CC BY-SA 4.0', url: 'https://creativecommons.org/licenses/by-sa/4.0/' }],
  ['cc-by-sa-4.0', { nome: 'CC BY-SA 4.0', url: 'https://creativecommons.org/licenses/by-sa/4.0/' }],
  ['cc by-sa 3.0 br', { nome: 'CC BY-SA 3.0', url: 'https://creativecommons.org/licenses/by-sa/3.0/' }],
  ['cc by 3.0 br', { nome: 'CC BY 3.0', url: 'https://creativecommons.org/licenses/by/3.0/' }],
]);

function normalizarLicenca(raw, rawUrl = '') {
  const clean = String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
  if (clean.includes('nc') || clean.includes('nd') || clean.includes('fair use') || clean.includes('copyright')) {
    return null;
  }
  for (const [key, val] of LICENCAS_PERMITIDAS.entries()) {
    if (clean === key || clean.startsWith(key + ' ') || clean.includes(key)) {
      return {
        licenca: val.nome,
        licencaUrl: rawUrl && rawUrl.startsWith('https://creativecommons.org/') ? rawUrl : val.url,
      };
    }
  }
  return null;
}

function limparHtml(txt) {
  return String(txt || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#039;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

async function fetchJsonPolido(url, tentativas = 3) {
  for (let i = 0; i < tentativas; i++) {
    await sleep(550 + i * 700);
    const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' } });
    if (res.status === 429 || res.status >= 500) {
      await sleep(2500 * (i + 1));
      continue;
    }
    const text = await res.text();
    try {
      return JSON.parse(text);
    } catch {
      if (i === tentativas - 1) return null;
      await sleep(2000);
    }
  }
  return null;
}

async function listarCategoriaCommons(cat, tipo = 'file', limite = 120) {
  const url =
    `https://commons.wikimedia.org/w/api.php?action=query&list=categorymembers` +
    `&cmtitle=${encodeURIComponent(cat)}&cmtype=${tipo}&cmlimit=${limite}&format=json`;
  const data = await fetchJsonPolido(url);
  return data?.query?.categorymembers || [];
}

async function buscarArquivosCommons(termo, limite = 18) {
  const url =
    `https://commons.wikimedia.org/w/api.php?action=query&list=search` +
    `&srsearch=${encodeURIComponent(termo)}&srnamespace=6&srlimit=${limite}&format=json`;
  const data = await fetchJsonPolido(url);
  return (data?.query?.search || []).map((x) => x.title);
}

async function geosearchCommons(lat, lng, radius = 6000, limite = 50) {
  const url =
    `https://commons.wikimedia.org/w/api.php?action=query&list=geosearch` +
    `&gscoord=${lat}|${lng}&gsradius=${radius}&gsnamespace=6&gslimit=${limite}&format=json`;
  const data = await fetchJsonPolido(url);
  return (data?.query?.geosearch || []).map((x) => ({ title: x.title, lat: x.lat, lon: x.lon }));
}

async function enriquecerArquivosCommons(titulos) {
  const resultados = [];
  const lotes = [];
  for (let i = 0; i < titulos.length; i += 25) {
    lotes.push(titulos.slice(i, i + 25));
  }

  for (const lote of lotes) {
    const url =
      `https://commons.wikimedia.org/w/api.php?action=query&titles=${encodeURIComponent(lote.join('|'))}` +
      `&prop=imageinfo&iiprop=url|size|mime|extmetadata&iiurlwidth=960&format=json`;
    const data = await fetchJsonPolido(url);
    const pages = Object.values(data?.query?.pages || {});
    for (const p of pages) {
      const info = p?.imageinfo?.[0];
      if (!info) continue;
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(info.mime)) continue;
      if ((info.width || 0) < 640 && (info.height || 0) < 640) continue;

      const meta = info.extmetadata || {};
      const licRaw = limparHtml(meta.LicenseShortName?.value || meta.License?.value || '');
      const licUrl = limparHtml(meta.LicenseUrl?.value || '');
      const licNorm = normalizarLicenca(licRaw, licUrl);
      if (!licNorm) continue;

      let autor = limparHtml(meta.Artist?.value || meta.Credit?.value || '');
      if (!autor || autor.length < 2) continue;
      if (autor.length > 90) autor = autor.slice(0, 90).trim();
      if (/^mariordo/i.test(autor)) autor = 'Mariordo (Mario Roberto Durán Ortiz)';

      const desc = limparHtml(meta.ImageDescription?.value || meta.ObjectName?.value || '').slice(0, 260);
      const dataRaw = limparHtml(meta.DateTimeOriginal?.value || meta.DateTime?.value || '').slice(0, 32);

      resultados.push({
        fonte: 'Wikimedia Commons',
        titulo: p.title,
        origem: info.descriptionurl || `https://commons.wikimedia.org/wiki/${encodeURIComponent(p.title.replace(/ /g, '_'))}`,
        urlDownload: info.thumburl || info.url,
        urlOriginal: info.url,
        larguraOriginal: info.width,
        alturaOriginal: info.height,
        autor,
        licenca: licNorm.licenca,
        licencaUrl: licNorm.licencaUrl,
        dataRaw,
        descricao: desc,
      });
    }
  }
  return resultados;
}

async function buscarOpenverse(queries) {
  const encontrados = [];
  const vistos = new Set();
  for (const q of queries) {
    const url =
      `https://api.openverse.org/v1/images/?q=${encodeURIComponent(q)}` +
      `&license=cc0,pdm,by,by-sa&page_size=40`;
    const data = await fetchJsonPolido(url, 2);
    for (const item of data?.results || []) {
      if (!item.url || !item.foreign_landing_url || vistos.has(item.foreign_landing_url)) continue;
      if ((item.width || 0) < 640 && (item.height || 0) < 640) continue;
      const licNorm = normalizarLicenca(`cc ${item.license} ${item.license_version || ''}`.trim(), item.license_url || '');
      if (!licNorm) continue;
      const autor = limparHtml(item.creator || '');
      if (!autor) continue;
      vistos.add(item.foreign_landing_url);
      encontrados.push({
        fonte: item.source === 'flickr' ? 'Flickr (via Openverse)' : `Openverse (${item.source || 'web'})`,
        titulo: item.title || q,
        origem: item.foreign_landing_url,
        urlDownload: item.url,
        urlOriginal: item.url,
        larguraOriginal: item.width,
        alturaOriginal: item.height,
        autor,
        licenca: licNorm.licenca,
        licencaUrl: licNorm.licencaUrl,
        dataRaw: '',
        descricao: limparHtml(item.title || '').slice(0, 220),
      });
    }
  }
  return encontrados;
}

async function modoDescoberta(caminhoSaida) {
  const existentes = JSON.parse(readFileSync(FOTOS_JSON, 'utf8')).fotos || [];
  const origensExistentes = new Set(existentes.map((f) => decodeURIComponent(f.origem).toLowerCase()));

  const arquivosSet = new Set();
  const coordsPorTitulo = new Map();

  // 1. Varredura recursiva (2 níveis) em Category:Londrina
  console.log('[1/4] Varrendo Category:Londrina e subcategorias na Wikimedia Commons...');
  const visitadas = new Set();
  const fila = [{ cat: 'Category:Londrina', depth: 0 }];
  const ignorarSubcat = /People of Londrina|Politics of Londrina|Giba|Symbols of Londrina|Maps of Londrina|TV Cidade/i;

  while (fila.length > 0) {
    const { cat, depth } = fila.shift();
    if (visitadas.has(cat)) continue;
    visitadas.add(cat);
    const arquivos = await listarCategoriaCommons(cat, 'file', 80);
    for (const m of arquivos) {
      if (/\.(jpe?g|png|webp)$/i.test(m.title)) {
        arquivosSet.add(m.title);
      }
    }
    if (depth < 2) {
      const subcats = await listarCategoriaCommons(cat, 'subcat', 50);
      for (const s of subcats) {
        if (!ignorarSubcat.test(s.title) && !visitadas.has(s.title)) {
          fila.push({ cat: s.title, depth: depth + 1 });
        }
      }
    }
  }
  console.log(`   -> ${visitadas.size} categorias varridas, ${arquivosSet.size} arquivos de imagem coletados.`);

  // 2. GeoSearch nos polos reais de Londrina (Centro, Igapó/Sul, UEL/Oeste, Norte, Leste, Distritos)
  console.log('[2/4] Executando GeoSearch na Wikimedia Commons nos polos de Londrina...');
  const pontosGeo = [
    { nome: 'Centro & Bosque', lat: -23.3105, lng: -51.1628, r: 3500 },
    { nome: 'Lago Igapó & Palhano', lat: -23.332, lng: -51.178, r: 4500 },
    { nome: 'UEL & Oeste', lat: -23.325, lng: -51.201, r: 4500 },
    { nome: 'Zona Norte & Estádio', lat: -23.275, lng: -51.163, r: 5000 },
    { nome: 'Zona Leste & Boulevard', lat: -23.313, lng: -51.132, r: 4000 },
    { nome: 'Jardim Botânico & Sul', lat: -23.362, lng: -51.175, r: 6000 },
    { nome: 'Distritos Sul', lat: -23.56, lng: -51.12, r: 10000 },
  ];
  for (const pt of pontosGeo) {
    const achados = await geosearchCommons(pt.lat, pt.lng, pt.r, 50);
    for (const a of achados) {
      if (/\.(jpe?g|png|webp)$/i.test(a.title)) {
        arquivosSet.add(a.title);
        coordsPorTitulo.set(a.title, [a.lon, a.lat]);
      }
    }
  }
  console.log(`   -> Total acumulado após GeoSearch: ${arquivosSet.size} arquivos.`);

  // 3. Buscas direcionadas pelos lugares sem foto e novos rolês
  console.log('[3/4] Buscas direcionadas na Wikimedia Commons...');
  const termos = [
    'Bosque Central Londrina',
    'Moringao Londrina',
    'Sesc Cadeiao Londrina',
    'ExpoLondrina',
    'Parque Ney Braga Londrina',
    'Bar Valentino Londrina',
    'Rua Sergipe Londrina',
    'Rua Paranagua Londrina',
    'Mercadao Londrina',
    'Catuaí Shopping Londrina',
    'Boulevard Londrina Shopping',
    'Lago Norte Londrina',
    'VGD Londrina',
    'Planetario Londrina',
    'Santuario Schoenstatt Londrina',
    'Templo Budista Londrina',
    'Mesquita Londrina',
    'Igreja Presbiteriana Londrina',
    'Guaravera Londrina',
    'Lerroville Londrina',
    'Espirito Santo Londrina',
    'Aeroporto Londrina',
    'Autodromo Londrina',
    'Jardim Botanico Londrina',
    'Londrina noite',
    'Londrina cafe',
  ];
  for (const t of termos) {
    const titulos = await buscarArquivosCommons(t, 12);
    for (const title of titulos) {
      if (/\.(jpe?g|png|webp)$/i.test(title)) arquivosSet.add(title);
    }
  }
  console.log(`   -> Total acumulado para enriquecimento de metadados: ${arquivosSet.size} arquivos.`);

  // Enriquecer metadados em lotes de 25
  const listaTitulos = [...arquivosSet];
  console.log(`   -> Consultando licenças e metadados TASL de ${listaTitulos.length} arquivos...`);
  const commonsMeta = await enriquecerArquivosCommons(listaTitulos);

  // 4. Openverse (Flickr CC + complementares)
  console.log('[4/4] Consultando Openverse (Flickr CC comercial)...');
  const openverseMeta = await buscarOpenverse([
    'Londrina Parana',
    'Lago Igapo Londrina',
    'Catedral Londrina',
    'UEL Londrina',
    'Bosque Londrina',
    'ExpoLondrina',
  ]);

  const todos = [...commonsMeta, ...openverseMeta]
    .map((item) => ({
      ...item,
      coords: coordsPorTitulo.get(item.titulo) || null,
      jaNoCatalogo: origensExistentes.has(decodeURIComponent(item.origem).toLowerCase()),
    }))
    .filter((item) => !item.jaNoCatalogo);

  mkdirSync(dirname(caminhoSaida), { recursive: true });
  writeFileSync(
    caminhoSaida,
    JSON.stringify(
      {
        geradoEm: new Date().toISOString(),
        totalCandidatosNovos: todos.length,
        candidatos: todos,
      },
      null,
      2,
    ),
    'utf8',
  );
  console.log(`\nConcluído! ${todos.length} candidatos novos sob licença aberta salvos em: ${caminhoSaida}`);
}

async function modoBaixar(caminhoSelecao) {
  const selecao = JSON.parse(readFileSync(caminhoSelecao, 'utf8'));
  const itens = Array.isArray(selecao) ? selecao : selecao.itens || [];
  mkdirSync(DIR_FOTOS, { recursive: true });

  const processados = [];
  for (const item of itens) {
    const licNorm = normalizarLicenca(item.licenca, item.licencaUrl);
    if (!licNorm) {
      throw new Error(`Licença não permitida para ${item.id}: ${item.licenca}`);
    }

    const destinoRel = item.arquivo.startsWith('fotos/') ? item.arquivo : `fotos/${item.arquivo}`;
    const destinoAbs = resolve(RAIZ, 'public', destinoRel);
    const tmpAbs = `${destinoAbs}.tmp`;

    await sleep(600);
    const res = await fetch(item.urlDownload, { headers: { 'User-Agent': USER_AGENT } });
    if (!res.ok) {
      console.error(`[ERRO HTTP ${res.status}] ${item.id}: ${item.urlDownload}`);
      continue;
    }
    const buf = Buffer.from(await res.arrayBuffer());
    writeFileSync(tmpAbs, buf);

    const pyCode = `
import json, sys
from PIL import Image, ImageOps
src, dst = sys.argv[1], sys.argv[2]
im = Image.open(src)
im = ImageOps.exif_transpose(im)
if im.mode not in ("RGB", "RGBA"):
    im = im.convert("RGB")
w, h = im.size
max_side = 960
if max(w, h) > max_side:
    scale = max_side / float(max(w, h))
    im = im.resize((max(1, round(w * scale)), max(1, round(h * scale))), Image.Resampling.LANCZOS)
im.save(dst, "WEBP", quality=82, method=6)
print(json.dumps({"largura": im.size[0], "altura": im.size[1]}))
`;
    const out = execFileSync('python', ['-c', pyCode, tmpAbs, destinoAbs], { encoding: 'utf8' }).trim();
    if (existsSync(tmpAbs)) unlinkSync(tmpAbs);
    const dims = JSON.parse(out);

    const registro = {
      id: item.id,
      espaco: item.espaco,
      epoca: 'atual',
      arquivo: destinoRel,
      legenda: item.legenda,
      dataTexto: item.dataTexto || 'Registro contemporâneo',
      autor: item.autor,
      acervo: item.acervo || 'Wikimedia Commons',
      licenca: licNorm.licenca,
      licencaUrl: licNorm.licencaUrl,
      origem: item.origem,
      alterada: `Redimensionada para ${Math.max(dims.largura, dims.altura)} px e convertida para WebP`,
      largura: dims.largura,
      altura: dims.altura,
      ...(item.objectPosition ? { objectPosition: item.objectPosition } : {}),
    };
    processados.push(registro);
    console.log(`[OK] ${registro.id} -> ${destinoRel} (${dims.largura}x${dims.altura})`);
  }

  console.log(`\nTotal baixado e convertido: ${processados.length}/${itens.length}`);
  const outPath = caminhoSelecao.replace(/\.json$/i, '.resultado.json');
  writeFileSync(outPath, JSON.stringify(processados, null, 2), 'utf8');
  console.log(`Metadados prontos salvos em: ${outPath}`);
}

const args = process.argv.slice(2);
if (args[0] === '--descoberta' && args[1]) {
  modoDescoberta(resolve(args[1])).catch((e) => {
    console.error(e);
    process.exit(1);
  });
} else if (args[0] === '--baixar' && args[1]) {
  modoBaixar(resolve(args[1])).catch((e) => {
    console.error(e);
    process.exit(1);
  });
} else {
  console.log('Uso:');
  console.log('  node tools/colher-fotos-abertas.mjs --descoberta <saida.json>');
  console.log('  node tools/colher-fotos-abertas.mjs --baixar <selecao.json>');
  process.exit(1);
}
