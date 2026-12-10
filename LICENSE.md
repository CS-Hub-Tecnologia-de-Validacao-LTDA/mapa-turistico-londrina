# Licenças — Visite Londrina

Este projeto separa claramente o licenciamento de código-fonte, dados cartográficos e mídia:

1. **Código-fonte (`src/`, `tools/`, `tests/`):** licenciado sob a **MIT License** (uso livre com manutenção de aviso de copyright).
2. **Dados cartográficos e camadas de visualização (`public/geo/`, mapa vetorial e satélite opcional):**
   - Base OpenStreetMap via OpenFreeMap (e tiles raster no Modo 2D): © colaboradores do OpenStreetMap (`© OpenStreetMap contributors`) sob a **Open Database License (ODbL) 1.0** (`https://www.openstreetmap.org/copyright`), respeitando a OSMF Tile Usage Policy.
   - Limites distritais de Londrina: Lei Municipal nº 13.718 / Prefeitura de Londrina (IPPUL / SIGLON).
   - **Satélite Híbrido opcional (carregado sob demanda):** imagens aéreas `Esri World Imagery` (`Sources: Esri, Maxar, Earthstar Geographics, and the GIS User Community`) e, no Modo 2D sem WebGL, overlays `Esri Reference/World_Transportation` e `Reference/World_Boundaries_and_Places` (`Esri, HERE, Garmin, © OpenStreetMap contributors`). Trata-se de **serviço proprietário da Esri** regido pelo **Esri Master Agreement** — disponibilizado para visualização pública **não comercial** com atribuição obrigatória (eventual exploração comercial direta requer licenciamento próprio da ArcGIS Location Platform).
3. **Fotografias (`public/fotos/` e `src/data/fotos.json`):**
   - **100% das fotografias publicadas possuem licença aberta verificada** (`CC0`, `Domínio público`, `CC BY` ou `CC BY-SA`), com atribuição TASL completa (autoria, acervo, link da licença, link da origem e indicação de redimensionamento/conversão em WebP).
   - Fotografias do **Blog Londrina / N.COM** ou de acervos museológicos (como a Coleção José Juliani / Museu Histórico de Londrina — UEL) **não são incluídas sem autorização formal escrita do detentor dos direitos ou comprovação documental de domínio público** nos termos da Lei nº 9.610/1998.
4. **Textos editoriais e ícones SVG autorais (`src/data/`, `src/lib/icones.ts`):** licenciados sob **CC BY-SA 4.0** (`https://creativecommons.org/licenses/by-sa/4.0/`).

---

## MIT License (Código-fonte)

Copyright (c) 2026 Simprax, Nossa Comunidade Sustentável (NCS) e Prof.ª Eliane Aparecida Candoti

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
