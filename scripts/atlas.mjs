import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { agrupar, posicao, prancha } from './cartografia.mjs';

// Alterna distâncias, luzes e épocas antes de percorrer o restante do acervo.
const aberturaPR = ['foz-cataratas-garganta','cac-lago-capivaras','mga-catedral-noite',
  'lnd-museu-historico-2026-prado','tbg-canion-guartela-foto','cst-moinho-castrolanda',
  'pg-buraco-padre-cach','gpv-parque-lago','cwb-passeio-1900','cwb-passeio-ponte',
  'pgu-centro-historico-foto','pgu-ilha-do-mel-foto'];
const aberturaLD = ['lago-igapo-reflexos-2026-prado','museu-historico-2026-prado','museu-de-arte-2026-nakai',
  'cine-ouro-verde-palco-2026-nakai','calcadao-noturno-2026-minowa','jardim-botanico-trilha-2026-coelho',
  'campus-uel-capela-2026-truss','warta-igreja-2026-coelho','lerroville-estrada-2026-coelho',
  'lago-igapo-biguas-2026-prado','lago-igapo-entardecer-2026-prado'];

export function colecao({ler,fotos,lugares,ld}) {
  const inicio=ld?aberturaLD:aberturaPR;
  const ordem=[...new Set([...inicio,...fotos.keys()])];
  const irma=Object.entries(ler('atlas-irmaos'));
  const percursos=ler('roteiros');
  const fichas=new Map();
  const imagens=ordem.map(id=>{
    const f=fotos.get(id);
    assert(f,id);
    const {espaco,arquivo,legenda,autor,dataTexto,origem,licenca,licencaUrl,alterada}=f;
    if (!fichas.has(espaco)) {
      const a=lugares.get(espaco);
      const estudo=!!a.modoLeitura || espaco==='salto-apucaraninha' || /restrito/i.test(a.acesso);
      const outra=irma.find(par=>par[ld?1:0]===espaco)?.[ld?0:1];
      const passeio=estudo?undefined:percursos.find(r=>!r.somenteLeitura && r.paradas.includes(espaco))?.id;
      const xy=estudo?null:posicao(a.coords,ld).map(Math.round);
      if (xy) assert(xy[0]>=0 && xy[0]<=600 && xy[1]>=0 && xy[1]<=450,espaco);
      fichas.set(espaco,{id:espaco,local:a.cidade||'Londrina',nome:a.nomeCurto.replace('Hist.','Histórico'),
        xy,outra,passeio,fotos:[]});
    }
    fichas.get(espaco).fotos.push(id);
    return {id,espaco,arquivo,legenda,autor,dataTexto:id==='sms-pery-historico'?'década de 1920':dataTexto,origem,licenca,licencaUrl,alterada};
  });
  const locais=[...fichas.values()];
  const circulos=agrupar(locais);
  return {imagens,locais,circulos};
}
const seta=`<svg aria-hidden="true" width="24" height="22" viewBox="0 0 24 22" stroke="currentColor" stroke-width="1.7" fill="none"><path d="M1 11H22M14 3 22 11 14 19"/></svg>`;
const maior=`<svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8" fill="none"><path d="M2 9V2H9M15 2H22V9M22 15V22H15M9 22H2V15"/></svg>`;
function controles(sala=false) {
  return `<div class="at-controles">
    <button data-passo="-1" aria-label="Fotografia anterior">${seta}</button>
    ${sala?'<button data-auto type="button">Reproduzir</button>':''}
    <span class="at-pos"></span>
    <button data-passo="1" aria-label="Próxima fotografia">${seta}</button>
  </div>`;
}
export async function atlas(op) {
  const {h,ld,local,publicar,fotos}=op;
  const {imagens,locais,circulos}=colecao(op);
  const f=imagens[0], a=locais[0];
  const irma=ld?'Paraná':'Londrina';
  const outro=ld?'https://teamoparana.com.br':'https://teamolondrina.com.br';
  const titulo='Atlas fotográfico';
  const dados={imagens,locais,grupos:circulos.map(g=>g.locais.flatMap(l=>l.fotos))};
  const nome=l=>(ld?'':l.local+' · ')+l.nome;
  const pinos=circulos.map((g,i)=>{
    const nomes=[...new Set(g.locais.map(l=>ld?l.nome:l.local))].join(', ');
    const label=g.total+(g.total===1?' foto em ':' fotos em ')+nomes;
    return `<button type="button" aria-label="${h(label)}" title="${h(label)}" data-grupo-foto="${i}" style="left:${g.x/6}%;top:${g.y/4.5}%"><span>${g.total}</span></button>`;
  }).join('');
  // Só a imagem da conversa em exibição entra no DOM e pede rede ao outro caderno.
  const pares=op.ler('olhares').map(par=>{
    const aqui=par.imagens[ld?1:0], la=par.imagens[ld?0:1];
    assert(fotos.has(aqui.id) && /^fotos\/[\w.-]+$/.test(la.arquivo));
    const destino=outro+'/atlas/#'+la.id;
    return `<template data-par-atlas="${h(aqui.id)}">
      <div class="at-ponte">
        <a class="at-par" href="${h(destino)}"><img src="${h(outro+'/'+la.arquivo)}" referrerpolicy="no-referrer" loading="lazy" alt="${h(la.legenda)}"/></a>
        <div>
          <small>Dois olhares · ${h(aqui.cidade)} e ${h(la.cidade)}</small>
          <h2>${h(par.titulo)}</h2>
          <p>${h(par.pergunta)}</p>
          <a class="at-comparar" href="/olhares/${h(par.slug)}/">Ver lado a lado</a>
          <a class="at-comparar" href="${h(destino)}">Seguir para ${h(la.cidade)}</a>
          <div class="at-credito">${h(la.cidade)} · <a href="${h(la.origem)}" target="_blank" rel="noopener noreferrer">${h(la.autor)}</a> · <a href="${h(la.licencaUrl)}" target="_blank" rel="noopener noreferrer">${h(la.licenca)}</a> · recorte</div>
        </div>
      </div></template>`;
  }).join('');
  const css=readFileSync('src/styles/atlas.css');
  const estilo='/assets/atlas-'+createHash('sha256').update(css).digest('hex').slice(0,12)+'.css';
  writeFileSync('dist'+estilo,css);
  const html=`<main id="edicao" class="atlas" data-colecao="${outro}">
    <template id="dados-atlas">${h(JSON.stringify(dados))}</template>
    <header class="at-faixa">
      <a href="/">← Te Amo ${local}</a>
      <h1>Atlas <em>fotográfico</em></h1>
      <a class="at-irma" href="${outro}/atlas/">Te Amo ${irma} ↗</a>
    </header>
    <div class="at-livro">
      <section class="at-pagina" aria-label="Fotografia">
        <div class="at-regua"><span class="at-contagem">${local} · ${imagens.length} fotos</span><button class="at-saltar" type="button">Ver mapa <span aria-hidden="true">↓</span></button>${controles()}</div>
        <figure>
          <button class="at-visor" id="ampliar-atlas" type="button" aria-label="Ampliar fotografia e abrir projeção">
            <img src="/${h(f.arquivo)}" fetchpriority="high" alt="${h(f.legenda)}"/>
            <span>${maior} Ampliar</span>
          </button>
          <figcaption>
            <div class="at-recado" aria-live="polite" aria-atomic="true">
              <h2 data-titulo>${h(ld?a.nome:a.local)}</h2>
              <p data-legenda>${h(f.legenda)}</p>
            </div>
            <p class="at-credito" data-fonte><a href="${h(f.origem)}">${h(f.autor)}</a> · <a href="${h(f.licencaUrl)}">${h(f.licenca)}</a></p>
          </figcaption>
        </figure>
        <div class="at-links">
          <a data-ficha href="/lugar/${a.id}/">Conhecer o lugar</a>
          <a data-passeio hidden>Passeio</a>
          <a data-cronica hidden>Memória</a>
          <a data-detalhe href="/foto/${f.id}/">Ficha da foto</a>
          <button type="button" id="at-partilhar" hidden>Compartilhar</button>
        </div>
        <span class="at-credito" id="at-retorno" role="status"></span>
      </section>
      <section class="at-folha" aria-label="Explorar pelo mapa">
        <div class="at-regua"><label for="at-lugar">Escolha um lugar</label>
          <button id="at-sessao" type="button"><i aria-hidden="true"></i> Apresentação</button>
        </div>
        <div class="at-escolha">
          <select id="at-lugar" aria-label="Escolher um lugar do atlas">
            <option value="">Todo o acervo · ${imagens.length} fotos</option>
            ${[...locais].sort((a,b)=>nome(a).localeCompare(nome(b),'pt-BR')).map(l=>
            `<option value="${h(l.id)}">${h(nome(l))}${l.xy?'':' · estudo'} (${l.fotos.length})</option>`).join('')}
          </select>
          <button type="button" data-todos hidden>Ver todas</button>
        </div>
        <div class="at-mapa">${prancha(ld)}${pinos}<i id="at-alvo" hidden></i></div>
        <p class="at-instrucao" role="status">Toque nos números para ver as fotos.</p>
        <button type="button" data-estudo>Acervo para estudo · ${locais.filter(l=>!l.xy).reduce((n,l)=>n+l.fotos.length,0)} fotos</button>
        <div class="at-origem">${ld?'Limites · IPPUL, Lei 13.718 · Dados © OpenStreetMap · Detalhe em outra escala':'Limites · IBGE · Rios © OpenStreetMap'}</div>
      </section>
    </div>
    ${pares}
    <aside id="at-conversa" aria-label="Outra fotografia do mesmo tema"></aside>
    <footer class="at-fim"><a href="/?mapa=1">Mapa interativo</a><a href="/passeios/">Passeios</a><a href="/?galeria=1">Galeria</a><a class="at-irma" href="${outro}/atlas/">Atlas · ${irma} ↗</a></footer>
    <dialog class="at-sala" aria-label="Projeção fotográfica">
      <header><button type="button" data-som-atlas aria-pressed="false">Som</button>
        <span>Toque na foto para ocultar os controles</span><button data-fechar-atlas type="button" autofocus>Fechar ×</button></header>
      <div class="at-luz" aria-hidden="true"></div><button class="at-tela" aria-label="Ocultar controles" aria-pressed="false"></button>
      <div class="at-base">
        <div><h2 data-titulo></h2><p data-legenda></p><div class="at-credito" data-fonte></div></div>
        ${controles(true)}
      </div>
      <i class="at-tempo"></i>
    </dialog>
    <noscript><p>Para navegar pelo atlas, ative o JavaScript. <a href="/passeios/">Ver passeios com fotos</a></p></noscript>
  </main>`;
  await publicar('atlas','','Te Amo '+local,titulo,'Veja '+local+' em '+imagens.length+' fotografias. Escolha pelo mapa ou abra a apresentação com trilha sonora.',imagens.length+' fotos',fotos.get(f.id),{html,estilo});
}
