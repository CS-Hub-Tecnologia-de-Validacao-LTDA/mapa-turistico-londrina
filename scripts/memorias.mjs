import assert from 'node:assert/strict';

export async function memorias({ler,h,fotos,lugares,publicar}) {
  const lista = ler('memorias');
  for (const [i,m] of lista.entries()) {
    const lugar = lugares.get(m.lugar);
    assert(lugar && m.url.startsWith('https://'));
    const fotosDaPagina = m.fotos.map(id=>fotos.get(id));
    for (const f of fotosDaPagina) assert(f?.espaco === m.lugar, m.slug+' / '+f?.espaco);
    const n = i => String(i+1).padStart(2,'0');
    const depois = lista[(i+1)%lista.length];
    const foto = (f,indice) => `<figure class="fotograma">
        <a href="/foto/${h(f.id)}/" aria-label="Ampliar fotografia. ${h(f.legenda)}"><img src="/${h(f.arquivo)}" alt="${h(f.legenda)}" width="${f.largura}" height="${f.altura}" ${indice ? 'loading="lazy"' : 'fetchpriority="high"'}></a>
        <figcaption>${h(f.dataTexto)}
          <span class="credito"><a href="${h(f.origem)}" target="_blank" rel="noopener">${h(f.autor)}</a> · <a href="${h(f.licencaUrl)}" target="_blank" rel="noopener">${h(f.licenca)}</a></span>
        </figcaption>
      </figure>`;
    // Perguntas autorais. A composição não reproduz placas, fotos ou depoimentos.
    const caderno = m.leituras ? `<fieldset class="nomes">
      <legend>Escolha uma leitura da praça</legend>
      ${m.leituras.map((l,j)=>{
        assert(l.destino.startsWith('https://') || /^\/memoria\/[a-z-]+\/$/.test(l.destino));
        return `<input type="radio" name="leitura" id="leitura-${j}" ${j===0?'checked':''} aria-controls="face-${j}">
          <label for="leitura-${j}">${h(l.rotulo)}</label>
          <div id="face-${j}" class="face">
            <div aria-hidden="true" class="tipos">${Array.from({length:15},()=>`<i></i>`).join('')}</div>
            <strong>${h(l.chamada)}</strong><em>${h(l.linha)}</em>
            <p>${h(l.texto)}</p>
            <a href="${h(l.destino)}">${h(l.acao)}&nbsp;→</a>
          </div>`;
      }).join('')}
    </fieldset>` : '';
    const imagens = caderno || (fotosDaPagina.length ? `<div class="par-memoria">
        <input id="trocar" type="checkbox" aria-label="${h(m.virar)}">
        <label for="trocar"><span>${h(m.virar)}</span><span>Voltar à primeira foto</span></label>
        ${fotosDaPagina.map(foto).join('')}
      </div>` : `<figure class="tipo-arol"><a href="${h(m.url)}" rel="noopener" target="_blank">
        <span>Vila Nova · Londrina</span>
        <b>AROL</b>
        <i>Associação Recreativa<br>Operária de Londrina</i>
        <span>Abrir o álbum do Dr. Oscar ↗</span></a>
        <figcaption>Composição tipográfica do caderno</figcaption>
      </figure>`);
    const html = `<main id="edicao" class="memoria">
      <header class="folio"><a href="/">← Te Amo Londrina</a><a href="https://teamoparana.com.br/viagem/londrina/">Te Amo Paraná ↗</a></header>
      <article class="relato">
        <div class="manchete">
          <div>Memórias · ${n(i)} / ${n(lista.length-1)}</div>
          <h1>${h(m.titulo)}</h1>
          <span>${h(m.selo)}</span>
        </div>
        ${imagens}
        <div class="prosa">
          <p>${h(m.texto)}</p><p>${h(m.detalhe)}</p>
          ${m.citacao ? `<blockquote>“[…] ${h(m.citacao)}”<cite>${h(m.autor)}</cite></blockquote>` : ''}
          <aside><a href="${h(m.url)}" rel="noopener" target="_blank">${h(m.fonte)} ↗</a></aside>
          ${m.pesquisa ? `<aside><a href="${h(m.pesquisa)}" rel="noopener" target="_blank">Edson José Holtz Leme · O teatro da memória, Unesp, 2013, pp. 110–111 ↗</a></aside>` : ''}
          ${m.slug==='memorial'?'<aside><a href="/passeios/rota-negra-e-indigena/">Continuar pela Rota Negra e Indígena →</a></aside>':''}
          ${m.slug==='estacao' || m.slug==='arol' ? `<aside><a href="https://teamoparana.com.br/quarto-ano/${m.slug==='arol'?'memorias':'mudanca'}/">4º ano · ${m.slug==='arol'?'Quem a cidade lembra?':'Como desenhar uma mudança?'} ↗</a></aside>` : ''}
          <a class="destino" href="/lugar/${h(m.lugar)}/">${h(lugar.nomeCurto)} · Ver ficha →</a>
        </div>
      </article>
      <div class="lembranca">
        <h2>${h(m.pergunta)}</h2>
        <form hidden data-folha="${h(m.slug)}">
          <label for="nota">Uma lembrança sua</label>
          <textarea id="nota" rows="3" maxlength="1600" placeholder="Eu me lembro…"></textarea>
          <small>Só neste navegador. Quem usar este aparelho poderá ler. Ao compartilhar a página, sua anotação fica aqui.</small>
          <button type="submit">Guardar aqui</button>
          <button type="button" id="limpar">Apagar minha nota</button>
          <span role="status"></span>
        </form>
      </div>
      <nav class="sequencia" aria-label="Memórias de Londrina">
        <a href="/memoria/${depois.slug}/"><small>Próxima história</small>${h(depois.titulo)} →</a>
        <div>${lista.map((l,j)=>`<a href="/memoria/${l.slug}/" ${i===j?'aria-current="page"':''}>${n(j)} · ${h(l.selo)}</a>`).join('')}</div>
      </nav>
      <footer class="expediente">${m.slug==='memorial'?'<a href="https://teamoparana.com.br/quarto-ano/memorias/">4º ano · Quem a cidade lembra? ↗</a>':'<a href="/roteiro/centro-historico-a-pe/">Centro Histórico a Pé →</a>'}
        <a href="https://teamoparana.com.br/olhares/agua/">Londrina e o Paraná em fotos ↗</a>
        <div><button id="enviar" hidden>Compartilhar história</button> <span role="status" id="aviso-envio"></span></div>
      </footer>
    </main>`;
    await publicar('memoria',m.slug,'Memórias de Londrina  /  '+n(i),m.titulo,m.texto,m.selo,fotosDaPagina[0],{html});
  }
}
