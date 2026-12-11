import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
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

const LICENCAS_PERMITIDAS = /^(CC0 1\.0|Domínio público|CC BY(-SA)? (2\.0|3\.0|4\.0))$/;
const ACESSOS_VALIDOS = new Set([
  'Gratuito',
  'Fachada / área externa',
  'Somente em eventos/jogos',
  'Consumo local',
  'Ingressos / agendamento',
  'Acesso restrito',
]);
const MOMENTOS_VALIDOS = new Set(['gratuito', 'domingo', 'noite', 'criancas', 'chuva', 'por-do-sol']);
const PRECOS_VALIDOS = new Set(['Gratuito', '$', '$$', '$$$']);
const CURADORIAS_VALIDAS = new Set(['patrimonio-publico', 'curadoria-editorial', 'anfitriao-parceiro']);

test('atrativos possuem IDs únicos, campos obrigatórios, horários e coordenadas válidas em Londrina', () => {
  assert.ok(atrativos.length >= 120, `Esperado ao menos 120 atrativos na v2.1, encontrado ${atrativos.length}`);
  assert.equal(categorias.length, 7, `Esperado 7 categorias (incl. boemia), encontrado ${categorias.length}`);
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
    assert.ok(a.resumo && a.resumo.trim().length >= 16, `resumo ausente em ${a.id}`);
    assert.ok(a.porQueVisitar && a.porQueVisitar.trim().length >= 16, `porQueVisitar ausente em ${a.id}`);
    assert.ok(a.voceSabia && a.voceSabia.trim().length >= 16, `voceSabia ausente em ${a.id}`);
    assert.ok(a.dicaPratica && a.dicaPratica.trim().length >= 12, `dicaPratica ausente em ${a.id}`);
    assert.ok(a.horarios && a.horarios.trim().length >= 6, `Horário ausente em ${a.id}`);
    assert.ok(ACESSOS_VALIDOS.has(a.acesso), `acesso inválido em ${a.id}: "${a.acesso}"`);
    assert.ok(Array.isArray(a.momentos), `momentos ausente em ${a.id}`);
    for (const m of a.momentos) {
      assert.ok(MOMENTOS_VALIDOS.has(m), `Momento inválido "${m}" em ${a.id}`);
    }
    assert.ok(Array.isArray(a.ods) && a.ods.length > 0, `ODS ausente em ${a.id}`);
    for (const cod of a.ods) {
      assert.ok(odsIds.has(cod), `ODS inválido em ${a.id}: ${cod}`);
    }

    if (a.faixaPreco !== undefined) {
      assert.ok(PRECOS_VALIDOS.has(a.faixaPreco), `faixaPreco inválida em ${a.id}: ${a.faixaPreco}`);
    }
    if (a.curadoria !== undefined) {
      assert.ok(CURADORIAS_VALIDAS.has(a.curadoria), `curadoria inválida em ${a.id}: ${a.curadoria}`);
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
  assert.ok(roteiros.length >= 13, `Esperado ao menos 13 roteiros na v2.1, encontrado ${roteiros.length}`);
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
  assert.ok(fotos.length >= 90, `Esperado ao menos 90 fotos auditadas na v2.0, encontrado ${fotos.length}`);
  const atrativoIds = new Set(atrativos.map((a) => a.id));
  const fotoIds = new Set();
  const arquivosReferenciados = new Set();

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
    assert.notEqual(f.autor, 'Ricierirodolfo', `Autor Ricierirodolfo deve estar normalizado em ${f.id}`);
    assert.notEqual(f.autor, 'Alex BATISTA COELHO', `Autor Alex Batista Coelho deve estar normalizado em ${f.id}`);
    assert.ok(!/juliani|rafael guedes/i.test(`${f.autor} ${f.legenda}`), `Acervo museológico/Juliani bloqueado sem termo escrito em ${f.id}`);
    if (f.licencaUrl.startsWith('https://creativecommons.org/')) {
      assert.ok(f.licencaUrl.endsWith('/'), `licencaUrl CC deve terminar com / em ${f.id}`);
    }
    if (f.licenca === 'Domínio público') {
      assert.equal(
        f.licencaUrl,
        'https://creativecommons.org/publicdomain/mark/1.0/',
        `licencaUrl de Domínio público padronizada em ${f.id}`,
      );
    }

    const disco = resolve(RAIZ, 'public', f.arquivo);
    assert.ok(existsSync(disco), `Arquivo de foto ausente em public/: ${f.arquivo}`);
    arquivosReferenciados.add(f.arquivo.replace(/^fotos\//, ''));
  }

  const arquivosEmDisco = readdirSync(resolve(RAIZ, 'public/fotos')).filter((n) => n.endsWith('.webp'));
  for (const nome of arquivosEmDisco) {
    assert.ok(arquivosReferenciados.has(nome), `Arquivo WebP órfão em public/fotos/ (não listado em fotos.json): ${nome}`);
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
  const arquivos = [
    'contorno-londrina.geojson',
    'distritos.geojson',
    'aguas.geojson',
    'ferrovia-historica.geojson',
    'areas-verdes.geojson',
  ];
  for (const nome of arquivos) {
    const caminho = resolve(RAIZ, 'public/geo', nome);
    assert.ok(existsSync(caminho), `GeoJSON ausente: ${nome}`);
    const gj = JSON.parse(readFileSync(caminho, 'utf8'));
    assert.equal(gj.type, 'FeatureCollection', `${nome} deve ser FeatureCollection`);
    assert.ok(Array.isArray(gj.features) && gj.features.length > 0, `${nome} está vazio`);
  }
  assert.ok(existsSync(resolve(RAIZ, 'public/og-visite-londrina.png')), 'og-visite-londrina.png ausente');
  const tamContorno = statSync(resolve(RAIZ, 'public/geo/contorno-londrina.geojson')).size;
  assert.ok(tamContorno < 10_000, `contorno-londrina.geojson deve ser < 10 KB (atual: ${tamContorno} bytes)`);
  const tamVerdes = statSync(resolve(RAIZ, 'public/geo/areas-verdes.geojson')).size;
  assert.ok(tamVerdes < 80_000, `areas-verdes.geojson deve ser < 80 KB (atual: ${tamVerdes} bytes)`);
});

test('guardas de performance de renderização (v2.3): zero backdrop-filter, zero fill-extrusion, CSS enxuto', () => {
  const css = readFileSync(resolve(RAIZ, 'src/style.css'), 'utf8');
  assert.ok(!/backdrop-filter\s*:/i.test(css), 'src/style.css não deve usar backdrop-filter sobre canvas WebGL');
  assert.ok(!/\.pin-svg[\s\S]{0,120}drop-shadow/i.test(css), 'src/style.css não deve aplicar drop-shadow dinâmico em .pin-svg');

  const mapaSrc = readFileSync(resolve(RAIZ, 'src/components/MapaInterativo.ts'), 'utf8');
  assert.ok(!mapaSrc.includes('londrina-edificios-3d'), 'Extrusão 3D pesada não deve existir em mapa 2D');
  assert.ok(!mapaSrc.includes("['>=', ['zoom']"), 'Filtro MapLibre não pode usar expressão ["zoom"]');

  const mainSrc = readFileSync(resolve(RAIZ, 'src/main.ts'), 'utf8');
  assert.ok(mainSrc.includes("import './maplibre-minimal.css'"), 'main.ts deve importar maplibre-minimal.css enxuto');
  assert.ok(!mainSrc.includes('maplibre-gl/dist/maplibre-gl.css'), 'main.ts não deve puxar 55 KB do maplibre-gl.css completo');
});

test('integridade factual, jurídica e WCAG AA crítica (v3)', () => {
  const porId = new Map(atrativos.map((a) => [a.id, a]));
  assert.ok(porId.get('santuario-schoenstatt').endereco.includes('Rua Goiás, 830'));
  assert.ok(!porId.get('santuario-schoenstatt').endereco.includes('Mother'));
  assert.ok(porId.get('primeira-ipi').endereco.includes('Rua Mato Grosso, 806'));
  assert.ok(porId.get('sao-luiz').coords[0] < -51.2, 'São Luiz deve estar no sudoeste rural (PR-538)');
  assert.ok(porId.get('mata-dos-godoy').endereco.includes('PR-538'));
  assert.ok(!porId.has('parque-daisaku-ikeda'), 'Parque Daisaku Ikeda interditado não deve aparecer como aberto');
  assert.ok(!porId.has('restaurante-rodeio'), 'Restaurante Rodeio encerrado em 2020 não deve aparecer como aberto');
  assert.ok(!porId.has('cafe-com-proposito'), 'Café com Propósito encerrado não deve aparecer como aberto');
  assert.ok(!porId.has('zaphira-gourmet'), 'Zaphira Gourmet (CNPJ baixado) não deve aparecer como aberto');
  assert.ok(!porId.has('cemiterio-de-automoveis'), 'Vila Cultural Cemitério de Automóveis (sede encerrada) não deve aparecer como aberta');
  assert.ok(porId.has('cine-teatro-villa-rica') && porId.has('zaki-sabor-arabe'), 'Substitutos físicos ativos presentes');
  assert.equal(porId.get('teatro-marista').curadoria, 'curadoria-editorial', 'Teatro Marista é espaço privado (curadoria-editorial)');
  assert.ok(porId.get('assados-shangrila').endereco.includes('Rua Gustavo Barroso, 206'), 'Endereço oficial Assados Shangri-Lá');
  assert.ok(porId.get('koi-premium').endereco.includes('Rua Rubens Carlos de Jesus, 300'), 'Endereço oficial Koi Premium');
  assert.ok(porId.has('bar-valentino') && porId.get('bar-valentino').categoria === 'boemia', 'Bar Valentino em boemia');
  assert.ok(porId.has('vitamina-da-sergipe') && porId.has('kiberama') && porId.has('ermetto-cozinha'), 'Clássicos e gastronomia presentes');
  assert.equal(categorias.find((c) => c.id === 'boemia').cor, '#6E2440', 'Cor WCAG AAA da categoria boemia');

  const textosTodos = JSON.stringify(atrativos).toLowerCase();
  for (const cliche of [
    'oásis urbano',
    'experiência inesquecível',
    'mergulhe em',
    'capturou o espírito',
    'entrega a experiência',
    'parada obrigatória',
    'coração do centro',
    'coração da boemia',
    'vibração noturna',
  ]) {
    assert.ok(!textosTodos.includes(cliche), `Clichê de IA proibido encontrado nos atrativos: "${cliche}"`);
  }
  for (const termo of [
    'mais antigo de londrina',
    'primeiro calçadão do interior',
    'maior polo de compras',
    'um dos maiores remanescentes',
    'certificado pelo governo da tailândia',
    'uma das maiores feiras',
    'mais bem avaliad',
    'patrimônio boêmio',
  ]) {
    assert.ok(!textosTodos.includes(termo), `Afirmação comparativa sem fonte nos atrativos: "${termo}"`);
  }
  assert.ok(
    atrativos.every((a) => !a.momentos.includes('acessivel')),
    'Filtro "Acessível" sem critério publicado não deve voltar',
  );
  const licMd = readFileSync(resolve(RAIZ, 'LICENSE.md'), 'utf8');
  assert.ok(licMd.includes('Esri World Imagery') && licMd.includes('Esri Master Agreement'), 'LICENSE.md deve declarar termos e atribuição Esri');
  assert.ok(porId.has('arol-memoria-negra') && porId.has('alma-brasil'), 'Marcos afro-londrinenses presentes');
  assert.ok(
    porId.has('totem-ouro-verde') && porId.has('capela-divino-espirito-santo') && porId.has('venda-dos-pretos'),
    'Novas paradas da Rota Negra e Indígena presentes',
  );
  assert.ok(
    porId.get('venda-dos-pretos').coords[0] < -51.2 && porId.get('venda-dos-pretos').coords[1] > -23.4,
    'Venda dos Pretos na coordenada real do Distrito do Espírito Santo (PR-538)',
  );
  assert.ok(
    roteiros.some((r) => r.id === 'rota-negra-e-indigena' && r.paradas.length === 11),
    'Roteiro Caminhos da Memória (11 paradas) presente',
  );
  const headers = readFileSync(resolve(RAIZ, 'public/_headers'), 'utf8');
  assert.ok(
    /img-src[^;]*https:\/\/server\.arcgisonline\.com/.test(headers) &&
      /connect-src[^;]*https:\/\/server\.arcgisonline\.com/.test(headers),
    'CSP de public/_headers deve permitir server.arcgisonline.com em img-src e connect-src para Satélite Híbrido',
  );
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
  assert.ok(!/<button\b[^>]*>(?:(?!<\/button\s*>)[\s\S])*?<h1\b/i.test(html), 'HTML5 válido: <h1> não pode ficar dentro de <button>');
  assert.ok(html.includes('rel="canonical" href="https://teamolondrina.com.br/"'), 'link rel=canonical oficial obrigatório');
  assert.ok(html.includes('https://teamolondrina.com.br/og-visite-londrina.png'), 'og:image absoluto oficial obrigatório');
});

test('Travessia tem capítulos identificáveis e todas as imagens levam a fichas', () => {
  const etapas = lerJson('src/data/travessia.json');
  const imagens = lerJson('src/data/fotos.json').fotos;
  const ids = new Set(lerJson('src/data/atrativos.json').map(a => a.id));
  assert.equal(new Set(etapas.map(e => e.slug)).size, etapas.length);
  for (const e of etapas) {
    assert.match(e.slug, /^[a-z0-9-]+$/);
    assert.ok(e.ponto >= 0 && e.ponto <= 100 && e.texto && e.assunto);
    if (e.outra) assert.ok(e.antes && e.depois && e.reverso && e.foto !== e.outra);
    for (const id of [e.foto, e.outra].filter(Boolean)) {
      const f = imagens.find(foto => foto.id === id);
      assert.ok(f && f.autor && f.licenca && ids.has(f.espaco), id);
    }
  }
});

test('As correspondências Paraná e Londrina têm destinos únicos', () => {
  const pares = Object.entries(lerJson('src/data/atlas-irmaos.json'));
  assert.ok(pares.length >= 12);
  assert.equal(new Set(pares.map(([,id]) => id)).size, pares.length);
  const lugares = lerJson('src/data/atrativos.json');
  for (const [estado,cidade] of pares) {
    assert.match(estado, /^lnd-[a-z0-9-]+$/);
    assert.match(cidade, /^[a-z0-9-]+$/);
    assert.ok(lugares.some(a => a.id === cidade), cidade);
  }
});

test('Apucaraninha é referência de leitura e fica fora dos roteiros de visita', () => {
  const id = 'salto-apucaraninha';
  assert.equal(atrativos.find(a => a.id === id)?.acesso, 'Acesso restrito');
  for (const r of roteiros) assert.ok(!r.paradas.includes(id), r.id);
});

test('Dois olhares conserva a autoria e o endereço das imagens entre os atlas', () => {
  const olhares = lerJson('src/data/olhares.json');
  const porId = new Map(lerJson('src/data/fotos.json').fotos.map(f => [f.id, f]));
  assert.equal(new Set(olhares.map(e => e.slug)).size, olhares.length);
  assert.ok(olhares.length >= 8);
  for (const ensaio of olhares) {
    assert.equal(ensaio.imagens.length, 2);
    assert.ok(ensaio.titulo && ensaio.pergunta);
    const local = ensaio.imagens[1];
    const ficha = porId.get(local.id);
    assert.ok(ficha, local.id);
    for (const campo of ['espaco','arquivo','legenda','autor','dataTexto','licenca','licencaUrl','origem','alterada']) {
      assert.equal(local[campo], ficha[campo], local.id + ' ' + campo);
    }
    for (const f of ensaio.imagens) {
      assert.match(f.arquivo, /^fotos\/[\w.-]+\.webp$/);
      assert.match(f.origem, /^https:\/\//);
    }
  }
});
