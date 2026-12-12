import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { memoriaDaFicha } from '../src/lib/memoria.ts';
import { bussola, cidadeSlug } from './bussola.mjs';
import { paisagem } from './paisagem.mjs';
import { posicao, prancha } from './cartografia.mjs';

const leitura = a=>!!a.modoLeitura || a.id==='salto-apucaraninha' || /restrito/i.test(a.acesso);
const endereco = (id,r='')=>'/lugar/'+id+'/'+(r?'?passeio='+r:'');
const num = n=>String(n).padStart(2,'0');
const icone = d=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" width="21" height="21" aria-hidden="true"><path d="${d}"/></svg>`;
const seta=icone('M2 12H22M15 5 22 12 15 19');
const aumentar=icone('M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5');
const enviar=icone('M12 14V2M7 7l5-5 5 5M5 10H3v11h18V10h-2');
const linkSeguro=url=>typeof url==='string'&&/^https:\/\/[^/]/.test(url);
function ativo(nome,ext,conteudo) {
  const path='/assets/'+nome+'-'+createHash('sha256').update(conteudo).digest('hex').slice(0,12)+'.'+ext;
  writeFileSync('dist'+path,conteudo);
  return path;
}

export function preparar({ler, lugares, fotos, ld}) {
  const notas=ler('legendas-lugares'), extras=ld?{}:ler('atrativos-detalhes');
  const regiao=new Map(ler('regioes').map(r=>[r.id,r.nomeCurto]));
  const categorias=new Map(ler('categorias').map(c=>[c.id,c.nomeCurto||c.nome]));
  const irmas=new Map(Object.entries(ler('atlas-irmaos')).map(([pr,lo])=>ld?[lo,pr]:[pr,lo]));
  const rotas=new Map(ler('roteiros').map(r=>[r.id,r]));
  const passeios=ler('passeios').map(x=>({...x,...rotas.get(x.id)}));
  for (const id of Object.keys(notas)) assert(lugares.has(id),id);
  return [...lugares.values()].map((a,i)=>{
    const {id,categoria}=a;
    const d=ld?a:extras[id];
    const fotosAqui=[...fotos.values()].filter(f=>f.espaco===id);
    // Manter a foto da capa de Londrina na primeira dobra e mostrar o gramado em seguida.
    const principal=id==='aterro-igapo'?'lago-igapo-entardecer-2026-prado':a.fotoPrincipal;
    fotosAqui.sort((x,y)=>Number(y.id===principal)-Number(x.id===principal));
    assert.equal(fotosAqui[0]?.id,principal,id);
    assert(d.porQueVisitar && d.voceSabia && d.dicaPratica && regiao.get(a.regiao) && categorias.get(categoria),id);
    const estudo=leitura(a);
    const xy=estudo?null:posicao(a.coords,ld).map(Math.round);
    if (xy) assert(xy[0]>=0 && xy[0]<=600 && xy[1]>=0 && xy[1]<=450,id);
    const rotasAqui=passeios.filter(r=>r.paradas.includes(id)&&(!estudo||r.somenteLeitura));
    return {a,d,id,estudo,xy,rotasAqui,fotosAqui,irma:irmas.get(id),memoria:memoriaDaFicha(id),
      nota:notas[id],regiao:regiao.get(a.regiao),categoria:categorias.get(categoria),numero:String(i+1).padStart(3,'0'),
      titulo:a.nomeCurto.replace(/\s*\(Leitura\)$/i,'').replace('Hist. ','Histórico ')};
  });
}

