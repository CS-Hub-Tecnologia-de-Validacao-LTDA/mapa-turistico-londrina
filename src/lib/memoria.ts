const paginas: Record<string, string> = {
  'museu-historico': 'estacao',
  'museu-de-arte': 'rodoviaria',
  'arol-memoria-negra': 'arol',
  'cine-ouro-verde': 'ouro-verde',
  'memorial-do-pioneiro': 'memorial',
  'calcadao-centro': 'calcadao',
};
export function memoriaDaFicha(id: string) {
  const slug = paginas[id.replace(/^lnd-/, '')];
  return slug ? 'https://teamolondrina.com.br/memoria/' + slug + '/' : '';
}
