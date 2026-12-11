import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { colecao } from '../scripts/atlas.mjs';
import { prancha } from '../scripts/cartografia.mjs';
import { abreAtlas, lerEndereco } from '../src/lib/destino.ts';

const ler=n=>JSON.parse(readFileSync('src/data/'+n+'.json','utf8'));
const capa=readFileSync('index.html','utf8');
const ld=capa.includes('data-atlas="londrina"');
const lugares=new Map(ler('atrativos').map(a=>[a.id,a]));
const fotos=new Map(ler('fotos').fotos.map(f=>[f.id,f]));
const {imagens,locais,circulos}=colecao({ler,lugares,fotos,ld});

test('todas as fotos abrem pelo atlas leve, com créditos e sem o mapa WebGL',()=>{
  assert.match(capa,/href="\/atlas\/"/);
  assert.equal(imagens.length,fotos.size);
  assert.deepEqual(new Set(imagens.map(f=>f.id)),new Set(fotos.keys()));
  for(const f of imagens) {
    assert.ok(existsSync('public/'+f.arquivo));
    assert.ok(f.legenda && f.licenca && f.autor && f.origem && f.licencaUrl);
    const url=lerEndereco('https://guia.example/atlas/#'+f.id);
    assert.equal(abreAtlas(url.searchParams),false);
    assert.equal(lugares.get(f.espaco).id,f.espaco);
  }
});

test('o mapa cobre as imagens uma única vez e não localiza registros de estudo',()=>{
  assert.doesNotMatch(prancha(ld),/NaN|undefined/);
  const ids=circulos.flatMap(g=>g.locais.flatMap(l=>l.fotos));
  assert.equal(new Set(ids).size,ids.length);
  for(const l of locais){
    const a=lugares.get(l.id);
    if (a.modoLeitura || /apucaraninha/.test(l.id) || /restrito/i.test(a.acesso)) {
      assert.equal(l.xy,null);
      assert.equal(l.passeio,undefined);
      assert.ok(l.fotos.every(id=>!ids.includes(id)));
    } else assert.ok(l.fotos.every(id=>ids.includes(id)));
  }
  for (const [i,g] of circulos.entries()) {
    assert.equal(g.total,g.locais.flatMap(l=>l.fotos).length);
    for (const b of circulos.slice(i+1)) assert.ok(Math.hypot(g.x-b.x,g.y-b.y)>=54);
  }
});
