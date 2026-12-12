import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { distanciaKm } from '../src/lib/geo.ts';

const base = '/bussola/';
const ibge = 'https://geoftp.ibge.gov.br/organizacao_do_territorio/estrutura_territorial/localidades/Localidades_do_Brasil/2022/';
export const cidadeSlug = nome => nome.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/-$/,'');
const n = x=>String(x).padStart(2,'0');
const orientacao = ['norte','nordeste','leste','sudeste','sul','sudoeste','oeste','noroeste'];
export const temas = [
  ['tudo','Todos',()=>true],
  ['verde','Ao ar livre',a=>a.categoria==='natureza' || (a.categoria==='lazer' &&
    (!!a.cidade || ['aterro-igapo','zerao','praca-dos-viajantes'].includes(a.id)))],
  ['memoria','Memória',a=>['patrimonio','cultura'].includes(a.categoria) ||
    ['cmb-parque-historico-carambei','cst-moinho-castrolanda','gpv-museu-entre-rios','heimtal','capela-divino-espirito-santo','venda-dos-pretos'].includes(a.id)],
  ['mesa','À mesa',a=>['boemia','sabores'].includes(a.categoria) ||
    ['sjp-caminho-do-vinho','bit-enoturismo','cafe-colonial-vila-da-nata'].includes(a.id)],
  ['gratis','Grátis',a=>a.acesso==='Gratuito' && !a.comercial],
];

export function medir(de,ate) {
  const km=distanciaKm(de,ate);
  if (km<.05) return {km,rumo:null,texto:'Menos de 50 m'};
  const rad=Math.PI/180;
  const d=(ate[0]-de[0])*rad, lat1=de[1]*rad, lat2=ate[1]*rad;
  const y=Math.sin(d)*Math.cos(lat2);
  const x=Math.cos(lat1)*Math.sin(lat2)-Math.sin(lat1)*Math.cos(lat2)*Math.cos(d);
  const rumo=(Math.round(Math.atan2(y,x)/rad)+360)%360;
  const texto=km<.975 ? Math.round(km*20)*50+' m' : km.toFixed(km<10?1:0).replace('.',',')+' km';
  return {km,rumo,texto:'≈ '+texto+' · '+orientacao[Math.round(rumo/45)%8]};
}

// As distâncias partem de uma referência pública. Nenhum dado do visitante vai para o servidor.
export function contexto({ler,lista,ld}) {
  const disponiveis=lista.filter(t=>!t.estudo);
  const regioes=new Map(ler('regioes').map(r=>[r.id,r.nomeCurto]));
  // IBGE, Localidades do Brasil 2022, BR_localidades_2022.gpkg em Localidades_Brasil_gpkg.zip.
  // SELECT CD_MUN, LONG_LOCALIDADE, LAT_LOCALIDADE FROM BR_localidades_2022
  // WHERE CD_UF='41' AND CT_LOCALIDADE='Cidade' (chave, longitude e latitude em graus).
  const sedes=ld?{}:ler('sedes-ibge');
  const origens=ld ? disponiveis.map(t=>({
    slug:t.id,nome:t.titulo,completo:t.a.nome,area:regioes.get(t.a.regiao),coords:t.a.coords,
  })):ler('municipios').map(m=>({
    slug:cidadeSlug(m.nome),nome:m.nome,area:m.imediata,coords:sedes[m.id],ibge:m.id,
  }));
  const slugs=new Set(origens.map(o=>o.slug));
  assert.equal(slugs.size,origens.length);
  if (!ld) assert.equal(slugs.size,399);
  for (const o of origens) {
    assert.match(o.slug,/^[a-z0-9-]+$/);
    const [x,y]=o.coords;
    assert(x>=-55&&x<=-48&&y>=-27&&y<=-22,o.nome);
  }
  const roteiros=new Map(ler('roteiros').map(r=>[r.id,r]));
  const aptos=new Set(disponiveis.map(t=>t.id));
  const rotas=ler('passeios').map(p=>({...p,...roteiros.get(p.id)}))
    .filter(r=>!r.somenteLeitura && r.paradas.every(id=>aptos.has(id)));
  return {origens:origens.sort((a,b)=>a.nome.localeCompare(b.nome,'pt-BR')),disponiveis,rotas,ld};
}

