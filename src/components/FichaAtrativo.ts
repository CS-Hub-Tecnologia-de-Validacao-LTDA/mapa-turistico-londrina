import { memoriaDaFicha } from '../lib/memoria';
import pares from '../data/atlas-irmaos.json';
const atalhos = new Map(Object.entries(pares).map(([pr, ld]) => [ld, pr]));
import {
  CATEGORIAS_POR_ID,
  ODS_POR_CODIGO,
  REGIOES_POR_ID,
  todasFotosDoAtrativo,
  urlComoChegar,
  urlWhatsAppEquipe,
  urlWhatsAppTexto,
} from '../data/catalogo';
import { distanciaKm, formatarCoordsDms, formatarDistancia } from '../lib/geo';
import { escapeHtml, safeHttpsUrl } from '../lib/html';
import { iconeCategoriaSvg, uiIconSvg, vinhetaCartograficaSvg } from '../lib/icones';
import type { Atrativo, FotoRegistro } from '../types';

export interface CallbacksFicha {
  onFechar: () => void;
  onAlternarCarimbo: (atrativoId: string) => void;
  onAbrirColaboracao: (assuntoInicial?: string) => void;
  onAbrirAgenda2030: () => void;
  onAbrirLightbox: (foto: FotoRegistro) => void;
  onToast: (msg: string) => void;
}

export class FichaAtrativo {
  private container: HTMLElement;
  private callbacks: CallbacksFicha;
  private atrativoAtual: Atrativo | null = null;
  private fotoIndex = 0;
  private elementoRetornoFoco: HTMLElement | null = null;

  constructor(container: HTMLElement, callbacks: CallbacksFicha) {
    this.container = container;
    this.callbacks = callbacks;
    this.container.inert = true;
  }

  private aplicarFocusTrapMobile(ativo: boolean): void {
    const isMobile = window.innerWidth < 960;
    const travar = ativo && isMobile;
    for (const sel of ['.topbar', '#mapa-palco', '#painel-lateral']) {
      const el = document.querySelector<HTMLElement>(sel);
      if (el) el.inert = travar;
    }
  }

  public abrir(
    atrativo: Atrativo,
    carimbado: boolean,
    dataCarimbo?: string,
    coordsUsuario?: [number, number] | null,
  ): void {
    if (!this.atrativoAtual && document.activeElement instanceof HTMLElement) {
      this.elementoRetornoFoco = document.activeElement;
    }
    this.atrativoAtual = atrativo;
    this.fotoIndex = 0;
    this.render(carimbado, dataCarimbo, coordsUsuario || null);
    this.container.inert = false;
    this.container.classList.add('is-open');
    this.container.setAttribute('aria-hidden', 'false');
    this.aplicarFocusTrapMobile(true);
    this.container.scrollTop = 0;
    const seletorFechar = window.innerWidth < 960 ? '.ficha-voltar-mobile' : '.ficha-fechar-desktop';
    // O botão precisa estar visível e fora do estado inert antes de receber o foco.
    window.requestAnimationFrame(() => window.requestAnimationFrame(() => {
      if (this.atrativoAtual !== atrativo || this.container.contains(document.activeElement)) return;
      this.container.querySelector<HTMLButtonElement>(seletorFechar)?.focus({ preventScroll: true });
    }));
  }

  public atualizarEstadoCarimbo(carimbado: boolean, dataCarimbo?: string): void {
    if (!this.atrativoAtual) return;
    const btn = this.container.querySelector<HTMLButtonElement>('[data-carimbar]');
    if (!btn) return;
    btn.classList.toggle('is-carimbado', carimbado);
    btn.setAttribute('aria-pressed', String(carimbado));
    const dataTxt = dataCarimbo ? ` (${escapeHtml(dataCarimbo.split('-').reverse().join('/'))})` : '';
    btn.innerHTML = `
      ${uiIconSvg(carimbado ? 'check' : 'passport', 17)}
      <span>${this.atrativoAtual.modoLeitura ? (carimbado ? 'Lido' + dataTxt + ' · Desmarcar' : 'Marcar como lido') : carimbado ? `Carimbado no Passaporte${dataTxt}` : 'Carimbar visita no Passaporte'}</span>
    `;
  }