export async function lugaresDaEdicao(ctx) {
  const {local,ld,publicar,h}=ctx;
  const lista=preparar(ctx);
  const sigla=ld?'LD':'PR',irma=ld?'Paraná':'Londrina';
  const baseIrma=ld?'https://teamoparana.com.br':'https://teamolondrina.com.br';
  const estilo=ativo('lugares','css',readFileSync('src/styles/lugares.css','utf8'));
  const gravuras=new Map([...new Set(lista.map(t=>t.a.categoria))].map(c=>[c,ativo('paisagem','svg',paisagem(c,ld))]));
  const mapa=ativo('contorno','svg',prancha(ld).replace('<svg ',`<svg xmlns="http://www.w3.org/2000/svg" color="${ld?'#7a2b1b':'#0c3c33'}" font-family="serif" font-size="21" `));
  const porId=new Map(lista.map(t=>[t.id,t]));
  const localidade=t=>t.a.cidade||t.regiao;
  const mapaDo=id=>'/?lugar='+id;
  const outra=`<a href="${baseIrma}/lugares/">Te Amo ${irma} ↗</a>`;
  const foto=f=>`<a href="${h(f.origem)}" target="_blank" rel="noopener">${h(f.autor)}</a> · <a href="${h(f.licencaUrl)}" target="_blank" rel="noopener">${h(f.licenca)}</a>`;
  const data=f=>f.id==='sms-pery-historico'?'década de 1920':f.dataTexto;
  const apoio=(url,txt)=>linkSeguro(url)?`<a href="${h(url)}" target="_blank" rel="noopener">${h(txt)} ↗</a>`:'';
  const quadro=(f,i)=>`<figure class="rt-foto" data-foto="${h(f.id)}">
    <a class="rt-ampliar" href="/${h(f.arquivo)}" aria-label="Ampliar imagem ${i+1}"><img loading="lazy" src="/${h(f.arquivo)}" alt="${h(f.legenda)}" width="${f.largura}" height="${f.altura}">${aumentar}</a>
    <figcaption><strong>${h(data(f))}</strong> ${h(f.legenda)}
      <small>${foto(f)} · ${h(f.alterada)} · <a href="/atlas/#${f.id}">No atlas</a></small>
    </figcaption></figure>`;
  const navegacao=(t,r)=>{
    const k=r?.paradas.indexOf(t.id);
    const pos=r?`<a href="/passeios/${r.id}/">${num(k+1)} / ${num(r.paradas.length)} · ${h(r.titulo)}</a>`:`<a href="/lugares/">Todos os lugares</a>`;
    const antes=k>0?`<a href="${endereco(r.paradas[k-1],r.id)}">← ${r.somenteLeitura?'Leitura':'Parada'} anterior</a>`:'';
    // Sem roteiro, manter o leitor na região. A ordem é circular e não sugere uma trilha.
    const vizinhos=lista.filter(b=>b.a.regiao===t.a.regiao && b.estudo===t.estudo);
    const grupo=vizinhos.length>1?vizinhos:lista.filter(b=>b.estudo===t.estudo);
    if (!r && grupo.length===1) {
      return `<div data-percurso=""><div class="rt-voltar">${pos}</div>
        <a class="rt-seguir" href="${ld?baseIrma:''}/passeios/povos-indigenas-acervos/"><span><small>Leituras · Te Amo Paraná</small>Quem conta essa história?</span>${seta}</a></div>`;
    }
    const proxima=r?porId.get(r.paradas[k+1]):grupo[(grupo.indexOf(t)+1)%grupo.length];
    const fim=!proxima;
    const href=fim?baseIrma+'/passeios/'+r.irma+'/':endereco(proxima.id,r?.id);
    const chamada=fim?'Fim do percurso · Seguir em Te Amo '+irma:!r||r.somenteLeitura?'Próxima leitura':'Próxima parada';
    return `<div data-percurso="${r?.id||''}">
      <div class="rt-voltar">${pos}${antes}</div>
      <a class="rt-seguir" href="${href}"><span><small>${chamada}</small>${h(fim?r.outra:proxima.titulo)}</span>${seta}</a>
    </div>`;
  };
  for (const t of lista) {
    const {a,d,id,estudo,xy,fotosAqui,rotasAqui,nota,regiao,categoria,titulo,numero,memoria}=t;
    const [f,...demais]=fotosAqui;
    const galeria=demais.length>0;
    const percurso=rotasAqui.find(r=>r.paradas.at(-1)!==id)||rotasAqui[0];
    const maiorPalavra=Math.max(...titulo.split(/\s/).map(p=>p.length));
    const servico=`<a href="${mapaDo(id)}">Ver ficha no mapa ↗</a>`;
    const mapaLocal=xy?`<a href="${mapaDo(id)}" class="rt-loc" aria-label="${h(regiao)} · Abrir mapa de ${h(a.nome)}">
       <img loading="lazy" width="600" height="450" alt="" src="${mapa}">
       <svg viewBox="0 0 600 450" aria-hidden="true"><g transform="translate(${xy.join(' ')})"><circle r="22" fill="#ad392c" opacity=".32"/><circle r="12" fill="#b62c18" stroke="#ffefd6" stroke-width="5"/></g></svg>
       <span>${h(regiao)} · Abrir mapa</span></a>`:'';
    const top=estudo?'<a href="/lugares/">Lugares</a>':`<a href="${mapaDo(id)}">Mapa ↗</a>`;
    const fontes=(d.fontes||[]).filter(s=>linkSeguro(s.url));
    const html=`<main id="edicao" class="retrato" data-retrato="${id}">
      <header class="rt-capa${f?'':' rt-gravura'}">
        <img class="rt-fundo" data-gravura="${gravuras.get(a.categoria)}" fetchpriority="high" src="/${f?h(f.arquivo):gravuras.get(a.categoria).slice(1)}" alt="${f?h(f.legenda):''}">
        <nav class="rt-topo"><a href="/">← Te Amo ${local}</a>${top}<button hidden id="enviar" aria-label="Compartilhar este lugar">${enviar}</button><span id="aviso-envio" role="status"></span></nav>
        <div class="rt-titulo">
          <div class="rt-num"><span>${sigla} · ${numero}</span> <i></i> ${h(localidade(t))}${estudo?' · Só leitura':''}</div>
          <h1 class="${maiorPalavra>11?'rt-longo':maiorPalavra>9?'rt-medio':''}">${h(titulo)}</h1>
          ${nota?`<p>${h(nota)}</p>`:''}
        </div>
        <div class="rt-rodape">
          <a href="#historia" aria-label="Ler a história">${icone('M12 2V21M4 13 12 21 20 13')}</a>
          <small>${f?foto(f)+' · recorte':'Ilustração temática · Te Amo '+local}</small>
          ${f?`<a href="/${h(f.arquivo)}" data-inteira aria-label="Ver a imagem inteira">${aumentar}</a>`:''}
        </div>
      </header>
      <nav class="rt-atalhos" aria-label="Nesta página">
        <a href="#informacoes">${estudo?'Para aprofundar':'Antes de ir'}</a>
        ${t.irma?`<a data-irma href="${baseIrma}${endereco(t.irma)}">Te Amo ${irma} ↗</a>`:''}
        <a href="#continuar">Continuar ↓</a>
      </nav>
      <article id="historia" class="rt-pagina">
        <div class="rt-texto">
          <div class="rt-rubrica">${h(categoria)} · ${h(a.anoMarco.startsWith('Fase ')?regiao:a.anoMarco)}</div>
          ${a.nome!==titulo?`<h2>${h(a.nome)}</h2>`:''}
          <p class="rt-abertura">${h(a.resumo)}</p>
          ${estudo?'<strong class="rt-aviso">Para leitura e pesquisa. Este registro não indica acesso livre.</strong>':''}
          <p>${h(d.porQueVisitar)}</p>
        </div>
        <aside class="rt-margem">
          ${f?`<section class="rt-album" aria-label="Imagens do acervo">
            ${galeria?`<div class="rt-comandos" hidden><button data-delta="-1" aria-label="Imagem anterior">←</button><span role="status"></span><button data-delta="1" aria-label="Próxima imagem">→</button></div>`:''}
            ${fotosAqui.map(quadro).join('')}
          </section>`:mapaLocal||`<img class="rt-selo" src="/carimbo.svg" alt="Te Amo ${local}">`}
        </aside>
        <div class="rt-texto rt-conta">
          <h2>Da memória do lugar</h2><p>${h(d.voceSabia)}</p>
          ${memoria?`<a class="rt-ponte" href="${memoria}">Abrir a memória de Londrina ${seta}</a>`:''}
          ${t.irma?`<a class="rt-ponte" data-irma href="${baseIrma}${endereco(t.irma)}">Este lugar no Te Amo ${irma} ${seta}</a>`:''}
        </div>
      </article>
      <section id="informacoes" class="rt-agenda">
        <div class="rt-texto">
          <h2>${estudo?'Para aprofundar':'Antes de ir'}</h2>
          <p>${h(d.dicaPratica)}</p>
          ${estudo?'':`<dl><dt>Onde</dt><dd>${h(a.endereco)}</dd><dt>Acesso</dt><dd>${h(a.acesso)}</dd><dt>Visita</dt><dd>${h(a.tempoVisita)}</dd></dl>
          <details><summary>Horários e informações de visita</summary>
            <p>${h(a.horarios)}</p><p>Confirme os horários e as condições de acesso antes de sair.</p>
            ${apoio(a.linkOficial,'Site oficial')} ${servico}
          </details>`}
          ${fontes.length?`<details><summary>Fontes e referências</summary>${fontes.map(s=>apoio(s.url,s.label)).join('')}</details>`:''}
        </div>
        <div class="rt-passaporte">${f?mapaLocal:''}
          ${!estudo?`<a href="/bussola/${ld?id:cidadeSlug(a.cidade)}/">${ld?'Descobrir por perto':'Sair de '+h(a.cidade)} ${seta}</a>`:''}
          <button type="button" data-carimbar aria-pressed="false" hidden>${estudo?'':'<img alt="" width="70" height="70" src="/carimbo.svg">'}<span>${estudo?'Marcar como lido':'Carimbar visita no passaporte'}</span></button><small role="status"></small>
          ${f?`<a href="/atlas/#lugar-${id}">${estudo?'Ver no acervo':'Abrir o atlas de fotos'} ${seta}</a>`:''}
        </div>
      </section>
      <nav id="continuar" class="rt-proximo" aria-label="Continuar a leitura">
        ${navegacao(t,percurso)}
        ${rotasAqui.filter(r=>r!==percurso).map(r=>`<template>${navegacao(t,r)}</template>`).join('')}
        <footer><a href="/lugares/">Lugares</a><a href="/passeios/">Passeios</a>${outra}</footer>
      </nav>
      ${f?`<dialog class="rt-sala" aria-label="Imagens em tela cheia"><button aria-label="Fechar" autofocus>×</button>
        <div></div>${galeria?`<nav><button data-delta="-1" aria-label="Imagem anterior">←</button><span role="status"></span><button data-delta="1" aria-label="Próxima imagem">→</button></nav>`:''}</dialog>`:''}
    </main>`;
    assert(!/undefined|\[object Object\]/.test(html),id);
    await publicar('lugar',id,'Lugares  /  '+(a.cidade||local),a.nome,a.resumo,a.cidade||'Londrina, Paraná',f,{html,estilo,chamada:titulo});
  }
  await indice({lista,local,outra,h,estilo,publicar});
  await bussola(ctx,lista,gravuras);
}

