import { ATRATIVOS_POR_ID, FOTOS, REGIOES } from '../data/catalogo';
import { escapeHtml, safeHttpsUrl } from '../lib/html';
import { uiIconSvg } from '../lib/icones';
import type { Atrativo, FotoRegistro, RegiaoId } from '../types';

/**
 * Galeria Fotográfica Editorial em <dialog> amplo + Lightbox de alta resolução com atribuição TASL completa.
 * Monta o shell uma única vez para preservar scroll e foco de teclado ao filtrar ou alternar para o Lightbox.
 */
export class GaleriaModal {
  private dialog: HTMLDialogElement;
  private onIrParaAtrativo: (atrativo: Atrativo) => void;
  private onAbrirColaboracao: (assunto?: string) => void;
  private regiaoFiltro: RegiaoId | 'todas' = 'todas';
  private ultimoFiltroRenderizado: RegiaoId | 'todas' | null = null;
  private fotoAmpliada: FotoRegistro | null = null;
  private ultimoFotoIdFocado: string | null = null;
  private scrollSalvo = 0;
  private shellMontado = false;

  constructor(
    dialog: HTMLDialogElement,
    onIrParaAtrativo: (atrativo: Atrativo) => void,
    onAbrirColaboracao: (assunto?: string) => void,
  ) {
    this.dialog = dialog;
    this.onIrParaAtrativo = onIrParaAtrativo;
    this.onAbrirColaboracao = onAbrirColaboracao;

    this.dialog.addEventListener('click', (ev) => {
      if (ev.target === this.dialog) this.fechar();
    });
  }

  public abrir(fotoInicial: FotoRegistro | null = null): void {
    this.fotoAmpliada = fotoInicial;
    if (!this.shellMontado) this.montarShell();
    if (!this.dialog.open) this.dialog.showModal();
    this.atualizarVista();
  }

  public fechar(): void {
    this.fotoAmpliada = null;
    if (this.dialog.open) this.dialog.close();
  }

  private montarShell(): void {
    this.shellMontado = true;
    this.dialog.innerHTML = `
      <div class="dialog-card dialog-galeria" id="galeria-card-grade">
        <div class="modal-header">
          <div>
            <span class="modal-kicker">Acervo Aberto · ${FOTOS.length} Fotografias Auditadas</span>
            <h2>Galeria de Londrina</h2>
          </div>
          <button type="button" class="modal-fechar" aria-label="Fechar galeria" data-fechar-galeria>
            ${uiIconSvg('close', 18)}
          </button>
        </div>

        <div class="galeria-barra-filtros" id="galeria-filtros" role="group" aria-label="Filtrar galeria por região">
          <button type="button" class="chip-mini is-active" aria-pressed="true" data-reg="todas">
            Todas (${FOTOS.length})
          </button>
          ${REGIOES.map((r) => {
            const qtd = FOTOS.filter((f) => ATRATIVOS_POR_ID.get(f.espaco)?.regiao === r.id).length;
            if (qtd === 0) return '';
            return `<button type="button" class="chip-mini" aria-pressed="false" data-reg="${r.id}">${escapeHtml(r.nomeCurto)} (${qtd})</button>`;
          }).join('')}
        </div>

        <div class="modal-content" id="galeria-scroll-area">
          <p class="galeria-intro">
            Acervo fotográfico sob licenças abertas de Londrina. Clique em qualquer registro para ampliar e ver a ficha completa de autoria, data e licença.
          </p>

          <div class="galeria-prancha" id="galeria-prancha"></div>

          <div class="galeria-rodape-cta">
            <p>Quer somar fotos atuais (2025/2026) dos bairros, mercados ou eventos — ou integrar registros do <strong>Blog Londrina</strong> mediante autorização do N.COM/PML?</p>
            <button type="button" class="btn-secundario" id="btn-galeria-colaborar">Enviar fotografia com crédito</button>
          </div>
        </div>
      </div>

      <div class="dialog-card dialog-lightbox" id="galeria-card-lightbox" hidden></div>
    `;

    this.dialog.querySelector('[data-fechar-galeria]')?.addEventListener('click', () => this.fechar());
    this.dialog.querySelector('#btn-galeria-colaborar')?.addEventListener('click', () => {
      this.fechar();
      this.onAbrirColaboracao('Envio de fotografia para a Galeria do Visite Londrina');
    });

    const botoesFiltro = Array.from(this.dialog.querySelectorAll<HTMLButtonElement>('[data-reg]'));
    botoesFiltro.forEach((btn) => {
      btn.addEventListener('click', () => {
        this.regiaoFiltro = btn.dataset.reg as RegiaoId | 'todas';
        botoesFiltro.forEach((b) => {
          const ativo = b.dataset.reg === this.regiaoFiltro;
          b.classList.toggle('is-active', ativo);
          b.setAttribute('aria-pressed', String(ativo));
        });
        this.renderizarGrade();
        btn.focus();
      });
    });
  }

