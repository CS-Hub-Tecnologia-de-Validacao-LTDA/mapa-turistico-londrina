import {
  ATRATIVOS,
  FONTES,
  FOTOS,
  ODS_LISTA,
  POLITICA_FOTOS,
  ROTEIROS,
  urlWhatsAppEquipe,
} from '../data/catalogo';
import { escapeHtml, safeHttpsUrl } from '../lib/html';
import { uiIconSvg } from '../lib/icones';

export type AbaComtur = 'projeto' | 'agenda2030' | 'parceiros' | 'creditos' | 'colaborar';

export class PortfolioComturModal {
  private dialog: HTMLDialogElement;
  private abaAtiva: AbaComtur = 'projeto';
  private assuntoColaboracao = '';
  private onToast: (msg: string) => void;
  private shellMontado = false;
  private nomeHostQr = 'Hotel ou Café Anfitrião';
  private roteiroQrId = '';

  constructor(dialog: HTMLDialogElement, onToast: (msg: string) => void) {
    this.dialog = dialog;
    this.onToast = onToast;

    this.dialog.addEventListener('click', (ev) => {
      if (ev.target === this.dialog) this.fechar();
    });
  }

  public abrir(aba: AbaComtur = 'projeto', assuntoColaboracao = ''): void {
    this.assuntoColaboracao = assuntoColaboracao;
    if (!this.shellMontado) this.renderShell();
    this.selecionarAba(aba, false);
    if (!this.dialog.open) this.dialog.showModal();
  }

  public fechar(): void {
    if (this.dialog.open) this.dialog.close();
  }

  private selecionarAba(novaAba: AbaComtur, moverFoco = false): void {
    this.abaAtiva = novaAba;
    const tabs = Array.from(this.dialog.querySelectorAll<HTMLButtonElement>('[data-aba]'));
    tabs.forEach((t) => {
      const ativo = t.dataset.aba === novaAba;
      t.classList.toggle('is-active', ativo);
      t.setAttribute('aria-selected', String(ativo));
      t.tabIndex = ativo ? 0 : -1;
      if (ativo && moverFoco) t.focus();
    });
    const panel = this.dialog.querySelector<HTMLElement>('#panel-inst-conteudo');
    if (panel) {
      panel.setAttribute('aria-labelledby', `tab-inst-${novaAba}`);
      panel.scrollTop = 0;
    }
    this.renderConteudo();
  }

  private renderShell(): void {
    this.shellMontado = true;
    const abas: { id: AbaComtur; label: string }[] = [
      { id: 'projeto', label: 'Sobre & Governança' },
      { id: 'parceiros', label: 'Para Empresas & Hotéis' },
      { id: 'agenda2030', label: 'Agenda 2030 (ODS)' },
      { id: 'creditos', label: 'Créditos & Licenças' },
      { id: 'colaborar', label: 'Sugerir Lugar / Foto' },
    ];

    this.dialog.innerHTML = `
      <div class="dialog-card modal-comtur">
        <div class="modal-header">
          <div>
            <span class="modal-kicker">Bem Público Digital Aberto · Londrina, PR</span>
            <h2>Te Amo Londrina — Projeto &amp; Parcerias</h2>
          </div>
          <button type="button" class="modal-fechar" aria-label="Fechar janela institucional" data-fechar>
            ${uiIconSvg('close', 18)}
          </button>
        </div>

        <div class="comtur-tabs" role="tablist" aria-label="Seções do projeto institucional">
          ${abas
            .map(
              (t) => `
            <button
              type="button"
              role="tab"
              id="tab-inst-${t.id}"
              aria-controls="panel-inst-conteudo"
              aria-selected="${this.abaAtiva === t.id}"
              tabindex="${this.abaAtiva === t.id ? '0' : '-1'}"
              class="comtur-tab ${this.abaAtiva === t.id ? 'is-active' : ''}"
              data-aba="${t.id}"
            >
              ${t.label}
            </button>`,
            )
            .join('')}
        </div>

        <div class="modal-content comtur-body" id="panel-inst-conteudo" role="tabpanel" aria-labelledby="tab-inst-${this.abaAtiva}"></div>
      </div>
    `;

    this.dialog.querySelector('[data-fechar]')?.addEventListener('click', () => this.fechar());

    const tabs = Array.from(this.dialog.querySelectorAll<HTMLButtonElement>('[data-aba]'));
    tabs.forEach((btn, idx) => {
      btn.addEventListener('click', () => this.selecionarAba(btn.dataset.aba as AbaComtur));
      btn.addEventListener('keydown', (ev) => {
        if (ev.key === 'ArrowRight') {
          ev.preventDefault();
          this.selecionarAba(tabs[(idx + 1) % tabs.length].dataset.aba as AbaComtur, true);
        } else if (ev.key === 'ArrowLeft') {
          ev.preventDefault();
          this.selecionarAba(tabs[(idx - 1 + tabs.length) % tabs.length].dataset.aba as AbaComtur, true);
        } else if (ev.key === 'Home') {
          ev.preventDefault();
          this.selecionarAba(tabs[0].dataset.aba as AbaComtur, true);
        } else if (ev.key === 'End') {
          ev.preventDefault();
          this.selecionarAba(tabs[tabs.length - 1].dataset.aba as AbaComtur, true);
        }
      });
    });
  }

