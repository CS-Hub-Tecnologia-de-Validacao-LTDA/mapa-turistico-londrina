import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const RAIZ = resolve(__dirname, '..');

function lerJson(rel) {
  return JSON.parse(readFileSync(resolve(RAIZ, rel), 'utf8'));
}

const atrativos = lerJson('src/data/atrativos.json');
const categorias = lerJson('src/data/categorias.json');
const regioes = lerJson('src/data/regioes.json');
const roteiros = lerJson('src/data/roteiros.json');
const ods = lerJson('src/data/ods.json');
const fotosDoc = lerJson('src/data/fotos.json');
const fotos = fotosDoc.fotos;

const LICENCAS_PERMITIDAS = /^(CC0|Domínio público|CC BY(-SA)? (2\.0|3\.0|4\.0))$/;
const MOMENTOS_VALIDOS = new Set(['gratuito', 'domingo', 'noite', 'criancas', 'chuva', 'por-do-sol', 'acessivel']);

test('atrativos possuem IDs únicos, campos obrigatórios, horários e coordenadas válidas em Londrina', () => {
  assert.ok(atrativos.length >= 45, `Esperado ao menos 45 atrativos, encontrado ${atrativos.length}`);
  const catIds = new Set(categorias.map((c) => c.id));
  const regIds = new Set(regioes.map((r) => r.id));
  const odsIds = new Set(ods.map((o) => o.codigo));
  const vistos = new Set();
  const coordsVistas = new Set();

  for (const a of atrativos) {
    assert.ok(!vistos.has(a.id), `ID duplicado: ${a.id}`);
    vistos.add(a.id);

    assert.ok(catIds.has(a.categoria), `Categoria inválida em ${a.id}: ${a.categoria}`);
    assert.ok(regIds.has(a.regiao), `Região inválida em ${a.id}: ${a.regiao}`);
    assert.ok(a.horarios && a.horarios.trim().length >= 6, `Horário ausente em ${a.id}`);
    assert.ok(Array.isArray(a.momentos), `momentos ausente em ${a.id}`);
    for (const m of a.momentos) {
      assert.ok(MOMENTOS_VALIDOS.has(m), `Momento inválido "${m}" em ${a.id}`);
    }
    assert.ok(Array.isArray(a.ods) && a.ods.length > 0, `ODS ausente em ${a.id}`);
    for (const cod of a.ods) {
      assert.ok(odsIds.has(cod), `ODS inválido em ${a.id}: ${cod}`);
    }

    const [lng, lat] = a.coords;
    assert.ok(
      lat >= -23.8 && lat <= -23.15 && lng >= -51.35 && lng <= -50.85,
      `Coordenada fora de Londrina em ${a.id}: [${lng}, ${lat}]`,
    );

    const chaveCoord = `${lng.toFixed(5)},${lat.toFixed(5)}`;
    assert.ok(!coordsVistas.has(chaveCoord), `Coordenada sobreposta em ${a.id}: ${chaveCoord}`);
    coordsVistas.add(chaveCoord);
  }
});

test('roteiros possuem distância/duração e referenciam apenas atrativos e ODS válidos', () => {
  assert.ok(roteiros.length >= 7, `Esperado ao menos 7 roteiros, encontrado ${roteiros.length}`);
  const atrativoIds = new Set(atrativos.map((a) => a.id));
  const odsIds = new Set(ods.map((o) => o.codigo));

  for (const r of roteiros) {
    assert.ok(r.distanciaAprox && r.distanciaAprox.length > 2, `distanciaAprox ausente em ${r.id}`);
    assert.ok(r.paradas.length >= 3, `Roteiro ${r.id} com poucas paradas`);
    for (const p of r.paradas) {
      assert.ok(atrativoIds.has(p), `Parada inexistente "${p}" no roteiro ${r.id}`);
    }
    for (const cod of r.ods) {
      assert.ok(odsIds.has(cod), `ODS inválido "${cod}" no roteiro ${r.id}`);
    }
  }
});