async function indice({lista,local,outra,h,estilo,publicar}) {
  const grupos=[...new Set(lista.map(t=>t.regiao))].sort((a,b)=>a.localeCompare(b,'pt-BR'));
  const tema=local==='Londrina'?'aterro-igapo':'pg-buraco-do-padre';
  const titulo='Lugares de '+(local==='Londrina'?local:'todo o Paraná');
  const descricao=`${lista.length} histórias para ler. Explore por lugar, região ou tema.`;
  const html=`<main id="edicao" class="retrato rt-indice" data-lugares>
    <nav class="rt-topo"><a href="/">← Te Amo ${local}</a>${outra}</nav>
    <header><span class="rt-num">${lista.length} histórias <i></i> Índice</span>
      <h1>${titulo}</h1>
      <a class="ir-bussola" href="/bussola/">Escolher pelo ponto de partida →</a>
      <form hidden role="search">
        <label>O que você procura?<input type="search" placeholder="Nome, região ou tema" maxlength="90"></label>
        <label>Região<select><option value="">Todas</option>${grupos.map(g=>`<option>${h(g)}</option>`).join('')}</select></label>
        <button type="reset">Limpar</button>
      </form>
      <div><span role="status"></span><button data-sortear hidden>Abrir ao acaso →</button></div>
    </header>
    ${grupos.map(g=>`<section data-grupo="${h(g)}"><h2>${h(g)}</h2>
      ${lista.filter(t=>t.regiao===g).sort((a,b)=>((a.a.cidade||'')+a.titulo).localeCompare((b.a.cidade||'')+b.titulo,'pt-BR')).map(t=>`<a href="${endereco(t.id)}" data-nome="${h(t.a.nome+' '+t.categoria+' '+(t.a.cidade||local))}">
        <span>${h(t.a.cidade||t.categoria)}</span><strong>${h(t.titulo)}</strong>
        <small>${t.estudo?'Só leitura':t.fotosAqui.length?num(t.fotosAqui.length)+' '+(t.fotosAqui.length===1?'imagem':'imagens'):h(t.categoria)}</small>${seta}</a>`).join('')}
    </section>`).join('')}
    <footer><a href="/atlas/">Atlas de fotos</a><a href="/passeios/">Passeios</a>${outra}</footer>
  </main>`;
  const f=lista.find(t=>t.id===tema).fotosAqui[0];
  await publicar('lugares','','Lugares  /  '+local,titulo,descricao,lista.length+' histórias',f,{html,estilo});
}
