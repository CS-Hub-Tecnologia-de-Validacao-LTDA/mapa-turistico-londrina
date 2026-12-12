import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { preparar } from '../scripts/lugares.mjs';

const ler = n=>JSON.parse(readFileSync('src/data/'+n+'.json','utf8'));
const mapa = arr=>new Map(arr.map(a=>[a.id,a]));
const ld=readFileSync('index.html','utf8').includes('data-atlas="londrina"');
const fotos=mapa(ler('fotos').fotos);
const lugares=mapa(ler('atrativos'));
const retratos=preparar({ler,fotos,lugares,ld});

test('cada registro tem texto e só leva imagens do próprio acervo local',()=>{
  assert.equal(retratos.length,lugares.size);
  const vistos=new Set();
  for (const t of retratos) {
    assert(t.titulo && t.d.voceSabia && t.d.dicaPratica && t.d.porQueVisitar);
    for (const f of t.fotosAqui) {
      assert.equal(f.espaco,t.id);
      assert(f.legenda && f.autor && f.licencaUrl && f.origem && f.alterada);
      assert(!vistos.has(f.id));
      vistos.add(f.id);
    }
  }
  assert.deepEqual(vistos,new Set(fotos.keys()));
});

test('os registros de leitura não recebem localização nem roteiro de visita',()=>{
  const reservados=retratos.filter(t=>t.a.modoLeitura || /restrito/i.test(t.a.acesso));
  assert(reservados.length);
  for (const t of reservados) {
    assert(t.estudo && !t.xy && t.rotasAqui.every(r=>r.somenteLeitura),t.id);
  }
});

test('a sequência dos bilhetes e as correspondências entre as duas edições são preservadas',()=>{
  const porId=mapa(retratos);
  for (const [pr,lo] of Object.entries(ler('atlas-irmaos'))) {
    assert.equal(porId.get(ld?lo:pr).irma,ld?pr:lo);
  }
  for (const r of ler('roteiros')) {
    for (const id of r.paradas) {
      const t=porId.get(id);
      const rota=t.rotasAqui.find(p=>p.id===r.id);
      assert(rota?.irma && rota.outra && rota.titulo,r.id+' / '+id);
      assert.deepEqual(r.paradas,rota.paradas);
    }
  }
});