  public fechar(): void {
    if (!this.atrativoAtual) return;
    this.atrativoAtual = null;
    this.container.classList.remove('is-open');
    this.container.setAttribute('aria-hidden', 'true');
    this.container.inert = true;
    this.aplicarFocusTrapMobile(false);

    if (this.elementoRetornoFoco && this.elementoRetornoFoco.isConnected) {
      this.elementoRetornoFoco.focus();
    } else {
      const fallback =
        window.innerWidth < 960
          ? document.querySelector<HTMLElement>('#btn-toggle-sheet')
          : document.querySelector<HTMLElement>('#tab-explorar');
      fallback?.focus();
    }
    this.elementoRetornoFoco = null;
  }

  public sincronizarViewport(): void {
    this.aplicarFocusTrapMobile(this.atrativoAtual !== null);
  }

  public estaAberta(): boolean {
    return this.atrativoAtual !== null;
  }

  /**
   * Crédito TASL limpo de 1 linha sobre a foto hero (sem jargão técnico "640 px WebP" na capa);
   * clicar em "adaptada / detalhes" ou na foto abre o Lightbox com a ficha TASL integral.
   */
  private montarCreditoHtml(foto: FotoRegistro): string {
    const licUrl = safeHttpsUrl(foto.licencaUrl);
    const origUrl = safeHttpsUrl(foto.origem);
    const licencaHtml = licUrl
      ? `<a href="${escapeHtml(licUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(foto.licenca)}</a>`
      : escapeHtml(foto.licenca);
    const origemHtml = origUrl
      ? ` · <a href="${escapeHtml(origUrl)}" target="_blank" rel="noopener noreferrer">Fonte</a>`
      : '';
    return `Foto: ${escapeHtml(foto.autor)} · ${licencaHtml}${origemHtml} · <button type="button" class="credito-detalhe-btn" data-zoom-foto title="${escapeHtml(foto.alterada)}">adaptada</button>`;
  }

