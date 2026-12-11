import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { abreAtlas, lerEndereco } from '../src/lib/destino.ts';
import { memoriaDaFicha } from '../src/lib/memoria.ts';

const dados = nome => JSON.parse(readFileSync('src/data/'+nome+'.json','utf8'));
const guias = dados('passeios');
const rotas = new Map(dados('roteiros').map(r=>[r.id,r]));
const locais = new Map(dados('atrativos').map(a=>[a.id,a]));
const fotos = new Map(dados('fotos').fotos.map(f=>[f.id,f]));

test('a capa oferece todos os roteiros uma vez, cada um com pergunta e percurso irmão',()=>{
  assert.match(readFileSync('index.html','utf8'),/href="\/passeios\/"/);
  assert.equal(guias.length,rotas.size);
  assert.deepEqual(new Set(guias.map(g=>g.id)),new Set(rotas.keys()));
  assert.equal(new Set(guias.map(g=>g.pergunta)).size,guias.length);
  for (const g of guias) {
    assert.ok(g.titulo && g.convite && g.grupo && g.tempo && g.outra);
    assert.match(g.pergunta,/[.?!]$/);
    assert.match(g.irma,/^[a-z0-9_-]+$/);
    const url = lerEndereco('https://guia.example/passeios/'+g.id+'/#guardados');
    assert.equal(abreAtlas(url.searchParams),false);
    assert.equal(lerEndereco('https://guia.example/roteiro/'+g.id+'/').searchParams.get('roteiro'),g.id);
  }
});

test('cada fotografia corresponde a uma das paradas e tem crédito e fonte',()=>{
  for (const g of guias) {
    if (!g.capa) {
      assert.ok(['rota-cafes-especiais','sabores-imigrantes-autoral'].includes(g.id));
      continue;
    }
    const f=fotos.get(g.capa);
    assert.ok(f && rotas.get(g.id).paradas.includes(f.espaco),g.id);
    assert.ok(f.autor && f.licenca && f.licencaUrl && f.origem && f.legenda);
    assert.ok(existsSync('public/'+f.arquivo));
  }
});

test('percursos de leitura ficam no grupo escolar e as memórias abrem em Londrina',()=>{
  const paginas = new Set();
  for (const g of guias) {
    const r=rotas.get(g.id);
    for (const id of r.paradas) {
      assert.ok(locais.has(id),id);
      if (r.somenteLeitura || locais.get(id).modoLeitura) assert.equal(g.grupo,'Com a turma');
      const link=memoriaDaFicha(id);
      if (link) {
        assert.match(link,/^https:\/\/teamolondrina\.com\.br\/memoria\/[a-z-]+\/$/);
        paginas.add(link);
      }
    }
  }
  assert.ok(paginas.has('https://teamolondrina.com.br/memoria/estacao/'));
});