  private atualizarVista(): void {
    const elGrade = this.dialog.querySelector<HTMLElement>('#galeria-card-grade');
    const elLight = this.dialog.querySelector<HTMLElement>('#galeria-card-lightbox');
    const elScroll = this.dialog.querySelector<HTMLElement>('#galeria-scroll-area');
    if (!elGrade || !elLight) return;

    if (this.fotoAmpliada) {
      if (elScroll) this.scrollSalvo = elScroll.scrollTop;
      elGrade.hidden = true;
      elLight.hidden = false;
      this.renderizarLightbox(elLight, this.fotoAmpliada);
      elLight.querySelector<HTMLButtonElement>('[data-voltar-galeria]')?.focus();
    } else {
      elLight.hidden = true;
      elGrade.hidden = false;
      if (this.ultimoFiltroRenderizado !== this.regiaoFiltro) {
        this.renderizarGrade();
      }
      if (elScroll) elScroll.scrollTop = this.scrollSalvo;
      if (this.ultimoFotoIdFocado) {
        const alvo = this.dialog.querySelector<HTMLButtonElement>(
          `[data-ampliar="${CSS.escape(this.ultimoFotoIdFocado)}"]`,
        );
        alvo?.focus();
        this.ultimoFotoIdFocado = null;
      }
    }
  }

