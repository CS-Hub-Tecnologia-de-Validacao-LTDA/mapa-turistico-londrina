# Visite Londrina — Guia & Mapa Turístico Interativo

**Acesso público:** https://teamolondrina.com.br/ *(espelho Cloudflare Pages: https://mapa-turistico-londrina.pages.dev/)*

Guia e mapa turístico interativo, aberto e editorial de **Londrina (PR)**, construído em parceria entre a **Simprax** (`www.simprax.ai`), a **Nossa Comunidade Sustentável — NCS** (`www.ncs.org.br`) e a **Prof.ª Eliane Aparecida Candoti** (conselheira do COMTUR) como bem público digital aberto à governança compartilhada com o **COMTUR**, a **CODEL**, o **Londrina Convention & Visitors Bureau (LCVB)** e o trade turístico local.

## O que o guia entrega

- **Atlas Terra Roxa (MapLibre GL + OpenStreetMap):** mapa vetorial aberto recolorido para identidade editorial própria de Londrina, com spotlight municipal (Lei nº 13.718 / IPPUL), toponímia dos 9 distritos, camada opcional da Ferrovia Histórica (1935) com trilho e dormentes, hierarquia de pinos por zoom e fallback offline resiliente.
- **Inventário turístico curado e verificado:** 61 atrativos nas 7 regiões e em todos os 9 distritos oficiais (Lei 13.718), com horários reais, dicas práticas, rotas diretas (Google Maps, Waze, OSM), distância via GPS, filtros por momento (*Perto de mim*, *Gratuito*, *Domingo*, *À noite*, *Com crianças*, *Dia de chuva*, *Pôr do sol*, *Acessível*) e memória plural (povo Kaingang, africanidades londrinenses, imigrantes e distritos rurais).
- **8 roteiros reais por distância e deslocamento:** *Centro Histórico a Pé*, *1 Dia em Londrina*, *Orla dos Lagos & Zerão (a pé/bike)*, *Parques & Mata Atlântica*, *Terra de Todas as Gentes*, *Capital do Café & Sabores*, *Manhã Colonial ao Norte* e *Expedição Sul Rural & Apucaraninha* — com traçado suavizado, setas direcionais SDF no mapa, rota multi-paradas no Google Maps e compartilhamento nativo.
- **Galeria Fotográfica Lightbox & Passaporte Pé-Vermelho:** galeria editorial respeitando fotos verticais com atribuição Creative Commons TASL clicável e passaporte sem login com 6 geometrias autorais de carimbo + Cartão-Postal filatélico **3:2** e **Stories 9:16** em PNG com carimbos inclinados e atribuição CC dinâmica.
- **Governança, Empresas, Display QR & Agenda 2030:** vitrine institucional para COMTUR/CODEL/LCVB (com proposta do Observatório Digital de Demanda Turística LGPD), cotas com ROI mensurável, **Gerador Instantâneo de Display QR Code A5/A4 imprimível** para recepções de hotéis/cafés/congressos, painel de alinhamento aos ODS (8, 10, 11, 12 e 15) e canal aberto de sugestões sem barreira técnica.

## Como rodar localmente

Requisitos: **Node.js 22.18+** e **pnpm 10+**.

```bash
pnpm install
pnpm dev
```

| Comando | O que faz |
| :--- | :--- |
| `pnpm dev` | Inicia o servidor local (`http://127.0.0.1:4380`) |
| `pnpm build` | Gera o site estático otimizado em `dist/` (pronto para Cloudflare Pages) |
| `pnpm typecheck` | Verificação estrita de TypeScript (`tsc --noEmit`) |
| `pnpm test` | Auditoria automatizada de coordenadas, roteiros, licenças TASL e integridade factual |
| `pnpm importar:base` | Reimporta camadas GeoJSON e fotografias auditadas do projeto irmão `londrina2d-vale` |

## Licenciamento

Ver [`LICENSE.md`](LICENSE.md): código sob MIT, cartografia sob OpenStreetMap ODbL 1.0 + Lei Municipal 13.718, e 100% das fotografias publicadas sob licença aberta verificada (`CC0`, Domínio Público, `CC BY`, `CC BY-SA`).
