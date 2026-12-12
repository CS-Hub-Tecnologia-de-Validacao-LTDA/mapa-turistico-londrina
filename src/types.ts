export type CategoriaId =
  | 'patrimonio'
  | 'natureza'
  | 'cultura'
  | 'sabores'
  | 'boemia'
  | 'lazer'
  | 'rural';

export type FaixaPreco = 'Gratuito' | '$' | '$$' | '$$$';

export type TipoCuradoria = 'patrimonio-publico' | 'curadoria-editorial' | 'anfitriao-parceiro';

export type RegiaoId =
  | 'centro-historico'
  | 'lagos-zerao'
  | 'zona-sul'
  | 'oeste-uel'
  | 'zona-norte'
  | 'zona-leste'
  | 'distritos-rurais';

export type OdsCodigo = 'ODS8' | 'ODS10' | 'ODS11' | 'ODS12' | 'ODS15';

export type MomentoTag =
  | 'gratuito'
  | 'domingo'
  | 'noite'
  | 'criancas'
  | 'chuva'
  | 'por-do-sol';

export interface CategoriaMeta {
  id: CategoriaId;
  nome: string;
  nomeCurto: string;
  cor: string;
  corClara: string;
  descricao: string;
}

export interface Regiao {
  id: RegiaoId;
  nome: string;
  nomeCurto: string;
  cor: string;
  resumo: string;
  centro: [number, number]; // [lng, lat]
  zoom: number;
}

export interface OdsInfo {
  codigo: OdsCodigo;
  numero: number;
  titulo: string;
  metaTurismo: string;
  cor: string;
  corTextoClaro: string;
  corTextoNoFundo: string;
  descricaoCurta: string;
}

export interface FotoRegistro {
  arquivoThumb?: string;
  id: string;
  espaco: string;
  epoca: 'atual';
  arquivo: string;
  legenda: string;
  dataTexto: string;
  autor: string;
  acervo: string;
  licenca: string;
  licencaUrl: string;
  origem: string;
  alterada: string;
  largura: number;
  altura: number;
  objectPosition?: string;
}

export interface DepoimentoLocal {
  texto: string;
  autoria: string;
}

export interface Atrativo {
  modoLeitura?: boolean;
  id: string;
  nome: string;
  nomeCurto: string;
  regiao: RegiaoId;
  categoria: CategoriaId;
  coords: [number, number]; // [lng, lat]
  endereco: string;
  anoMarco: string;
  destaque?: boolean;
  resumo: string;
  porQueVisitar: string;
  voceSabia: string;
  dicaPratica: string;
  horarios: string;
  tempoVisita: string;
  acesso: 'Gratuito' | 'Fachada / área externa' | 'Somente em eventos/jogos' | 'Consumo local' | 'Ingressos / agendamento' | 'Acesso restrito';
  acessibilidade?: string;
  momentos: MomentoTag[];
  ods: OdsCodigo[];
  depoimento?: DepoimentoLocal;
  fotoPrincipal?: string;
  fotosExtras?: string[];
  linkOficial?: string;
  linkLondrina2D?: string;
  linkConhecerLondrina?: string;
  seloEspecial?: string;
  subtipo?: string;
  faixaPreco?: FaixaPreco;
  imperdivel?: string;
  curadoria?: TipoCuradoria;
}

export interface Roteiro {
  somenteLeitura?: boolean;
  id: string;
  nome: string;
  subtitulo: string;
  cor: string;
  duracao: string;
  distanciaAprox: string;
  perfil: string;
  modo: string;
  descricao: string;
  ods: OdsCodigo[];
  paradas: string[]; // atrativo ids
}

export interface FonteReferencia {
  id: string;
  categoria: 'material-parceria' | 'referencia-cartografica' | 'base-aberta' | 'camada-satelite' | 'bibliografia';
  titulo: string;
  autoria: string;
  descricao: string;
  url?: string;
}

export interface EstadoPassaporte {
  leituras?: Record<string, string>;
  visitados: Record<string, string>; // atrativoId -> YYYY-MM-DD
}