test('auditoria jurídica estrita de fotos: allowlist de licenças, TASL completo e zero fotos órfãs', () => {
  const atrativoIds = new Set(atrativos.map((a) => a.id));
  const fotoIds = new Set();

  for (const f of fotos) {
    assert.ok(!fotoIds.has(f.id), `Foto duplicada: ${f.id}`);
    fotoIds.add(f.id);

    assert.ok(f.espaco && atrativoIds.has(f.espaco), `Foto órfã ou sem vínculo de espaço: ${f.id} -> ${f.espaco}`);
    assert.ok(f.autor && f.autor.trim().length > 0, `Foto sem autor: ${f.id}`);
    assert.ok(f.acervo && f.acervo.trim().length > 0, `Foto sem acervo: ${f.id}`);
    assert.ok(f.alterada && f.alterada.trim().length > 0, `Foto sem nota de alteração (CC 4.0): ${f.id}`);
    assert.ok(
      LICENCAS_PERMITIDAS.test(f.licenca),
      `Licença fora da allowlist estrita em ${f.id}: "${f.licenca}"`,
    );
    assert.ok(!/confirmar|pendente/i.test(f.licenca), `Licença pendente bloqueada em repo público: ${f.id}`);
    assert.ok(/^https:\/\//.test(f.licencaUrl), `licencaUrl HTTPS obrigatória em ${f.id}`);
    assert.ok(/^https:\/\//.test(f.origem), `origem HTTPS obrigatória em ${f.id}`);
    assert.notEqual(f.autor, 'Mariordo', `Autor Mariordo deve estar normalizado em ${f.id}`);
    if (f.licenca === 'Domínio público') {
      assert.equal(
        f.licencaUrl,
        'https://creativecommons.org/publicdomain/mark/1.0/',
        `licencaUrl de Domínio público padronizada em ${f.id}`,
      );
    }

    const disco = resolve(RAIZ, 'public', f.arquivo);
    assert.ok(existsSync(disco), `Arquivo de foto ausente em public/: ${f.arquivo}`);
  }

  for (const a of atrativos) {
    if (a.fotoPrincipal) {
      assert.ok(fotoIds.has(a.fotoPrincipal), `fotoPrincipal inválida em ${a.id}: ${a.fotoPrincipal}`);
    }
    for (const extra of a.fotosExtras || []) {
      assert.ok(fotoIds.has(extra), `fotoExtra inválida em ${a.id}: ${extra}`);
    }
  }
});

test('camadas GeoJSON locais de Londrina e imagem OG existem e são válidas', () => {
  const arquivos = ['distritos.geojson', 'aguas.geojson', 'ferrovia-historica.geojson', 'areas-verdes.geojson'];
  for (const nome of arquivos) {
    const caminho = resolve(RAIZ, 'public/geo', nome);
    assert.ok(existsSync(caminho), `GeoJSON ausente: ${nome}`);
    const gj = JSON.parse(readFileSync(caminho, 'utf8'));
    assert.equal(gj.type, 'FeatureCollection', `${nome} deve ser FeatureCollection`);
    assert.ok(Array.isArray(gj.features) && gj.features.length > 0, `${nome} está vazio`);
  }
  assert.ok(existsSync(resolve(RAIZ, 'public/og-visite-londrina.png')), 'og-visite-londrina.png ausente');
  const tamVerdes = statSync(resolve(RAIZ, 'public/geo/areas-verdes.geojson')).size;
  assert.ok(tamVerdes < 80_000, `areas-verdes.geojson deve ser < 80 KB (atual: ${tamVerdes} bytes)`);
});

test('integridade factual, jurídica e WCAG AA crítica (v3)', () => {
  const porId = new Map(atrativos.map((a) => [a.id, a]));
  assert.ok(porId.get('santuario-schoenstatt').endereco.includes('Rua Goiás, 830'));
  assert.ok(!porId.get('santuario-schoenstatt').endereco.includes('Mother'));
  assert.ok(porId.get('primeira-ipi').endereco.includes('Rua Mato Grosso, 806'));
  assert.ok(porId.get('sao-luiz').coords[0] < -51.2, 'São Luiz deve estar no sudoeste rural (PR-538)');
  assert.ok(porId.get('mata-dos-godoy').endereco.includes('PR-538'));
  assert.ok(!porId.has('parque-daisaku-ikeda'), 'Parque Daisaku Ikeda interditado não deve aparecer como aberto');
  assert.ok(porId.has('arol-memoria-negra') && porId.has('alma-brasil'), 'Marcos afro-londrinenses presentes');
  assert.ok(porId.has('maravilha'), 'Todos os 8 distritos rurais oficiais (incl. Maravilha) devem estar presentes');
  assert.ok(porId.get('rua-paranagua').coords[1] > -23.318, 'Rua Paranaguá deve estar no trecho boêmio central (~-23.3158)');
  assert.ok(porId.get('alma-brasil').endereco.includes('Rua Argentina, 693'));
  assert.equal(porId.get('mctl-uel').linkOficial, 'https://sites.uel.br/mct/');
  assert.ok(porId.get('gleba-palhano').linkLondrina2D.includes('gleba-higienopolis'));
  assert.ok(!porId.get('guaravera').resumo.includes('Segundo Planalto'));
  assert.ok(porId.get('guaravera').resumo.includes('Terceiro Planalto'));
  assert.ok(!JSON.stringify(porId.get('paiquere')).includes('Oscar Bittencourt'));
  assert.ok(JSON.stringify(porId.get('irere')).includes('Oscar Bittencourt'));

  const ods11 = ods.find((o) => o.codigo === 'ODS11');
  assert.equal(ods11.cor, '#A05606', 'ODS 11 deve manter contraste >= 4.5:1 (WCAG AA)');

  const postalSrc = readFileSync(resolve(RAIZ, 'src/lib/cartaoPostal.ts'), 'utf8');
  assert.ok(postalSrc.includes('montarLinhaCreditosPng') && postalSrc.includes('CC BY-SA 4.0'), 'Cartão-Postal PNG deve gravar atribuição CC dinâmica');

  const html = readFileSync(resolve(RAIZ, 'index.html'), 'utf8');
  assert.ok(!html.includes('46 lugares') && !html.includes('46 atrativos'), 'Sem contagem 46 hardcoded no index.html');
  assert.ok(!/<button[^>]*>[\s\S]*?<h1/i.test(html), 'HTML5 válido: <h1> não pode ficar dentro de <button>');
  assert.ok(html.includes('rel="canonical" href="https://teamolondrina.com.br/"'), 'link rel=canonical oficial obrigatório');
  assert.ok(html.includes('https://teamolondrina.com.br/og-visite-londrina.png'), 'og:image absoluto oficial obrigatório');
});
