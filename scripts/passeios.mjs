import { preparar } from './lugares.mjs';
import assert from 'node:assert/strict';
import { renderSVG } from 'uqr';
import { createCanvas,loadImage } from '@napi-rs/canvas';
import { writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const seta = '<svg aria-hidden="true" class="bil-flecha" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M3 13 13 3M4 3h9v9"/></svg>';
const numero = n => String(n).padStart(2,'0');
const endereco = id => '/passeios/'+id+'/';

// As duas rotas gastronômicas sem fotografia recebem gravuras, nunca a foto de outro local.
function gravura(cafe) {
  const desenho = cafe ? `<ellipse cx="122" cy="122" rx="78" ry="15"/>
    <path d="M69 64q0 53 51 54t51-54M171 73q35-13 23 11t-34 15"/>
    <ellipse cx="120" cy="64" rx="51" ry="11"/><ellipse cx="120" cy="67" rx="39" ry="6" fill="currentColor"/>
    <path d="M103 48c-22-21 11-16 0-34m15 35c-17-22 18-23 5-40m11 39c-7-16 15-13 8-27M79 81q4 17 18 24"/>`
    : `<ellipse cx="120" cy="122" rx="76" ry="13"/><path d="M46 79q15 48 74 47t74-47zM60 90h120M70 99h100"/>
    <path d="M56 77q9-36 49-12c5-36 46-9 51 4q11-20 28 8M79 76q17-21 30 0m2-10q20-21 33 8m-22-32 49-29m-36 34 49-22M65 49q-10-9 0-24m18 21q-14-15-1-30"/>`;
  return `<svg class="gravura-mesa" viewBox="0 0 240 152" role="img" aria-label="Ilustração de ${cafe?'uma xícara de café':'uma tigela à mesa'}">
    <g fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">${desenho}
    <path d="M33 44v14m-7-7h14m159 55v18m-9-9h18M195 40v10m-5-5h10"/></g></svg>`;
}

// Miniaturas com nome por conteúdo. O arquivo maior só é solicitado no bilhete individual.
async function miniatura(f,limite=440) {
  const img = await loadImage('public/'+f.arquivo);
  const w = Math.min(limite,img.width), altura = Math.round(w*img.height/img.width);
  const c = createCanvas(w,altura);
  c.getContext('2d').drawImage(img,0,0,w,altura);
  const dados = await c.encode('webp',80);
  const nome = '/previas/p-'+createHash('sha256').update(dados).digest('hex').slice(0,14)+'.webp';
  writeFileSync('dist'+nome,dados);
  return nome;
}

// A fotografia segue a escolha da ficha. Sem foto, o postal é uma nota pautada.
export async function postal({a,fotosAqui,nota},h) {
  const f=fotosAqui[0];
  assert(a.resumo && (f ? f.espaco===a.id : nota),a.id);
  const chamada=nota?`<span class="bil-letra">${h(nota)}</span>`:'';
  const folha=f?`<figure>
    <img loading="lazy" decoding="async" src="${await miniatura(f,360)}" width="${f.largura}" height="${f.altura}" alt="${h(f.legenda)}">
    <figcaption>${chamada}
      <a href="${h(f.origem)}" target="_blank" rel="noopener">${h(f.autor)}</a> · <a href="${h(f.licencaUrl)}" target="_blank" rel="noopener">${h(f.licenca)}</a> · miniatura
    </figcaption>
  </figure>`:`<div class="bil-pauta">${chamada}</div>`;
  return `<div class="bil-postal">${folha}<p>${h(a.resumo)}</p></div>`;
}

export async function passeios(ctx) {
  const {ler,h,fotos,lugares,publicar,ld,dominio,local}=ctx;
  const fichas=new Map(preparar(ctx).map(t=>[t.id,t]));
  const cidade = ld?'Paraná':'Londrina';
  const ponte = ld?'https://teamoparana.com.br':'https://teamolondrina.com.br';
  const rotas = new Map(ler('roteiros').map(r=>[r.id,r]));
  const escolhas = ler('passeios');
  assert.deepEqual(new Set(escolhas.map(x=>x.id)),new Set(rotas.keys()));
  const grupos = [...new Set(escolhas.map(x=>x.grupo))];
  const cabeca = (lista=false) => `<header class="bil-topo">
    <a href="${lista?'/':'/passeios/'}">← ${lista?'Te Amo '+local:'Todos os passeios'}</a>
    <a href="${ponte}/passeios/">Te Amo ${cidade} ${seta}</a></header>`;
  const papel = (x,n) => `<span class="bil-num">${ld?'LD':'PR'} · ${numero(n+1)}</span><span>${h(x.tempo)}</span>`;
  const credito = f => f ? `<small class="credito"><a href="${h(f.origem)}" target="_blank" rel="noopener">${h(f.autor)}</a> · <a href="${h(f.licencaUrl)}" target="_blank" rel="noopener">${h(f.licenca)}</a> · recorte</small>` : '<small class="credito">Ilustração · Te Amo Londrina</small>';
  // A mesma parada pode aparecer em vários roteiros.
  const postais=new Map();
  for (const id of new Set([...rotas.values()].flatMap(r=>r.paradas))) {
    postais.set(id,await postal(fichas.get(id),h));
  }
  const cartoes=[];
  for (const [i,x] of escolhas.entries()) {
    const r=rotas.get(x.id), f=x.capa?fotos.get(x.capa):null;
    assert(!x.capa || (f && r.paradas.includes(f.espaco)),x.id);
    const pontos=r.paradas.map(id=>lugares.get(id));
    assert(pontos.every(Boolean));
    const estudo=!!(r.somenteLeitura || pontos.some(a=>a.modoLeitura));
    const acervo=estudo || ['povos-indigenas-acervos','memoria-negra-parana','rota-negra-e-indigena'].includes(r.id);
    assert(!estudo || x.grupo==='Com a turma');
    const chave = h(r.id), path=endereco(r.id);
    const foto = src=>f?`<img src="${h(src)}" width="${f.largura}" height="${f.altura}" alt="${h(f.legenda)}" ${src==='/'+f.arquivo || i===0?'fetchpriority="high"':'loading="lazy"'}>`:gravura(x.id==='rota-cafes-especiais');
    const termos = [r.nome, r.modo, x.convite, x.grupo, ...pontos.flatMap(a=>[a.cidade,a.nome,a.nomeCurto])].filter(Boolean).join(' ');
    cartoes.push(`<article data-bilhete="${chave}" data-grupo="${h(x.grupo)}" data-busca="${h(termos)}">
      <a class="bil-cartao" href="${path}">
        <div class="bil-mini">${foto(f?await miniatura(f):'')}</div>
        <div class="bil-dados">
          <div class="bil-talao">${papel(x,i)}</div>
          <h2>${h(x.titulo)}</h2>
          <span>${r.paradas.length} ${estudo?'leituras':'paradas'}<span class="bil-favorito" hidden> · Guardado</span> →</span>
        </div>
      </a>${credito(f)}
    </article>`);
    const nota=estudo?'Percurso para estudar pelo acervo. A sequência no mapa não indica uma trilha nem uma rota de visitação.':
      acervo?'Comece pelos acervos públicos. Combine qualquer visita com os responsáveis e respeite os limites de acesso das comunidades.':
      r.id==='porto-serra-do-mar'?'As ilhas exigem travessias de barco. Confirme os embarques e o acesso antes de sair.':
      'Duração sugerida. Confirme os horários e o acesso de cada lugar antes de sair.';
    const outro=escolhas[(i+1)%escolhas.length];
    const html=`<main id="edicao" class="bilhete" data-passeios="${chave}">
      ${cabeca()}
      <article class="bil-guia">
        <div class="bil-frente">
          <figure>
            <div class="bil-foto">${foto(f?'/'+f.arquivo:'')}</div>
            <figcaption>${f?`<a href="/foto/${h(f.id)}/">${h(lugares.get(f.espaco).nomeCurto.replace("Hist.","Histórico"))} ${seta}</a>`:''}${credito(f)}</figcaption>
          </figure>
          <header>
            <div class="bil-talao">${papel(x,i)}</div>
            <h1>${h(x.titulo)}</h1>
            <p>${h(x.convite)}</p>
            <div class="bil-comandos">
              <a class="bil-abrir" href="/roteiro/${chave}/">${estudo?'Mapa do acervo':'Abrir no mapa'} ${seta}</a>
              <button type="button" hidden data-guardar aria-pressed="false">Guardar passeio</button>
            </div>
            <span class="bil-retorno" role="status"></span>
            <a data-continuar hidden></a><small data-seguinte></small>
            <a class="bil-salvos" href="/passeios/#guardados">Ver guardados neste navegador →</a>
          </header>
        </div>
        <section class="bil-corpo">
          <div class="bil-info">
            <h2>${estudo?'Para pesquisar':'O percurso'}</h2>
            <p>${h(estudo?r.duracao:r.modo)}</p>
            ${!acervo?`<p>${h(r.distanciaAprox)}</p>`:''}
            <p class="bil-nota">${h(nota)}</p>
            <span data-resumo-passaporte hidden></span>
            <div class="bil-acoes">
              ${f?`<a class="bil-atlas" href="/atlas/#${h(f.id)}">Abrir no atlas</a>`:''}
              <button hidden id="enviar" type="button">Compartilhar</button>
              <button hidden data-imprimir type="button">Imprimir ou salvar PDF</button>
              <span id="aviso-envio" role="status"></span>
            </div>
          </div>
          <div class="bil-itinerario">
            <div class="bil-modo">
              <span>${numero(pontos.length)} ${estudo?'leituras':'paradas'}</span>
              <label><input type="checkbox" aria-controls="paradas"> Álbum ilustrado</label>
            </div>
            <ol id="paradas" aria-label="${estudo?'Lugares de estudo':'Paradas do passeio'}">
              ${pontos.map((a,k)=>`<li data-ponto="${h(a.id)}" data-nome="${h(a.nomeCurto)}">
                <a href="/lugar/${h(a.id)}/?passeio=${chave}">
                  <span class="bil-seq">${numero(k+1)}</span>
                  <span>${a.cidade?`<small>${h(a.cidade)}</small>`:''}${h(a.nome)}
                    <b hidden data-carimbo>Carimbado</b>
                  </span>
                  <span class="bil-seta" aria-hidden="true">${seta}</span>
                </a>
                ${postais.get(a.id)}
              </li>`).join('')}
            </ol>
          </div>
        </section>
        <aside class="bil-linhas"><span>${h(x.pergunta)}</span></aside>
        <footer class="bil-papel"><div>Te Amo ${local} · ${r.paradas.length} ${estudo?'leituras':'paradas'}<br>${dominio.slice(8)+path}</div>
          <div role="img" aria-label="Abrir este passeio">${renderSVG(dominio+path,{border:4})}</div>
        </footer>
      </article>
      <nav class="bil-outros" aria-label="Mais caminhos">
        <a href="${ponte}${endereco(x.irma)}"><span>Te Amo ${cidade}</span>${h(x.outra)} ${seta}</a>
        <a href="${endereco(outro.id)}"><span>Te Amo ${local}</span>${h(outro.titulo)} →</a>
      </nav>
    </main>`;
    await publicar('passeios',r.id,'Passeios  /  '+local,x.titulo,x.convite,x.tempo,f,{html});
  }
  const titulo=ld?'Um tempo em Londrina':'Um tempo no Paraná';
  const html=`<main id="edicao" class="bilhete" data-passeios="">
    ${cabeca(true)}
    <div class="bil-inicio">
      <div><p>${numero(escolhas.length)} roteiros · Te Amo ${local}</p><h1>Quanto tempo<br> você tem?</h1><a class="ir-bussola" href="/bussola/">Escolher pelo ponto de partida →</a></div>
      <img src="/carimbo.svg" alt="" width="125" height="125">
    </div>
    <section class="bil-filtro" hidden aria-label="Escolher passeio">
      <div role="group" aria-label="Duração ou tipo">
        ${['Todos',...grupos,'Guardados'].map((g,i)=>`<button type="button" data-grupo="${h(g)}" aria-pressed="${i===0}">${h(g)}</button>`).join('')}
      </div>
      <div class="bil-busca">
        <input type="search" autocomplete="off" aria-label="Buscar passeios por lugar ou tema" placeholder="${ld?'Lago, café, museu…':'Cidade, lugar ou tema…'}">
        <span role="status" id="quantos"></span>
      </div>
      <p hidden class="bil-vazio"></p>
    </section>
    <div class="bil-lista">${cartoes.join('')}</div>
    <a class="bil-ponte" href="/atlas/">Escolher pelo atlas fotográfico →</a>
    <a class="bil-ponte" href="${ponte}/passeios/">Ver os passeios do Te Amo ${cidade} ${seta}</a>
  </main>`;
  await publicar('passeios','','Roteiros  /  '+local,titulo,'Escolha entre '+escolhas.length+' roteiros, abra cada parada e leve o passeio impresso ou no celular.',escolhas.length+' roteiros',fotos.get(escolhas[0].capa),{html});
}