  private render(
    carimbado: boolean,
    dataCarimbo: string | undefined,
    coordsUsuario: [number, number] | null,
  ): void {
    const a = this.atrativoAtual;
    if (!a) return;

    const cat = CATEGORIAS_POR_ID.get(a.categoria);
    const regiao = REGIOES_POR_ID.get(a.regiao);
    const fotos = todasFotosDoAtrativo(a);
    const fotoAtiva = fotos[this.fotoIndex];
    const cor = cat?.cor || '#983622';
    const dist = coordsUsuario && a.id !== 'salto-apucaraninha' ? formatarDistancia(distanciaKm(coordsUsuario, a.coords)) : null;

    const urlMapsFotos = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${a.nome}, ${a.endereco}, Londrina - PR`)}`;
    const urlEnviarFotoWa = urlWhatsAppEquipe(
      `Olá! Quero enviar uma foto própria autorizada de "${a.nome}" para publicação gratuita com crédito no guia Te Amo Londrina (teamolondrina.com.br).`,
    );

    const montarVinhetaEditorialHtml = () => `
      <div class="ficha-vinheta-canvas">
        ${vinhetaCartograficaSvg(a, cor, a.subtipo || cat?.nome || 'Londrina')}
      </div>
      <div class="ficha-vinheta-bar">
        <a href="${escapeHtml(urlMapsFotos)}" target="_blank" rel="noopener noreferrer" class="vinheta-acao-link">
          ${uiIconSvg('camera', 13)} Ver fotos no Google Maps
        </a>
        <a href="${escapeHtml(urlEnviarFotoWa)}" target="_blank" rel="noopener noreferrer" class="vinheta-acao-link">
          Enviar foto do local
        </a>
      </div>
    `;

    const eGastronomia =
      a.categoria === 'sabores' ||
      a.categoria === 'boemia' ||
      a.id === 'venda-dos-pretos' ||
      a.id === 'cafe-colonial-vila-da-nata';

    const blocoMidia = fotoAtiva
      ? `
        <div class="ficha-hero">
          <div id="ficha-foto-painel" class="ficha-hero-painel" role="tabpanel">
            <button type="button" class="ficha-hero-zoom" data-zoom-foto aria-label="Ampliar fotografia e ver detalhes de autoria">
              <img
                id="ficha-img-ativa"
                src="./${escapeHtml(fotoAtiva.arquivo)}"
                alt="${escapeHtml(fotoAtiva.legenda)}"
                width="${fotoAtiva.largura}"
                height="${fotoAtiva.altura}"
                decoding="async"
                fetchpriority="high"
                style="object-position: ${escapeHtml(fotoAtiva.objectPosition || 'center center')}"
              />
            </button>
          </div>
          <div class="ficha-hero-grad"></div>
          ${
            fotos.length > 1
              ? `<div class="ficha-foto-controles" role="group" aria-label="Controles de fotografias do local">
                  <button type="button" class="ficha-foto-nav" data-foto-dir="-1" aria-label="Foto anterior">${uiIconSvg('back', 14)}</button>
                  <div class="ficha-foto-dots" role="tablist" aria-label="Selecionar fotografia">
                    ${fotos
                      .map(
                        (f, idx) => `
                      <button
                        type="button"
                        role="tab"
                        aria-controls="ficha-foto-painel"
                        aria-selected="${idx === this.fotoIndex}"
                        tabindex="${idx === this.fotoIndex ? '0' : '-1'}"
                        class="ficha-foto-tab ${idx === this.fotoIndex ? 'is-active' : ''}"
                        data-foto-idx="${idx}"
                        aria-label="Foto ${idx + 1} de ${fotos.length}: ${escapeHtml(f.legenda)}"
                      >
                        ${idx + 1}
                      </button>`,
                      )
                      .join('')}
                  </div>
                  <button type="button" class="ficha-foto-nav" data-foto-dir="1" aria-label="Próxima foto">${uiIconSvg('forward', 14)}</button>
                </div>`
              : ''
          }
          <div class="ficha-foto-credito" id="ficha-foto-credito">
            ${this.montarCreditoHtml(fotoAtiva)}
          </div>
        </div>
      `
      : `
        <div class="ficha-hero ficha-hero-vinheta">
          ${montarVinhetaEditorialHtml()}
        </div>
      `;

    const odsResumo = a.ods
      .map((codigo) => {
        const ods = ODS_POR_CODIGO.get(codigo);
        return ods ? `ODS ${ods.numero}` : '';
      })
      .filter(Boolean)
      .join(', ');

    const urlCompartilhar = `${window.location.origin}/lugar/${encodeURIComponent(a.id)}/`;
    const textoShare = `Olha esse lugar em Londrina: ${a.nome} — ${a.resumo} ${urlCompartilhar}`;

    const linkOficialSeguro = safeHttpsUrl(a.linkOficial);
    const linkL2dSeguro = safeHttpsUrl(a.linkLondrina2D);
    const equivalente = atalhos.get(a.id);
    const urlParana = equivalente ? 'https://teamoparana.com.br/?lugar=' + encodeURIComponent(equivalente)
      : 'https://teamoparana.com.br/?cidade=4113700';
    const leitura = !!a.modoLeitura;
    const linkSmeSeguro = safeHttpsUrl(a.linkConhecerLondrina);
    const dataTxt = dataCarimbo ? ` (${escapeHtml(dataCarimbo.split('-').reverse().join('/'))})` : '';

    this.container.innerHTML = `
      <div class="ficha-shell">
        <div class="ficha-barra-topo">
          <button type="button" class="ficha-voltar ficha-voltar-mobile" data-fechar aria-label="Voltar ao mapa">
            ${uiIconSvg('back', 16)}
            <span>Mapa</span>
          </button>
          <span class="ficha-topo-regiao-desktop mono-inline">
            ${leitura ? 'Referência territorial' : escapeHtml(formatarCoordsDms(a.coords))}
          </span>
          <div class="ficha-topo-acoes">
            <button
              type="button"
              class="btn-icone-discreto"
              data-compartilhar
              title="Compartilhar lugar (WhatsApp ou menu do dispositivo)"
              aria-label="Compartilhar este lugar"
            >
              ${uiIconSvg('share', 16)}
            </button>
            <button
              type="button"
              class="btn-icone-discreto"
              data-copiar-link
              title="Copiar link direto deste lugar"
              aria-label="Copiar link deste lugar"
            >
              ${uiIconSvg('copy', 16)}
            </button>
            <button type="button" class="btn-icone-discreto ficha-fechar-desktop" data-fechar aria-label="Fechar ficha">
              ${uiIconSvg('close', 16)}
            </button>
          </div>
        </div>

        ${blocoMidia}

        <div class="ficha-body">
          <div class="ficha-meta-linha">
            <span class="ficha-meta-item ficha-cat-tag" style="color: ${cor}">
              ${iconeCategoriaSvg(a.categoria, 14)} ${escapeHtml(a.subtipo || cat?.nome || a.categoria)}
            </span>
            <span class="ficha-meta-item">${escapeHtml(regiao?.nomeCurto || a.regiao)}</span>
            ${a.faixaPreco ? `<span class="ficha-meta-item ficha-preco-tag mono-inline">${escapeHtml(a.faixaPreco)}</span>` : ''}
            ${a.seloEspecial ? `<span class="ficha-meta-item selo-editorial">${escapeHtml(a.seloEspecial)}</span>` : ''}
            ${dist ? `<span class="ficha-meta-item meta-dist">a ${escapeHtml(dist)}</span>` : ''}
          </div>

          <h2 class="ficha-titulo">${escapeHtml(a.nome)}</h2>
          ${memoriaDaFicha(a.id) ? `<a class="ler-memoria" href="${memoriaDaFicha(a.id)}">Ler a memória deste lugar</a>` : ''}
          <p class="ficha-sub">
            <span>${escapeHtml(a.endereco)}</span>
            <span class="mono-inline ficha-ano-marco"> · ${escapeHtml(a.anoMarco)}</span>
          </p>

          <div class="ficha-grade-pratica">
            <div class="info-item">
              <span class="info-label">${uiIconSvg('clock', 13)} Horários</span>
              <strong>${escapeHtml(a.horarios)}</strong>
            </div>
            <div class="info-item">
              <span class="info-label">${uiIconSvg('ticket', 13)} Acesso e duração</span>
              <strong>${escapeHtml(a.acesso)} · ${escapeHtml(a.tempoVisita)}</strong>
            </div>
          </div>
          <p class="ficha-resumo">${escapeHtml(a.resumo)}</p>
          <a class="ler-memoria ler-historia" href="/lugar/${escapeHtml(a.id)}/">Abrir a história deste lugar →</a>

          <a class="rede-irma" href="${urlParana}">
            ${uiIconSvg('route', 22)}<span><b>Te Amo Paraná · Atlas estadual</b>${equivalente ? 'Ver este lugar na história do Paraná' : 'Descobrir Londrina na região norte'}</span> ${uiIconSvg('arrowRight', 18)}
          </a>
          ${leitura ? `<p>Leitura cultural sobre território Kaingang. O mapa não indica uma entrada nem autoriza visita.</p>
            <button type="button" data-carimbar class="btn-carimbar" aria-pressed="${carimbado}">
              ${uiIconSvg(carimbado ? 'check' : 'passport', 17)}
              <span>${carimbado ? 'Lido' + dataTxt + ' · Desmarcar' : 'Marcar como lido'}</span>
            </button>` : `<div class="ficha-acoes-primarias">
            <button
              type="button"
              class="btn-carimbar ${carimbado ? 'is-carimbado' : ''}"
              aria-pressed="${carimbado}"
              data-carimbar
            >
              ${uiIconSvg(carimbado ? 'check' : 'passport', 17)}
              <span>${carimbado ? `Carimbado no Passaporte${dataTxt}` : 'Carimbar visita no Passaporte'}</span>
            </button>

            <div class="ficha-rotas-externas" aria-label="Abrir rota no aplicativo de GPS">
              <a class="btn-chegar" href="${escapeHtml(urlComoChegar(a, 'google'))}" target="_blank" rel="noopener noreferrer">
                ${uiIconSvg('route', 15)} Como chegar (Maps)
              </a>
              <a class="btn-chegar-sec" href="${escapeHtml(urlComoChegar(a, 'waze'))}" target="_blank" rel="noopener noreferrer">
                Waze
              </a>
              <a class="btn-chegar-sec" href="${escapeHtml(urlComoChegar(a, 'osm'))}" target="_blank" rel="noopener noreferrer">
                OSM
              </a>
            </div>
          </div>`}



          ${
            a.imperdivel
              ? `<section class="ficha-imperdivel" style="--imp-cor: ${cor}">
                  <span class="imperdivel-label">${uiIconSvg(eGastronomia ? 'utensils' : 'pin', 13)} ${eGastronomia ? 'O que pedir · Imperdível' : 'Destaque · Imperdível'}</span>
                  <p>${escapeHtml(a.imperdivel)}</p>
                </section>`
              : ''
          }

          ${
            a.porQueVisitar
              ? `<section class="ficha-secao">
                  <h3>${leitura ? "Para estudar" : "Por que ir"}</h3>
                  <p>${escapeHtml(a.porQueVisitar)}</p>
                </section>`
              : ''
          }

          <section class="ficha-secao ficha-nota-editorial">
            <h3>História do lugar</h3>
            <p>${escapeHtml(a.voceSabia || '')}</p>
            ${
              a.depoimento
                ? `<blockquote class="ficha-depoimento">
                    “${escapeHtml(a.depoimento.texto)}”
                    <footer>— ${escapeHtml(a.depoimento.autoria)}</footer>
                  </blockquote>`
                : ''
            }
          </section>

          <section class="ficha-secao">
            <h3>Dica prática</h3>
            <p>${escapeHtml(a.dicaPratica || '')}</p>
            ${
              a.acessibilidade
                ? `<p class="ficha-acessibilidade"><strong>Acessibilidade (informação não conferida; confirme com o local antes de ir):</strong> ${escapeHtml(a.acessibilidade)}</p>`
                : ''
            }
          </section>

          <section class="ficha-rodape-links">
            ${
              linkOficialSeguro
                ? `<a href="${escapeHtml(linkOficialSeguro)}" target="_blank" rel="noopener noreferrer">Site / agenda oficial ${uiIconSvg('external', 13)}</a>`
                : ''
            }
            ${
              linkL2dSeguro
                ? `<a href="${escapeHtml(linkL2dSeguro)}" target="_blank" rel="noopener noreferrer">Ver em 3 épocas no Londrina 2D ${uiIconSvg('external', 13)}</a>`
                : ''
            }
            ${
              linkSmeSeguro
                ? `<a href="${escapeHtml(linkSmeSeguro)}" target="_blank" rel="noopener noreferrer">Estudo da Cidade (SME Londrina) ${uiIconSvg('external', 13)}</a>`
                : ''
            }
            ${
              odsResumo
                ? `<button type="button" class="link-editorial-sutil" data-ver-ods>
                    Alinhado à Agenda 2030 (${escapeHtml(odsResumo)}) ${uiIconSvg('arrowRight', 13)}
                  </button>`
                : ''
            }
            ${
              a.curadoria === 'curadoria-editorial'
                ? `<div class="ficha-curadoria-nota">
                    <p><strong>Curadoria editorial independente</strong> · Sem ranking pago nem taxa de adesão.</p>
                    <button type="button" class="ficha-curadoria-btn" data-sou-responsavel>
                      É responsável por este espaço ou comunidade? Envie foto autorizada, atualização ou pedido de ajuste gratuitamente ${uiIconSvg('arrowRight', 12)}
                    </button>
                  </div>`
                : ''
            }
            <button type="button" class="link-editorial-sutil" data-sugerir-melhoria>
              ${fotoAtiva ? 'Notou horário desatualizado? Sugira correção' : 'Tem foto livre ou autorizada deste lugar? Envie com crédito'}
            </button>
          </section>
        </div>
      </div>
    `;

    // Fallback elegante se imagem falhar ao carregar
    const img = this.container.querySelector<HTMLImageElement>('#ficha-img-ativa');
    img?.addEventListener('error', () => {
      const hero = this.container.querySelector('.ficha-hero');
      if (hero) {
        hero.className = 'ficha-hero ficha-hero-vinheta';
        hero.innerHTML = montarVinhetaEditorialHtml();
      }
    });

    this.container.querySelector('[data-sou-responsavel]')?.addEventListener('click', () => {
      this.callbacks.onAbrirColaboracao(`Responsável por: ${a.nome}`);
    });

    this.container.querySelectorAll<HTMLButtonElement>('[data-fechar]').forEach((btn) => {
      btn.addEventListener('click', () => this.callbacks.onFechar());
    });

    this.container.querySelector('[data-carimbar]')?.addEventListener('click', () => {
      this.callbacks.onAlternarCarimbo(a.id);
    });

    // Compartilhamento nativo com fallback explícito para WhatsApp (respeita AbortError)
    this.container.querySelector('[data-compartilhar]')?.addEventListener('click', async () => {
      if (typeof navigator.share === 'function') {
        try {
          await navigator.share({
            title: `${a.nome} — Te Amo Londrina`,
            text: `${a.nome} — ${a.resumo}`,
            url: urlCompartilhar,
          });
          return;
        } catch (err) {
          if (err instanceof DOMException && err.name === 'AbortError') return;
        }
      }
      window.open(urlWhatsAppTexto(textoShare), '_blank', 'noopener,noreferrer');
    });

    this.container.querySelector('[data-copiar-link]')?.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(urlCompartilhar);
        this.callbacks.onToast('Link direto copiado! Pronto para colar no WhatsApp.');
      } catch {
        this.callbacks.onToast('Não foi possível copiar automaticamente.');
      }
    });

    const ligarZoomButtons = () => {
      this.container.querySelectorAll('[data-zoom-foto]').forEach((el) => {
        el.addEventListener('click', () => {
          const atual = fotos[this.fotoIndex];
          if (atual) this.callbacks.onAbrirLightbox(atual);
        });
      });
    };
    ligarZoomButtons();

    this.container.querySelector('[data-ver-ods]')?.addEventListener('click', () => {
      this.callbacks.onAbrirAgenda2030();
    });

    this.container.querySelector('[data-sugerir-melhoria]')?.addEventListener('click', () => {
      this.callbacks.onAbrirColaboracao(
        fotoAtiva ? `Atualização sobre: ${a.nome}` : `Envio de fotografia livre para: ${a.nome}`,
      );
    });

    // Troca de foto IN-PLACE com WAI-ARIA Tabs completo (ArrowLeft/Right/Home/End + setas)
    const tabsFoto = Array.from(this.container.querySelectorAll<HTMLButtonElement>('[data-foto-idx]'));
    const trocarFoto = (novoIdx: number, moverFoco = false) => {
      const idx = (novoIdx + fotos.length) % fotos.length;
      const nova = fotos[idx];
      if (!nova) return;
      this.fotoIndex = idx;
      if (img) {
        img.src = `./${nova.arquivo}`;
        img.alt = nova.legenda;
        img.width = nova.largura;
        img.height = nova.altura;
        img.style.objectPosition = nova.objectPosition || 'center center';
      }
      const credEl = this.container.querySelector('#ficha-foto-credito');
      if (credEl) {
        credEl.innerHTML = this.montarCreditoHtml(nova);
        credEl.querySelector('[data-zoom-foto]')?.addEventListener('click', () => {
          this.callbacks.onAbrirLightbox(nova);
        });
      }
      tabsFoto.forEach((t, i) => {
        const ativo = i === idx;
        t.classList.toggle('is-active', ativo);
        t.setAttribute('aria-selected', String(ativo));
        t.tabIndex = ativo ? 0 : -1;
        if (ativo && moverFoco) t.focus();
      });
    };

    tabsFoto.forEach((btn, idx) => {
      btn.addEventListener('click', () => trocarFoto(idx));
      btn.addEventListener('keydown', (ev) => {
        if (ev.key === 'ArrowRight') {
          ev.preventDefault();
          trocarFoto(idx + 1, true);
        } else if (ev.key === 'ArrowLeft') {
          ev.preventDefault();
          trocarFoto(idx - 1, true);
        } else if (ev.key === 'Home') {
          ev.preventDefault();
          trocarFoto(0, true);
        } else if (ev.key === 'End') {
          ev.preventDefault();
          trocarFoto(fotos.length - 1, true);
        }
      });
    });

    this.container.querySelectorAll<HTMLButtonElement>('[data-foto-dir]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const dir = Number(btn.dataset.fotoDir || 1);
        trocarFoto(this.fotoIndex + dir);
      });
    });
  }
}