export function proximos({disponiveis,rotas,ld},origem) {
  const lista=disponiveis.filter(t=>!ld||t.id!==origem.slug)
    .map(t=>({t,local:!ld&&t.a.cidade===origem.nome,...medir(origem.coords,t.a.coords)}))
    .sort((a,b)=>Number(b.local)-Number(a.local)||a.km-b.km||a.t.id.localeCompare(b.t.id));
  return temas.map(([id,nome,aceita])=>{
    const pontos=lista.filter(({t})=>aceita(t.a));
    // A chamada fotográfica respeita a sede escolhida, inclusive se só houver gravura.
    const destaques=pontos.slice(0,5);
    const indice=destaques.findIndex(p=>p.local===destaques[0].local&&p.t.fotosAqui.length);
    if (indice>0) destaques.unshift(...destaques.splice(indice,1));
    const vistos=new Set();
    const opcoes=rotas.map(r=>({r,p:pontos.find(p=>r.paradas.includes(p.t.id))}))
      .filter(x=>x.p).sort((a,b)=>Number(b.p.local)-Number(a.p.local)||a.p.km-b.p.km);
    const passeios=opcoes.filter(({p})=>{
      if (vistos.has(p.t.id)) return false;
      vistos.add(p.t.id);
      return true;
    }).slice(0,3);
    return {id,nome,destaques,passeios};
  });
}

// Usar a escolha editorial da página de chegada, que pode priorizar uma foto.
// Só o texto vai para o índice, sem coordenadas, imagens ou um segundo cálculo.
export function sugestoes(grupos,ld) {
  return grupos.map(({destaques:[{t,texto,local}]})=>{
    const outraCidade=!ld && !local && !t.titulo.endsWith(' de '+t.a.cidade);
    const onde=outraCidade?' · '+t.a.cidade:'';
    return t.titulo+onde+' · '+texto.split(' · ')[0];
  });
}

// O círculo invisível de raio 84 centraliza a caixa da agulha assimétrica no pino.
function rosa() {
  const pontas=Array.from({length:8},(_,i)=>`<g transform="rotate(${i*45}) scale(${i%2?.68:1})">
    <path d="M0-77 11-10 0 0Z" fill="#ac6836"/><path d="M0-77 -11-10 0 0Z" fill="#f9dfab"/></g>`);
  return `<svg aria-hidden="true" class="bs-rosa" viewBox="-125 -125 250 250" xmlns="http://www.w3.org/2000/svg">
   <circle r="121" fill="#e1b875" stroke="#5b311d" stroke-width="2"/>
   <circle r="116" fill="#fff2d9" stroke="#835332" stroke-width="2"/>
   <g stroke="#60402a" fill="none">
     <circle r="112"/><circle r="105" stroke-width="9" stroke-dasharray="1.06 3.52" transform="rotate(-90)"/>
     <circle r="104" stroke-width="14" stroke-dasharray="2 25.23" transform="rotate(-90)"/>
     <circle r="74"/><circle r="54" stroke-dasharray="1 4"/><circle r="49"/>
     ${pontas.join('')}
   </g>
   <g fill="#22423a" text-anchor="middle" font-family="Georgia,serif" font-size="21" font-weight="bold">
     <text y="-79" fill="#92351f">N</text><text x="87" y="7">L</text><text y="95">S</text><text x="-87" y="7">O</text>
   </g>
   <g class="bs-agulha"><circle r="84" fill="none"/><path fill="#183e38" d="M0 76 -9 0 0-7 9 0Z"/><path fill="#b6381a" d="M0-82 10 2 0-3-10 2Z"/>
     <path d="M0-82 10 2 0-3Z" fill="#872312"/><circle r="8" fill="#ffc97c" stroke="#6b3414" stroke-width="3"/></g>
  </svg>`;
}

