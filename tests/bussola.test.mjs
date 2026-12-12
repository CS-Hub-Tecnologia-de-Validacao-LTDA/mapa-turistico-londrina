import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { preparar } from '../scripts/lugares.mjs';
import { cidadeSlug, contexto, medir, proximos, sugestoes, temas } from '../scripts/bussola.mjs';

const ler = n => JSON.parse(readFileSync('src/data/'+n+'.json','utf8'));
const mapa = arr => new Map(arr.map(a => [a.id,a]));
const ld = readFileSync('index.html','utf8').includes('data-atlas="londrina"');
const lugares = mapa(ler('atrativos'));
const fotos = mapa(ler('fotos').fotos);
const lista = preparar({ler,ld,lugares,fotos});
const rede = contexto({ler,ld,lista});

test('pontos cardeais, arredondamento e ausência de direção para pontos coincidentes',()=>{
  const inicio = [-51,-23];
  assert.equal(medir(inicio,inicio).rumo,null);
  assert.equal(medir(inicio,[-51,-22]).texto,'≈ 111 km · norte');
  assert.equal(medir(inicio,[-51.01,-23]).rumo,270);
  assert.equal(medir(inicio,[-51,-23.001]).texto,'≈ 100 m · sul');
  assert.equal(medir(inicio,[-50.99,-23]).rumo,90);
});

test('cada referência pública tem seu endereço e coordenadas',()=>{
  assert.equal(cidadeSlug('São João do Ivaí'),'sao-joao-do-ivai');
  if (ld) {
    assert.equal(rede.origens.length,lista.filter(t=>!t.estudo).length);
    assert(!rede.origens.some(o=>o.slug==='salto-apucaraninha'));
  } else {
    assert.equal(rede.origens.length,399);
    assert.deepEqual(new Set(Object.keys(ler('sedes-ibge'))),new Set(rede.origens.map(o=>String(o.ibge))));
    assert.equal(rede.origens.find(o=>o.slug==='londrina').ibge,4113700);
    const cidades = new Set(rede.origens.map(o=>o.nome));
    for (const t of lista) assert(cidades.has(t.a.cidade));
  }
});

test('cada combinação respeita a cidade, o tema, o acesso e as paradas do bilhete',()=>{
  const elegiveis = new Set(rede.disponiveis.map(t=>t.id));
  for (const origem of rede.origens) {
    const grupos = proximos(rede,origem);
    assert.equal(grupos.length,temas.length);
    const previas = sugestoes(grupos,ld);
    assert.equal(previas.length,temas.length);
    for (const [i,g] of grupos.entries()) {
      const aceita = temas[i][2];
      assert.equal(g.id,temas[i][0]);
      const primeiro = g.destaques[0];
      const fora = !ld && primeiro.t.a.cidade !== origem.nome && !primeiro.t.titulo.endsWith(' de '+primeiro.t.a.cidade);
      const destino = primeiro.t.titulo + (fora ? ' · ' + primeiro.t.a.cidade : '');
      assert.equal(previas[i], destino + ' · ' + medir(origem.coords,primeiro.t.a.coords).texto.split(' · ')[0]);
      if (g.id==='verde') assert(g.destaques.every(p=>!/shopping|moringao/.test(p.t.id)));
      if (g.id==='gratis') assert(g.destaques.every(p=>p.t.a.acesso==='Gratuito'));
      assert.equal(new Set(g.destaques.map(p=>p.t.id)).size,5);
      const locais = ld?[]:rede.disponiveis.filter(t=>t.a.cidade===origem.nome && aceita(t.a));
      for (const [j,p] of g.destaques.entries()) {
        assert.equal(p.local,j<locais.length);
        assert(aceita(p.t.a) && !p.t.estudo && p.t.id!==origem.slug);
        assert(Number.isFinite(p.km) && p.km>=0);
        assert(p.rumo===null || (p.rumo>=0 && p.rumo<360));
      }
      assert(g.passeios.length>0 && g.passeios.length<=3);
      assert.equal(new Set(g.passeios.map(x=>x.p.t.id)).size,g.passeios.length);
      for (const {r,p} of g.passeios) {
        assert(!r.somenteLeitura && r.paradas.includes(p.t.id) && r.paradas.every(id=>elegiveis.has(id)));
        assert(aceita(p.t.a) && p.t.id!==origem.slug);
        assert(p.t.rotasAqui.some(x=>x.id===r.id));
      }
    }
  }
});