  private renderizarGrade(): void {
    const elPrancha = this.dialog.querySelector<HTMLElement>('#galeria-prancha');
    if (!elPrancha) return;
    this.ultimoFiltroRenderizado = this.regiaoFiltro;

    const filtradas = FOTOS.filter((f) => {
      if (this.regiaoFiltro === 'todas') return true;
      const a = ATRATIVOS_POR_ID.get(f.espaco);
      return a?.regiao === this.regiaoFiltro;
    });

    elPrancha.innerHTML = filtradas
      .map((f, idx) => {
        const a = ATRATIVOS_POR_ID.get(f.espaco);
        const retrato = f.altura > f.largura;
        const licUrl = safeHttpsUrl(f.licencaUrl);
        const origUrl = safeHttpsUrl(f.origem);
        const licHtml = licUrl
          ? `<a href="${escapeHtml(licUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(f.licenca)}</a>`
          : escapeHtml(f.licenca);
        const origHtml = origUrl
          ? ` · <a href="${escapeHtml(origUrl)}" target="_blank" rel="noopener noreferrer">Fonte</a>`
          : '';
        const modoLoading = idx < 12 ? 'eager' : 'lazy';
        const prioridade = idx < 6 ? ' fetchpriority="high"' : '';

        return `
          <article class="galeria-item ${retrato ? 'is-retrato' : ''}">
            <button type="button" class="galeria-img-btn" data-ampliar="${escapeHtml(f.id)}" aria-label="Ampliar: ${escapeHtml(f.legenda)}">
              <img
                src="./${escapeHtml(f.arquivo)}"
                alt="${escapeHtml(f.legenda)}"
                width="${f.largura}"
                height="${f.altura}"
                loading="${modoLoading}"${prioridade}
                decoding="async"
                style="object-position: ${escapeHtml(f.objectPosition || 'center center')}"
              />
            </button>
            <div class="galeria-item-info">
              <p class="galeria-legenda">${escapeHtml(f.legenda)}</p>
              <p class="galeria-credito">
                ${escapeHtml(f.autor)} · ${escapeHtml(f.dataTexto || f.acervo)} (${licHtml}${origHtml})
              </p>
              ${
                a
                  ? `<button type="button" class="galeria-ver-mapa" data-ir-atrativo="${escapeHtml(a.id)}">
                      Ver ${escapeHtml(a.nomeCurto)} no mapa ${uiIconSvg('arrowRight', 13)}
                    </button>`
                  : ''
              }
            </div>
          </article>
        `;
      })
      .join('');

    // Fallback seguro caso alguma imagem falhe
    elPrancha.querySelectorAll<HTMLImageElement>('img').forEach((imgEl) => {
      imgEl.addEventListener('error', () => {
        const btn = imgEl.closest('.galeria-img-btn');
        if (btn) {
          btn.classList.add('is-broken');
          btn.innerHTML = `<span class="galeria-fallback-txt">Imagem indisponível</span>`;
        }
      });
    });

    elPrancha.querySelectorAll<HTMLButtonElement>('[data-ampliar]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.ampliar || '';
        const f = FOTOS.find((x) => x.id === id);
        if (f) {
          this.ultimoFotoIdFocado = id;
          this.fotoAmpliada = f;
          this.atualizarVista();
        }
      });
    });

    elPrancha.querySelectorAll<HTMLButtonElement>('[data-ir-atrativo]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const a = ATRATIVOS_POR_ID.get(btn.dataset.irAtrativo || '');
        if (a) {
          this.fechar();
          this.onIrParaAtrativo(a);
        }
      });
    });
  }

  private renderizarLightbox(elLight: HTMLElement, f: FotoRegistro): void {
    const a = ATRATIVOS_POR_ID.get(f.espaco);
    const licUrl = safeHttpsUrl(f.licencaUrl);
    const origUrl = safeHttpsUrl(f.origem);

    elLight.innerHTML = `
      <div class="modal-header">
        <button type="button" class="ficha-voltar" data-voltar-galeria>
          ${uiIconSvg('back', 16)} <span>Todas as fotos</span>
        </button>
        <button type="button" class="modal-fechar" aria-label="Fechar ampliação" data-fechar-light>
          ${uiIconSvg('close', 18)}
        </button>
      </div>
      <div class="lightbox-palco">
        <img
          id="lightbox-img"
          src="./${escapeHtml(f.arquivo)}"
          alt="${escapeHtml(f.legenda)}"
          width="${f.largura}"
          height="${f.altura}"
          decoding="async"
        />
      </div>
      <div class="lightbox-legenda">
        <div>
          <h3>${escapeHtml(f.legenda)}</h3>
          <p class="mono-inline">
            Autoria: ${escapeHtml(f.autor)} · ${escapeHtml(f.dataTexto)} · ${escapeHtml(f.acervo)} ·
            ${licUrl ? `<a href="${escapeHtml(licUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(f.licenca)}</a>` : escapeHtml(f.licenca)}
            ${origUrl ? ` · <a href="${escapeHtml(origUrl)}" target="_blank" rel="noopener noreferrer">Fonte original ${uiIconSvg('external', 12)}</a>` : ''}
          </p>
          <p class="lightbox-alterada">${escapeHtml(f.alterada)}</p>
        </div>
        ${
          a
            ? `<button type="button" class="btn-primario btn-sm" data-ir-atrativo="${escapeHtml(a.id)}">
                Ver no mapa ${uiIconSvg('arrowRight', 14)}
              </button>`
            : ''
        }
      </div>
    `;

    elLight.querySelector<HTMLImageElement>('#lightbox-img')?.addEventListener('error', (ev) => {
      const alvo = ev.currentTarget as HTMLImageElement;
      const palco = alvo.closest('.lightbox-palco');
      if (palco) palco.innerHTML = `<p class="galeria-fallback-txt">Não foi possível carregar esta fotografia agora.</p>`;
    });

    elLight.querySelector('[data-fechar-light]')?.addEventListener('click', () => this.fechar());
    elLight.querySelector('[data-voltar-galeria]')?.addEventListener('click', () => {
      this.fotoAmpliada = null;
      this.atualizarVista();
    });
    elLight.querySelector<HTMLButtonElement>('[data-ir-atrativo]')?.addEventListener('click', (ev) => {
      const id = (ev.currentTarget as HTMLButtonElement).dataset.irAtrativo || '';
      const alvo = ATRATIVOS_POR_ID.get(id);
      if (alvo) {
        this.fechar();
        this.onIrParaAtrativo(alvo);
      }
    });
  }
}
