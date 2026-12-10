import assert from 'node:assert/strict';
import test from 'node:test';
import { escapeHtml, safeHttpsUrl } from '../src/lib/html.ts';
import {
  centroidesDistritos,
  criarMascaraMunicipal,
  distanciaKm,
  estaEmLondrina,
  formatarCoordsDms,
  formatarDistancia,
  suavizarRota,
} from '../src/lib/geo.ts';
import { alternarCarimbo, carregarPassaporte, nivelViajante } from '../src/lib/passaporte.ts';

function criarStorageMock() {
  const mapa = new Map();
  return {
    getItem: (k) => (mapa.has(k) ? mapa.get(k) : null),
    setItem: (k, v) => mapa.set(k, String(v)),
    removeItem: (k) => mapa.delete(k),
    clear: () => mapa.clear(),
  };
}

test('escapeHtml neutraliza payloads de XSS e caracteres especiais', () => {
  const payload = `<img src=x onerror="alert('xss')">&`;
  const escaped = escapeHtml(payload);
  assert.equal(escaped, '&lt;img src=x onerror=&quot;alert(&#39;xss&#39;)&quot;&gt;&amp;');
  assert.ok(!escaped.includes('<') && !escaped.includes('>'));
});

test('safeHttpsUrl permite apenas https: e bloqueia http:/javascript:/data:/vbscript:', () => {
  assert.equal(safeHttpsUrl('https://commons.wikimedia.org/wiki/File:Test.jpg'), 'https://commons.wikimedia.org/wiki/File:Test.jpg');
  assert.equal(safeHttpsUrl('http://londrina.pr.gov.br'), null);
  assert.equal(safeHttpsUrl('javascript:alert(1)'), null);
  assert.equal(safeHttpsUrl('data:text/html,<script>alert(1)</script>'), null);
  assert.equal(safeHttpsUrl('vbscript:msgbox(1)'), null);
  assert.equal(safeHttpsUrl('not a url'), null);
  assert.equal(safeHttpsUrl(undefined), null);
});

test('utilitários cartográficos validam limites de Londrina, Haversine, DMS e curvas suaves', () => {
  const catedral = [-51.1628, -23.3118];
  const mataDosGodoy = [-51.2442, -23.4494];
  const sp = [-46.6333, -23.5505];

  assert.equal(estaEmLondrina(catedral), true);
  assert.equal(estaEmLondrina(mataDosGodoy), true);
  assert.equal(estaEmLondrina(sp), false);

  const km = distanciaKm(catedral, mataDosGodoy);
  assert.ok(km > 15 && km < 20, `Distância esperada ~17 km, obtido ${km}`);
  assert.equal(formatarDistancia(0.42), '400 m');
  assert.equal(formatarDistancia(3.46), '3,5 km');
  assert.equal(formatarDistancia(18.2), '18 km');

  const dms = formatarCoordsDms(catedral);
  assert.match(dms, /23°18'.*S · 51°09'.*W/);

  const curva = suavizarRota([
    [-51.16, -23.31],
    [-51.17, -23.32],
    [-51.18, -23.33],
  ], 10);
  assert.equal(curva.length, 21);
  assert.deepEqual(curva[0], [-51.16, -23.31]);
  assert.deepEqual(curva[curva.length - 1], [-51.18, -23.33]);
});

test('centroidesDistritos e criarMascaraMunicipal produzem GeoJSON válido', () => {
  const sample = {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        properties: { id: 'sede', nome: 'Distrito Sede' },
        geometry: {
          type: 'Polygon',
          coordinates: [
            [
              [-51.2, -23.3],
              [-51.1, -23.3],
              [-51.1, -23.4],
              [-51.2, -23.4],
              [-51.2, -23.3],
            ],
          ],
        },
      },
    ],
  };

  const centroides = centroidesDistritos(sample);
  assert.equal(centroides.features.length, 1);
  assert.equal(centroides.features[0].properties.nome, 'SEDE');
  assert.ok(Math.abs(centroides.features[0].geometry.coordinates[0] - -51.15) < 1e-6);

  const mascara = criarMascaraMunicipal(sample);
  assert.equal(mascara.features.length, 1);
  assert.equal(mascara.features[0].geometry.coordinates.length, 2);
});

test('passaporte rejeita datas XSS no localStorage, filtra IDs inválidos e calcula níveis', () => {
  const prevWindow = globalThis.window;
  const mockLocal = criarStorageMock();
  globalThis.window = { localStorage: mockLocal, sessionStorage: criarStorageMock() };

  try {
    mockLocal.setItem(
      'visite-londrina-passaporte-v1',
      JSON.stringify({
        visitados: {
          'lago-igapo': '2026-12-10',
          'catedral-metropolitana': '"><img src=x onerror=alert(1)>',
          'id-inexistente': '2026-12-10',
        },
      }),
    );

    const idsValidos = new Set(['lago-igapo', 'catedral-metropolitana']);
    const estado = carregarPassaporte(idsValidos);
    assert.deepEqual(estado.visitados, { 'lago-igapo': '2026-12-10' });

    const { estado: aposRemover, carimbado: c1 } = alternarCarimbo(estado, 'lago-igapo');
    assert.equal(c1, false);
    assert.deepEqual(aposRemover.visitados, {});

    const { estado: aposAdd, carimbado: c2 } = alternarCarimbo(aposRemover, 'catedral-metropolitana', 'bad-date');
    assert.equal(c2, true);
    assert.match(aposAdd.visitados['catedral-metropolitana'], /^\d{4}-\d{2}-\d{2}$/);

    // JSON corrompido nunca derruba o app
    mockLocal.setItem('visite-londrina-passaporte-v1', '{corrompido');
    assert.deepEqual(carregarPassaporte(idsValidos), { visitados: {} });

    assert.equal(nivelViajante(0, 47).titulo, 'Recém-Chegado à Estação');
    assert.equal(nivelViajante(5, 47).titulo, 'Viajante da Pequena Londres');
    assert.equal(nivelViajante(12, 47).titulo, 'Desbravador da Terra Roxa');
    assert.equal(nivelViajante(20, 47).proximaMeta, 47);
  } finally {
    globalThis.window = prevWindow;
  }
});