  private renderConteudo(): void {
    const body = this.dialog.querySelector<HTMLElement>('#panel-inst-conteudo');
    if (!body) return;

    if (this.abaAtiva === 'projeto') {
      body.innerHTML = `
        <section class="comtur-hero">
          <p class="comtur-lead">
            Guia aberto e gratuito em <strong>teamolondrina.com.br</strong> para o celular de quem visita ou mora em Londrina — com <strong>Satélite Híbrido</strong>, ${FOTOS.length} fotos de licença aberta com autor e licença indicados, curadoria gastronômica e boêmia independente e a <em>Rota Negra e Indígena</em> — proposto como bem público digital à governança compartilhada com o <strong>COMTUR</strong>, a <strong>CODEL</strong>, a <strong>ABRASEL</strong>, o <strong>Londrina Convention &amp; Visitors Bureau (LCVB)</strong> e o trade local. Nenhuma instituição pública apoiou ou validou formalmente o projeto até o momento.
          </p>
          <div class="comtur-strip-editorial" aria-label="Indicadores do guia">
            <div class="strip-metric"><strong>${ATRATIVOS.length}</strong><span>Lugares</span></div>
            <div class="strip-metric"><strong>${ROTEIROS.length}</strong><span>Roteiros no GPS</span></div>
            <div class="strip-metric"><strong>${FOTOS.length}</strong><span>Fotos de licença aberta</span></div>
            <div class="strip-metric"><strong>9</strong><span>Distritos (Lei 13.718)</span></div>
          </div>
        </section>

        <section class="comtur-secao">
          <h3>Quem assina esta proposta</h3>
          <div class="parceiros-grid">
            <article class="parceiro-card">
              <span class="parceiro-tag">Tecnologia &amp; Cartografia Web</span>
              <h4>Simprax</h4>
              <p>Startup londrinense responsável pela engenharia de software, cartografia vetorial aberta (OpenStreetMap), desempenho mobile e operação contínua.</p>
              <a href="https://www.simprax.ai" target="_blank" rel="noopener noreferrer">simprax.ai ${uiIconSvg('external', 13)}</a>
            </article>
            <article class="parceiro-card">
              <span class="parceiro-tag">OSC · Editais &amp; Impacto ESG</span>
              <h4>Nossa Comunidade Sustentável (NCS)</h4>
              <p>Organização da Sociedade Civil parceira na captação via editais (PROMIC, PNAB, SETU-PR/Sebrae), governança aberta e relatórios de impacto ODS.</p>
              <a href="https://www.ncs.org.br" target="_blank" rel="noopener noreferrer">ncs.org.br ${uiIconSvg('external', 13)}</a>
            </article>
            <article class="parceiro-card">
              <span class="parceiro-tag">Curadoria Territorial &amp; Patrimônio</span>
              <h4>Prof.ª Eliane Aparecida Candoti</h4>
              <p>Historiadora, educadora, coautora de <em>História e Geografia — Londrina</em> e conselheira do COMTUR. Curadoria patrimonial, ponte com o <em>Estudo da Cidade</em> e autoria do roteiro <strong>Caminhos da Memória: Rota Negra e Indígena</strong> (2 anos em campo, com referências do NEAB/UEL).</p>
            </article>
          </div>
        </section>

        <section class="comtur-secao neutralidade-box">
          <h3>Neutralidade Editorial &amp; Inclusão Aberta do Trade</h3>
          <p>
            O <strong>Te Amo Londrina</strong> não pratica ranking pago nem cobra taxa de adesão. A curadoria inicial de cafés, mercados, feiras, restaurantes e bares segue <strong>três critérios objetivos</strong>: (1) longevidade e memória local, (2) reconhecimento público independente (<em>Rota do Café PR</em>, <em>Comida di Buteco</em>, <em>Prêmio Bom Gourmet</em>, <em>Thai Select</em>, Vilas Culturais) e (3) equilíbrio geográfico nas 7 regiões e 9 distritos.
          </p>
          <p>
            Qualquer estabelecimento ou iniciativa cultural regularizada de Londrina pode solicitar <strong>inclusão gratuita, atualização de horário, envio de foto própria autorizada ou remoção imediata</strong> pelo canal editorial aberto — com convite permanente à co-curadoria junto ao <strong>COMTUR</strong>, <strong>CODEL</strong>, <strong>LCVB</strong> e <strong>ABRASEL</strong>.
          </p>
        </section>

        <section class="comtur-secao">
          <h3>Ativos permanentes para o ecossistema de Londrina</h3>
          <p>
            Construído sobre dados municipais oficiais (divisas dos 9 distritos da Lei nº 13.718 / IPPUL) em complementaridade com o portal estadual <em>Viaje Paraná</em> e o projeto irmão <a href="https://ncs.org.br/londrina-2d/" target="_blank" rel="noopener noreferrer">Londrina 2D ${uiIconSvg('external', 12)}</a>, o <strong>Te Amo Londrina</strong> entrega cinco frentes práticas ao trade e à gestão pública:
          </p>
          <ul class="ativos-lista">
            <li><strong>Atlas Terra Roxa + Satélite Híbrido (e Modo 2D automático):</strong> alternância em um toque entre mapa editorial e imagem aérea com nomes de ruas sempre legíveis por cima, operando inclusive em celulares e navegadores sem WebGL.</li>
            <li><strong>Display QR Code imediato para hotéis e eventos:</strong> qualquer recepção, café ou congresso gera aqui mesmo seu cartaz imprimível (“O que fazer perto daqui”), apontando direto para <code>teamolondrina.com.br</code>.</li>
            <li><strong>Observatório Digital de Demanda Turística (LGPD):</strong> relatórios trimestrais agregados e sem rastreamento pessoal para COMTUR, CODEL e LCVB — mostrando quais atrativos e roteiros mais recebem cliques em “Como chegar”, horários de pico e sazonalidade em congressos e ExpoLondrina.</li>
            <li><strong>Inclusão gratuita e atualização contínua:</strong> canal editorial aberto para bares, cafés, guias CADASTUR, museus e entidades atualizarem horários, fotos próprias autorizadas e programação em minutos.</li>
            <li><strong>Cobertura fotográfica com crédito completo:</strong> ${FOTOS.length} fotos de licença aberta com autoria, título, origem e licença indicados (zero scraping com copyright) + Placa Editorial com acesso direto a fotos no Google Maps e parceria aberta com o <em>Blog Londrina</em> (mediante termo formal do N.COM/PML).</li>
          </ul>
          <div class="comtur-cta-linha">
            <button type="button" class="btn-primario" data-ir-aba="parceiros">Gerar Display QR e ver proposta para Empresas &amp; Hotéis ${uiIconSvg('arrowRight', 14)}</button>
            <button type="button" class="btn-secundario" data-ir-aba="colaborar">Sugerir atualização ou foto</button>
          </div>
        </section>
      `;
    } else if (this.abaAtiva === 'parceiros') {
      const msgMidiaKit =
        'Olá! Vi o guia interativo Te Amo Londrina e gostaria de receber o Mídia Kit / proposta de parceria para empresas ou hotéis.';
      body.innerHTML = `
        <section class="comtur-secao">
          <h3>Para Hotéis, Cafés, Congressos e Empresas Parceiras</h3>
          <p>
            Quem gerencia um hotel, restaurante ou congresso em Londrina conhece a pergunta de todo check-in: <em>“o que dá para fazer hoje à tarde ou à noite por aqui?”</em>. Colocar o <strong>Te Amo Londrina</strong> na recepção <strong>alivia perguntas repetitivas da equipe, melhora a experiência e a nota do hóspede no Booking/Google</strong> e conecta marcas locais ao visitante no exato momento em que ele decide onde ir.
          </p>

          <div class="apoiadores-slots">
            <article class="slot-card">
              <span class="slot-etiqueta">ESG &amp; Marca Cidadã</span>
              <h4>Mantenedor Institucional</h4>
              <p>Para empresas londrinenses que querem associar sua marca à hospitalidade e cultura da cidade com prestação de contas clara.</p>
              <ul class="slot-entregas">
                <li>Assinatura discreta no guia e no Kit QR Code oficial</li>
                <li>Relatório trimestral de alcance e cliques em rotas</li>
                <li>Relatório de impacto ESG / Agenda 2030 via OSC (NCS)</li>
              </ul>
            </article>
            <article class="slot-card">
              <span class="slot-etiqueta">Brand Fit por Território</span>
              <h4>Patrocinador de Roteiro</h4>
              <p>Associação editorial da marca a um roteiro afinado ao seu setor — como <em>Capital do Café</em>, <em>Orla dos Lagos &amp; Bike</em> ou <em>Distritos Rurais</em>.</p>
              <ul class="slot-entregas">
                <li>Selo “Roteiro apresentado por” no card e no mapa</li>
                <li>Destaque no display QR temático para eventos e feiras</li>
                <li>Métricas trimestrais de ativações e aberturas no GPS</li>
                <li><strong>Independência garantida:</strong> apoio editorial transparente — nunca compra posição no mapa nem exclui negócios da curadoria independente</li>
              </ul>
            </article>
            <article class="slot-card">
              <span class="slot-etiqueta">Distribuição &amp; Tração Local</span>
              <h4>Ponto Anfitrião (Hotéis &amp; Cafés)</h4>
              <p>Gratuito para hotéis, cafés, restaurantes, museus e organizadores de congressos em Londrina.</p>
              <ul class="slot-entregas">
                <li>Display QR Code imprimível (gere logo abaixo em 10 s)</li>
                <li>Roteiro de boas-vindas personalizado para seus hóspedes</li>
                <li>Opção de gentileza ou benefício no Passaporte Pé-Vermelho</li>
              </ul>
            </article>
          </div>
        </section>

        <section class="comtur-secao qr-builder-box">
          <div class="qr-builder-head">
            <div>
              <span class="slot-etiqueta">${uiIconSvg('qr', 13)} Pronto para imprimir (A5 / A4)</span>
              <h3>Gere agora o Display QR Code para sua recepção ou evento</h3>
              <p>Personalize com o nome do seu hotel, café ou congresso, escolha um roteiro de entrada (opcional) e baixe na hora em alta resolução.</p>
            </div>
          </div>

          <div class="qr-builder-grid">
            <div class="qr-builder-form">
              <label>
                <span>Nome do hotel, café, loja ou evento</span>
                <input type="text" id="qr-host-nome" maxlength="46" placeholder="Ex.: Hotel Boulevard Londrina · Congresso UEL" value="${escapeHtml(this.nomeHostQr)}" />
              </label>
              <label>
                <span>Página de abertura ao escanear</span>
                <select id="qr-host-roteiro">
                  <option value="">Mapa geral de Londrina (${ATRATIVOS.length} lugares)</option>
                  ${ROTEIROS.map(
                    (r) =>
                      `<option value="${escapeHtml(r.id)}" ${this.roteiroQrId === r.id ? 'selected' : ''}>Roteiro: ${escapeHtml(r.nome)} (${escapeHtml(r.duracao)})</option>`,
                  ).join('')}
                </select>
              </label>
              <button type="button" class="btn-primario" id="btn-baixar-display-qr">
                ${uiIconSvg('qr', 15)} Baixar Display QR imprimível (PNG)
              </button>
              <p class="qr-builder-dica">Imprima em papel 180 g ou coloque em acrílico A5 no balcão, elevador ou mesas.</p>
            </div>
            <div class="qr-builder-preview">
              <canvas id="canvas-display-qr" aria-label="Prévia do Display QR Code imprimível"></canvas>
            </div>
          </div>
        </section>

        <div class="apoiadores-contato">
          <div>
            <h4>Receba o Mídia Kit completo ou alinhe patrocínio institucional</h4>
            <p>Estrutura formal pronta para patrocínio direto, incentivo cultural (PROMIC / PNAB) ou parceria via <strong>Simprax</strong> e <strong>NCS</strong>.</p>
          </div>
          <div class="apoiadores-links">
            <a class="btn-primario" href="${escapeHtml(urlWhatsAppEquipe(msgMidiaKit))}" target="_blank" rel="noopener noreferrer">
              ${uiIconSvg('share', 15)} Falar no WhatsApp (43) 99671-9999
            </a>
            <a class="btn-secundario" href="mailto:contato@simprax.ai?subject=${encodeURIComponent('Parceria Te Amo Londrina — Mídia Kit / Ponto Anfitrião')}">
              Enviar e-mail direto
            </a>
          </div>
        </div>
      `;

      this.bindGeradorQr(body);
    } else if (this.abaAtiva === 'agenda2030') {
      body.innerHTML = `
        <section class="comtur-secao">
          <h3>Alinhamento à Agenda 2030 (ONU)</h3>
          <p>
            A conexão com os <strong>Objetivos de Desenvolvimento Sustentável (ODS)</strong> estrutura a governança do projeto, qualifica candidaturas a editais públicos (PROMIC, PNAB, SETU-PR/Sebrae) e gera indicadores objetivos para empresas parceiras com metas ESG — sem poluir a navegação do visitante.
          </p>
          <div class="ods-cards-grid">
            ${ODS_LISTA.map((o) => {
              const qtd = ATRATIVOS.filter((a) => a.ods.includes(o.codigo)).length;
              return `
                <article class="ods-card-detail" style="--ods-cor: ${o.cor}">
                  <div class="ods-card-num" style="background: ${o.cor}; color: ${o.corTextoNoFundo}">ODS ${o.numero}</div>
                  <div>
                    <h4>${escapeHtml(o.titulo)}</h4>
                    <p class="ods-meta">${escapeHtml(o.metaTurismo)}</p>
                    <p>${escapeHtml(o.descricaoCurta)}</p>
                    <span class="ods-contagem" style="color: ${o.corTextoClaro}">${qtd} atrativos mapeados em Londrina</span>
                  </div>
                </article>
              `;
            }).join('')}
          </div>
        </section>
      `;
    } else if (this.abaAtiva === 'creditos') {
      const agrupados = new Map<
        string,
        { autor: string; acervo: string; licenca: string; licencaUrl: string; qtd: number }
      >();
      for (const f of FOTOS) {
        const chave = `${f.autor.toLowerCase()}|${f.acervo.toLowerCase()}|${f.licenca}`;
        const atual = agrupados.get(chave);
        if (atual) atual.qtd++;
        else {
          agrupados.set(chave, {
            autor: f.autor,
            acervo: f.acervo,
            licenca: f.licenca,
            licencaUrl: f.licencaUrl,
            qtd: 1,
          });
        }
      }

      const comFoto = new Set(FOTOS.map((f) => f.espaco)).size;

      body.innerHTML = `
        <section class="comtur-secao">
          <h3>Fontes, Referências e Base Cartográfica</h3>
          <ul class="fontes-lista">
            ${FONTES.map((f) => {
              const u = safeHttpsUrl(f.url);
              return `
                <li>
                  <strong>${escapeHtml(f.titulo)}</strong> — <span>${escapeHtml(f.autoria)}</span>
                  <p>${escapeHtml(f.descricao)} ${u ? `<a href="${escapeHtml(u)}" target="_blank" rel="noopener noreferrer">Acessar ${uiIconSvg('external', 12)}</a>` : ''}</p>
                </li>`;
            }).join('')}
          </ul>
        </section>

        <section class="comtur-secao">
          <h3>Política de Imagens, Cobertura e Atribuição TASL</h3>
          <p>${escapeHtml(POLITICA_FOTOS)}</p>
          <div class="blog-londrina-nota">
            <strong>Compromisso editorial de cobertura fotográfica (${FOTOS.length} fotos em ${comFoto} de ${ATRATIVOS.length} lugares):</strong> publicamos exclusivamente fotografias sob licença aberta indicada na origem (Wikimedia Commons CC0/DP/CC BY/CC BY-SA), com atribuição TASL completa. Nos espaços privados ou ainda sem foto aberta, exibimos a <strong>Placa Editorial</strong> com acesso direto a fotos no Google Maps e convite gratuito para o próprio responsável enviar foto autoral autorizada — além da parceria em andamento com o N.COM/PML para imagens do <strong>Blog Londrina</strong>.
          </div>
          <div class="creditos-tabela-wrap">
            <table class="creditos-tabela">
              <thead>
                <tr>
                  <th>Fotógrafo(a)</th>
                  <th>Acervo</th>
                  <th>Licença (clicável)</th>
                  <th>Fotos</th>
                </tr>
              </thead>
              <tbody>
                ${Array.from(agrupados.values())
                  .sort((a, b) => b.qtd - a.qtd)
                  .map((c) => {
                    const licUrl = safeHttpsUrl(c.licencaUrl);
                    return `
                      <tr>
                        <td>${escapeHtml(c.autor)}</td>
                        <td>${escapeHtml(c.acervo)}</td>
                        <td>${licUrl ? `<a href="${escapeHtml(licUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(c.licenca)}</a>` : escapeHtml(c.licenca)}</td>
                        <td class="mono-inline">${c.qtd}</td>
                      </tr>`;
                  })
                  .join('')}
              </tbody>
            </table>
          </div>
          <p class="creditos-codigo-nota">
            Projeto de código-fonte aberto (Simprax · licença MIT) com dados e licenças abertos para consulta no
            <a href="https://github.com/CS-Hub-Tecnologia-de-Validacao-LTDA/mapa-turistico-londrina" target="_blank" rel="noopener noreferrer">repositório aberto ${uiIconSvg('external', 12)}</a>.
          </p>
        </section>
      `;
    } else {
      body.innerHTML = `
        <section class="comtur-secao">
          <h3>Ajude a manter o guia vivo</h3>
          <p>
            Conhece um lugar marcante no seu bairro ou distrito, notou mudança de horário ou quer ceder uma fotografia autoral com crédito? Preencha abaixo e envie direto para nossa equipe editorial — sem precisar criar conta em nenhuma plataforma.
          </p>

          <form class="colab-form" id="form-colaboracao">
            <label>
              <span>Tipo de contribuição</span>
              <select id="colab-tipo">
                <option value="Incluir meu bar, café, restaurante ou negócio (gratuito)">Incluir meu bar, café, restaurante ou negócio (gratuito)</option>
                <option value="Enviar foto própria autorizada do meu estabelecimento">Enviar foto própria autorizada do meu estabelecimento</option>
                <option value="Novo ponto turístico ou memória de bairro">Novo ponto turístico ou memória de bairro</option>
                <option value="Fotografia autoral (CC BY-SA) ou autorizada pelo N.COM / Blog Londrina">Fotografia autoral (CC BY-SA) ou autorizada pelo N.COM / Blog Londrina</option>
                <option value="Corrigir horário ou solicitar remoção de ficha">Corrigir horário ou solicitar remoção de ficha</option>
                <option value="Sugestão de novo roteiro temático">Sugestão de novo roteiro temático</option>
              </select>
            </label>
            <label>
              <span>Lugar ou assunto</span>
              <input type="text" id="colab-assunto" required placeholder="Ex.: Café rural em Warta, horário do Parque Arthur Thomas..." value="${escapeHtml(this.assuntoColaboracao)}" />
            </label>
            <label>
              <span>Detalhes, endereço, história ou link da foto</span>
              <textarea id="colab-detalhes" rows="4" required placeholder="Conte onde fica, horários de visitação ou, no caso de fotos, informe autoria completa e licença/autorização de uso."></textarea>
            </label>
            <label>
              <span>Seu nome / bairro ou entidade (opcional)</span>
              <input type="text" id="colab-autor" placeholder="Ex.: João Silva · Guia CADASTUR / Morador da Zona Norte" />
            </label>

            <div class="colab-acoes">
              <button type="submit" class="btn-primario">${uiIconSvg('share', 15)} Enviar no WhatsApp (43) 99671-9999</button>
              <button type="button" class="btn-secundario" id="btn-enviar-email">Abrir no E-mail</button>
              <button type="button" class="btn-secundario" id="btn-copiar-sugestao">${uiIconSvg('copy', 15)} Copiar texto</button>
            </div>
            <p class="colab-status" id="colab-status" aria-live="polite"></p>
          </form>
        </section>
      `;

      this.bindFormularioColaboracao(body);
    }

    body.querySelectorAll<HTMLButtonElement>('[data-ir-aba]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const alvo = btn.dataset.irAba as AbaComtur;
        this.selecionarAba(alvo, true);
      });
    });
  }

  private bindGeradorQr(body: HTMLElement): void {
    const canvas = body.querySelector<HTMLCanvasElement>('#canvas-display-qr');
    const inputHost = body.querySelector<HTMLInputElement>('#qr-host-nome');
    const selectRoteiro = body.querySelector<HTMLSelectElement>('#qr-host-roteiro');
    const btnBaixar = body.querySelector<HTMLButtonElement>('#btn-baixar-display-qr');
    if (!canvas) return;

    const urlBase =
      window.location.hostname === '127.0.0.1' ||
      window.location.hostname === 'localhost' ||
      window.location.hostname.endsWith('.pages.dev')
        ? 'https://teamolondrina.com.br/'
        : `${window.location.origin}/`;

    let timer: number | undefined;
    const desenhar = async () => {
      const { renderizarDisplayQr } = await import('../lib/displayQr');
      await renderizarDisplayQr(canvas, {
        nomeEstabelecimento: this.nomeHostQr,
        roteiroId: this.roteiroQrId,
        urlBase,
      });
    };

    void desenhar();

    inputHost?.addEventListener('input', () => {
      this.nomeHostQr = inputHost.value;
      window.clearTimeout(timer);
      timer = window.setTimeout(() => void desenhar(), 90);
    });

    selectRoteiro?.addEventListener('change', () => {
      this.roteiroQrId = selectRoteiro.value;
      void desenhar();
    });

    btnBaixar?.addEventListener('click', async () => {
      const { baixarDisplayQrPng } = await import('../lib/displayQr');
      const ok = await baixarDisplayQrPng(canvas, this.nomeHostQr);
      this.onToast(ok ? 'Display QR imprimível salvo em PNG!' : 'Não foi possível gerar o PNG do Display QR.');
    });
  }

  private bindFormularioColaboracao(body: HTMLElement): void {
    const form = body.querySelector<HTMLFormElement>('#form-colaboracao');
    const btnEmail = body.querySelector<HTMLButtonElement>('#btn-enviar-email');
    const btnCopiar = body.querySelector<HTMLButtonElement>('#btn-copiar-sugestao');
    const statusEl = body.querySelector<HTMLElement>('#colab-status');

    const montarTexto = () => {
      const tipo = body.querySelector<HTMLSelectElement>('#colab-tipo')?.value || '';
      const assunto = body.querySelector<HTMLInputElement>('#colab-assunto')?.value.trim() || '';
      const detalhes = body.querySelector<HTMLTextAreaElement>('#colab-detalhes')?.value.trim() || '';
      const autor = body.querySelector<HTMLInputElement>('#colab-autor')?.value.trim() || 'Não informado';
      return {
        assunto: `[Te Amo Londrina] ${assunto || tipo}`,
        texto: `Sugestão para o Guia Te Amo Londrina\n\nTipo: ${tipo}\nLugar/Assunto: ${assunto}\nEnviado por: ${autor}\n\nDetalhes e créditos:\n${detalhes}`,
      };
    };

    form?.addEventListener('submit', (ev) => {
      ev.preventDefault();
      if (!form.reportValidity()) return;
      const { texto } = montarTexto();
      window.open(urlWhatsAppEquipe(texto), '_blank', 'noopener,noreferrer');
      if (statusEl) statusEl.textContent = 'Abrimos o WhatsApp da equipe editorial com sua sugestão pronta!';
    });

    btnEmail?.addEventListener('click', () => {
      if (form && !form.reportValidity()) return;
      const { assunto, texto } = montarTexto();
      window.location.href = `mailto:contato@simprax.ai?subject=${encodeURIComponent(assunto)}&body=${encodeURIComponent(texto)}`;
      if (statusEl) statusEl.textContent = 'Abrimos seu aplicativo de e-mail com a sugestão preenchida.';
    });

    btnCopiar?.addEventListener('click', async () => {
      if (form && !form.reportValidity()) return;
      const { texto } = montarTexto();
      try {
        await navigator.clipboard.writeText(texto);
        if (statusEl) statusEl.textContent = 'Texto copiado! Pode colar direto no WhatsApp ou e-mail.';
        this.onToast('Sugestão copiada para a área de transferência.');
      } catch {
        if (statusEl) statusEl.textContent = 'Não foi possível copiar automaticamente.';
      }
    });
  }
}
