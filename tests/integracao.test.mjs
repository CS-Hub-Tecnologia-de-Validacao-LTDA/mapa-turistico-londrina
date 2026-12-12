import test from 'node:test';
import assert from 'node:assert/strict';
import pontos from '../src/data/atrativos.json' with { type:'json' };
import roteiros from '../src/data/roteiros.json' with { type:'json' };
import pares from '../src/data/atlas-irmaos.json' with { type:'json' };
import percursos from '../src/data/percursos-irmaos.json' with { type:'json' };
import { destino, normalizar, ponte, relevancia, lembrar, ultimaParada } from '../src/lib/viagem.ts';
import { IDS_LEITURA, carregarPassaporte, alternarCarimbo, diaLocal, dataRegistro } from '../src/lib/passaporte.ts';

const ids = new Set(pontos.map(p=>p.id));
const leitura = pontos.find(p=>p.modoLeitura).id;
const visita = pontos.find(p=>!p.modoLeitura).id;
const memoria = new Map();
globalThis.window = {localStorage:{
  getItem(k){return memoria.get(k) ?? null},
  setItem(k,v){memoria.set(k,v)}
}};

test('fichas de leitura têm o mesmo recorte na edição e no mapa',()=>{
  assert.deepEqual(IDS_LEITURA,new Set(pontos.filter(p=>p.modoLeitura).map(p=>p.id)));
});

test('registros v1 mantêm datas e são legíveis pela versão anterior',()=>{
  const visitados = {[visita]:'2026-11-23',[leitura]:'2024-05-20'};
  const chave = ids.has('museu-historico') ? 'visite-londrina-passaporte-v1' : 'te-amo-parana-passaporte-v1';
  memoria.set(chave, JSON.stringify({visitados}));
  const estado=carregarPassaporte(ids);
  assert.deepEqual(estado.visitados,{[visita]:visitados[visita]});
  assert.equal(dataRegistro(estado,leitura),'2024-05-20');
  const res=alternarCarimbo(estado,visita);
  assert.ok(res.salvo && !res.carimbado);
  assert.deepEqual(JSON.parse(memoria.get(chave)),{visitados:{[leitura]:'2024-05-20'}});
  assert.equal(alternarCarimbo(res.estado,leitura).carimbado,false);
  assert.equal(alternarCarimbo(carregarPassaporte(),leitura,'2025-10-10').estado.leituras[leitura],'2025-10-10');
  assert.equal(diaLocal(new Date('2026-12-12T02:59:00Z')),'2026-12-11');
});

test('bloqueio de gravação preserva o estado anterior',()=>{
  const storage=window.localStorage;
  try {
    window.localStorage={getItem(){throw Error()},setItem(){throw Error()}};
    const anterior=carregarPassaporte();
    const r=alternarCarimbo(anterior,leitura);
    assert.ok(!r.salvo && !r.carimbado);
    assert.equal(r.estado,anterior);
  } finally {window.localStorage=storage}
});

test('os dois sentidos da ponte aceitam somente os percursos de cada parada',()=>{
  for(const [pr,ld] of Object.entries(pares)){
    const id=ids.has(pr)?pr:ld;
    assert.ok(ids.has(id));
    assert.deepEqual(percursos[id].toSorted(),roteiros.filter(r=>r.paradas.includes(id)).map(r=>r.id).toSorted());
    for(const [a,b] of [[pr,ld],[ld,pr]]) for(const passeio of [null,...percursos[a]]) for(const mapa of [false,true]){
      const ida=new URL(ponte(a,passeio,new URLSearchParams('q=privado'),mapa).href);
      assert.equal(ida.hostname,b===ld?'teamolondrina.com.br':'teamoparana.com.br');
      assert.ok(!ida.href.includes('privado'));
      const volta=new URL(ponte(b,null,ida.searchParams,false).href);
      assert.equal(volta.searchParams.get(mapa?'roteiro':'passeio'),passeio);
      if(mapa) assert.equal(volta.searchParams.get('lugar'),a);
      else assert.equal(volta.pathname,'/lugar/'+a+'/');
    }
  }
  assert.equal(ponte('externo',null,new URLSearchParams(),false),undefined);
  assert.equal(ponte('museu-historico',null,new URLSearchParams('dePasseio=https://example.org'),false).volta,false);
});

test('a retomada não aceita endereços externos e mantém o marcador de cada bilhete',()=>{
  assert.equal(destino({tipo:'lugar',id:'../outra-pagina',nome:'x'}),'');
  assert.equal(destino({tipo:'//externo',id:'a',nome:'x'}),'');
  lembrar({tipo:'lugar',id:visita,passeio:'caminhada',nome:'Visita'});
  lembrar({tipo:'viagem',id:'capitulo',nome:'Outra parada'});
  assert.equal(ultimaParada('caminhada'),visita);
});

test('busca combina palavras em qualquer ordem e prioriza nomes',()=>{
  const nome=normalizar('Lago Igapó II');
  for(const termo of ['Igapó Lago','lago igapo','igapo, LAGO']){
    assert.ok(relevancia([nome],nome,normalizar(termo))<3);
  }
  assert.equal(relevancia([nome],nome,'igapo jardim'),-1);
  assert.equal(relevancia([nome],nome,nome),0);
});