export async function bussola(ctx,lista,gravuras) {
  const {ld,local,h,publicar}=ctx;
  const rede=contexto({...ctx,lista});
  const {origens}=rede;
  const css=readFileSync('src/styles/bussola.css','utf8');
  const estilo='/assets/bussola-'+createHash('sha256').update(css).digest('hex').slice(0,12)+'.css';
  writeFileSync('dist'+estilo,css);
  const irma=ld?'https://teamoparana.com.br/bussola/londrina/':'https://teamolondrina.com.br/bussola/';
  const cruzar=ld?'Sair de Londrina pelo Paraná':'Explorar Londrina por dentro';
  const cabeca=`<nav class="bs-nav" aria-label="Caderno de viagem"><a href="/">← Te Amo ${local}</a><a href="/passeios/">Passeios</a>
    <button hidden type="button" id="enviar">Compartilhar</button><span role="status" id="aviso-envio"></span></nav>`;
  const rodape=`<footer class="bs-fim"><a href="/lugares/">Todos os lugares</a><a href="/atlas/">Atlas de fotos</a><a href="${irma}">${cruzar} ↗</a></footer>`;
  const atalhos=ld?['museu-historico','aterro-igapo','campus-uel','warta']:['londrina','curitiba','foz-do-iguacu','castro'];
  const titulo='De onde você sai?';
  const descricao=ld?'Escolha um lugar de Londrina para descobrir o que há por perto.':'Escolha uma das 399 cidades e encontre lugares e passeios a partir dela.';
  const termo=ld?'lugar':'cidade';
  const caminho=o=>base+o.slug+'/';
  const filtros=`<div class="bs-temas" hidden role="group" aria-label="Tipo de lugar">
          ${temas.map(([id,nome])=>`<button type="button" data-tema-bs="${id}">${nome}</button>`).join('')}
        </div>`;
  const grupos=new Map(origens.map(o=>[o,proximos(rede,o)]));
  const entrada=o=>`<a href="${caminho(o)}" data-opcao="${h([o.nome,o.completo,o.area].join(' '))}"
    data-ideias="${h(JSON.stringify(sugestoes(grupos.get(o),ld)))}">
    <strong>${h(o.nome)}</strong><small>${ld?'':'Região de '}${h(o.area)}</small><b aria-hidden="true">→</b></a>`;
  const indice=`<main id="edicao" class="bussola" data-bussola="indice">
    <header class="bs-tinta">${cabeca}
      <div class="bs-convite">
        <div><span class="bs-mono">Bússola de viagem · ${origens.length} ${ld?'lugares':'municípios'}</span>
          <h1>De onde<br>você sai?</h1><p>${descricao}</p>
        </div>${rosa()}
      </div>
      ${filtros}
    </header>
    <section class="bs-escolher">
      <form hidden role="search"><label for="bs-busca">Ponto de partida</label>
        <div><input id="bs-busca" autocomplete="off" type="search" placeholder="${ld?'Museu, Igapó…':'Digite sua cidade'}" maxlength="85">
        <button type="submit">Ir →</button></div>
        <small role="status"></small>
      </form>
      <nav class="bs-atalhos" aria-label="Sugestões de partida">${atalhos.map(id=>{
        const o=origens.find(o=>o.slug===id);
        return `<a href="${caminho(o)}">${h(o.nome)}</a>`;
      }).join('')}</nav>
      <p hidden class="bs-aviso">${ld?'Cada ponto traz uma ideia de passeio e a distância em linha reta até lá.':'As distâncias partem da sede de cada cidade, em linha reta. A sugestão pode ficar em outro município.'}</p>
      <div class="bs-opcoes">${origens.map(entrada).join('')}</div>
    </section>${rodape}
  </main>`;
  await publicar('bussola','','Bússola de viagem',titulo,descricao,local,undefined,{html:indice,estilo});
  const credito=f=>f?`<a href="${h(f.origem)}" rel="noopener" target="_blank">${h(f.autor)}</a> · <a href="${h(f.licencaUrl)}" rel="noopener" target="_blank">${h(f.licenca)}</a> · recorte`:'Ilustração temática · Te Amo '+local;
  const localidade=t=>ld?t.regiao:t.a.cidade;
  const cartao=({t,texto,rumo},i)=>{
    const f=t.fotosAqui[0];
    return `<article data-alvo="${t.id}" data-graus="${rumo??''}">
      <figure>
        <a href="/lugar/${t.id}/" aria-label="Conhecer ${h(t.a.nome)}">
          <img ${i===0?'fetchpriority="high"':''} src="${f?'/'+h(f.arquivo):gravuras.get(t.a.categoria)}" alt="${f?h(f.legenda):''}">
        </a><figcaption>${credito(f)}</figcaption>
      </figure>
      <div class="bs-local">
        <span class="bs-mono">${h(localidade(t))} · ${h(t.categoria)}</span>
        <h2>${h(t.titulo)}</h2>
        <p class="bs-km">${texto} <small>${ld?'em linha reta':'em linha reta desde a sede'}</small></p>
        <p>${h(t.a.resumo)}</p>
        <p class="bs-tempo">${h(t.a.acesso)} · ${h(t.a.tempoVisita)}<span hidden data-visitado> · Carimbado</span></p>
        <a class="bs-ir" href="/lugar/${t.id}/">Conhecer o lugar →</a>
        ${!ld&&t.irma?`<a class="bs-perto" href="https://teamolondrina.com.br/bussola/${t.irma}/">Explorar os arredores no Te Amo Londrina →</a>`:''}
      </div>
    </article>`;
  };
  const folha=({id,destaques,passeios})=>`<div data-folha-bs="${id}">
    <div class="bs-cenas">${destaques.map((p,i)=>i?`<template>${cartao(p,i)}</template>`:cartao(p,i)).join('')}</div>
    <div class="bs-fita" role="group" aria-label="Sugestões de lugares">${destaques.map(({t,texto},i)=>`<a href="/lugar/${t.id}/" data-troca="${i}"><span>${n(i+1)}</span>
      <b>${h(t.titulo)}</b><small>${h(localidade(t))} · ${texto}</small></a>`).join('')}</div>
    ${passeios.length?`<section class="bs-rotas"><h2>Entre pelo caminho</h2>
      <p>${id==='tudo'?'Escolha uma parada para entrar no roteiro ou abra o passeio completo.':'O tema vale para a parada indicada. O passeio pode incluir outros tipos de lugar.'} A distância em linha reta vai até a parada.${id==='gratis'?' Algumas visitas podem ter custo.':''}</p>
      ${passeios.map(({r,p})=>`<article>
        <div><span class="bs-mono">Passeio · ${h(r.tempo)}</span><h3><a href="/passeios/${r.id}/">${h(r.titulo)} →</a></h3>
        <p>${h(r.convite)}</p></div>
        <a href="/lugar/${p.t.id}/?passeio=${r.id}"><small>Parada ${n(r.paradas.indexOf(p.t.id)+1)} de ${n(r.paradas.length)} · ${h(localidade(p.t))}</small>
          <strong>${h(p.t.titulo)} →</strong><small>${p.texto}</small></a></article>`).join('')}
    </section>`:''}
  </div>`;

  for (const o of origens) {
    const opcoes=grupos.get(o);
    const [inicial,...outras]=opcoes;
    const {t,rumo}=inicial.destaques[0];
    const daCidade=ld?[]:lista.filter(t=>t.a.cidade===o.nome);
    const temVisita=daCidade.some(t=>!t.estudo);
    const html=`<main id="edicao" class="bussola" data-bussola="partida">
      <header class="bs-tinta">${cabeca}
        <div class="bs-origem"><div><span class="bs-mono">Bússola · Ponto de partida</span><h1>${h(o.nome)}</h1></div>
          <a href="${base}">Trocar ${termo} →</a></div>
        ${filtros}
      </header>
      <div class="bs-palco">
        <div class="bs-relogio${rumo===null?' bs-sem-rumo':''}" style="--rumo:${rumo??0}deg">${rosa()}</div>
        <div class="bs-setas" hidden><button data-passo-bs="-1" aria-label="Sugestão anterior">←</button>
          <span role="status" aria-atomic="true"></span><button data-passo-bs="1" aria-label="Próxima sugestão">→</button>
        </div>
        <div class="bs-painel">${folha(inicial)}</div>
        ${outras.map(l=>`<template data-grupo-bs="${l.id}">${folha(l)}</template>`).join('')}
      </div>
      <aside class="bs-orientacao">
        ${ld?`<a href="/lugar/${o.slug}/">Ver o ponto de partida · ${h(o.nome)} →</a>`:
          `<p>${!temVisita?'Ainda não há visitas cadastradas nesta cidade. As sugestões ficam em outros municípios. ':''}
          ${daCidade.length?`<a href="/lugares/?busca=${encodeURIComponent(o.nome)}">Consultar o acervo de ${h(o.nome)} →</a>`:''}</p>
          <a href="/?cidade=${o.ibge}">Investigar ${h(o.nome)} em aula →</a>`}
        <p>Direção e distância aproximadas ${ld?'a partir do lugar escolhido':`a partir da sede municipal indicada pelo <a href="${ibge}" target="_blank" rel="noopener">IBGE · Censo 2022</a>`}.
          O trajeto por ruas ou estradas pode ser mais longo. Confira o acesso antes de sair.</p>
      </aside>${rodape}
    </main>`;
    const nome='Saindo de '+o.nome;
    const resumo='A partir de '+o.nome+', descubra '+t.a.nome+' e outras paradas. Explore por tema na bússola do Te Amo '+local+'.';
    await publicar('bussola',o.slug,'Bússola  /  '+local,nome,resumo,t.titulo+(ld?'':' · '+t.a.cidade),t.fotosAqui[0],{html,estilo});
  }
}
