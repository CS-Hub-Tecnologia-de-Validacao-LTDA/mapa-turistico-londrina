import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { memoriaDaFicha } from '../src/lib/memoria.ts';
import { memorias } from '../scripts/memorias.mjs';
const ler = id=>JSON.parse(readFileSync('src/data/'+id+'.json','utf8'));
const porId = itens=>new Map(itens.map(a=>[a.id,a]));

test('o Memorial oferece três leituras autorais, com fontes e sem reproduzir placas',async()=>{
  const lugares=porId(ler('atrativos')), fotos=porId(ler('fotos').fotos);
  const ficha=lugares.get('memorial-do-pioneiro');
  assert.match(ficha.voceSabia,/Pioneiro Desconhecido/);
  assert.doesNotMatch(JSON.stringify(ficha),/primeiro totem|primeira (coluna|placa)|Desbravador Desconhecido/i);
  assert.equal(memoriaDaFicha(ficha.id),'https://teamolondrina.com.br/memoria/memorial/');
  const folhas=new Set();
  await memorias({ler,h:String,fotos,lugares,publicar:async(tipo,slug,serie,titulo,descricao,etiqueta,foto,{html})=>{
    assert(!folhas.has(slug));
    folhas.add(slug);
    assert(html.includes('data-folha="'+slug+'"'));
    if (slug!=='memorial') return;
    assert(!foto && !html.includes('<img'));
    assert.equal((html.match(/type="radio"/g)||[]).length,3);
    for (const dest of ['codel.londrina.pr.gov.br','repositorio.unesp.br','blog.londrina.pr.gov.br','/memoria/arol/','/quarto-ano/memorias/','/passeios/rota-negra-e-indigena/']) assert(html.includes(dest),dest);
  }});
  assert(folhas.has('memorial') && folhas.has('arol'));
});
