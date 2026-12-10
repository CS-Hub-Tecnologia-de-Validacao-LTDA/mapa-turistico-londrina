/**
 * Utilitários cartográficos: Haversine, formatação DMS, curvas suaves para roteiros,
 * spotlight municipal invertido e centróides para toponímia dos distritos.
 */

export const LIMITES_LONDRINA: [[number, number], [number, number]] = [
  [-51.45, -23.88],
  [-50.80, -23.10],
];

export function estaEmLondrina(coords: [number, number]): boolean {
  const [lng, lat] = coords;
  return (
    lng >= LIMITES_LONDRINA[0][0] &&
    lng <= LIMITES_LONDRINA[1][0] &&
    lat >= LIMITES_LONDRINA[0][1] &&
    lat <= LIMITES_LONDRINA[1][1]
  );
}

export function distanciaKm(a: [number, number], b: [number, number]): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b[1] - a[1]);
  const dLng = toRad(b[0] - a[0]);
  const lat1 = toRad(a[1]);
  const lat2 = toRad(b[1]);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h = sinLat * sinLat + Math.cos(lat1) * Math.cos(lat2) * sinLng * sinLng;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function formatarDistancia(km: number): string {
  if (km < 1) {
    return `${Math.max(50, Math.round((km * 1000) / 50) * 50)} m`;
  }
  return `${km.toFixed(km < 10 ? 1 : 0).replace('.', ',')} km`;
}

export function formatarCoordsDms(coords: [number, number]): string {
  const [lng, lat] = coords;
  const conv = (v: number, pos: string, neg: string) => {
    const hemi = v >= 0 ? pos : neg;
    const abs = Math.abs(v);
    const d = Math.floor(abs);
    const mFull = (abs - d) * 60;
    const m = Math.floor(mFull);
    const s = Math.round((mFull - m) * 60);
    return `${d}°${String(m).padStart(2, '0')}'${String(s === 60 ? 59 : s).padStart(2, '0')}"${hemi}`;
  };
  return `${conv(lat, 'N', 'S')} · ${conv(lng, 'E', 'W')}`;
}

/**
 * Interpola paradas de um roteiro com curva suave Catmull-Rom para evitar zigue-zague duro.
 */
export function suavizarRota(pontos: [number, number][], passos = 14): [number, number][] {
  if (pontos.length <= 2) return pontos;
  const saida: [number, number][] = [];

  for (let i = 0; i < pontos.length - 1; i++) {
    const p0 = pontos[Math.max(0, i - 1)];
    const p1 = pontos[i];
    const p2 = pontos[i + 1];
    const p3 = pontos[Math.min(pontos.length - 1, i + 2)];

    for (let s = 0; s < passos; s++) {
      const t = s / passos;
      const t2 = t * t;
      const t3 = t2 * t;
      const x =
        0.5 *
        (2 * p1[0] +
          (-p0[0] + p2[0]) * t +
          (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 +
          (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3);
      const y =
        0.5 *
        (2 * p1[1] +
          (-p0[1] + p2[1]) * t +
          (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 +
          (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3);
      saida.push([x, y]);
    }
  }
  saida.push(pontos[pontos.length - 1]);
  return saida;
}

interface GeoFeature {
  type: 'Feature';
  properties?: Record<string, unknown>;
  geometry:
    | { type: 'Polygon'; coordinates: number[][][] }
    | { type: 'MultiPolygon'; coordinates: number[][][][] };
}

interface GeoCollection {
  type: 'FeatureCollection';
  features: GeoFeature[];
}

/**
 * Gera centróides visuais para toponímia dos distritos no estilo atlas.
 */
export function centroidesDistritos(distritos: GeoCollection): {
  type: 'FeatureCollection';
  features: Array<{
    type: 'Feature';
    properties: { nome: string; id: string };
    geometry: { type: 'Point'; coordinates: [number, number] };
  }>;
} {
  const features: Array<{
    type: 'Feature';
    properties: { nome: string; id: string };
    geometry: { type: 'Point'; coordinates: [number, number] };
  }> = [];

  for (const f of distritos.features || []) {
    const aneis: number[][][] =
      f.geometry.type === 'Polygon'
        ? [f.geometry.coordinates[0]]
        : f.geometry.coordinates.map((poly) => poly[0]);

    let maiorAnel = aneis[0] || [];
    for (const a of aneis) {
      if (a.length > maiorAnel.length) maiorAnel = a;
    }
    if (!maiorAnel.length) continue;

    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const [x, y] of maiorAnel) {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }

    const nomeBruto = String(f.properties?.nome || '');
    const nome = nomeBruto.replace(/^Distrito\s+/i, '').toUpperCase();
    const id = String(f.properties?.id || nome);

    features.push({
      type: 'Feature',
      properties: { nome, id },
      geometry: {
        type: 'Point',
        coordinates: [(minX + maxX) / 2, (minY + maxY) / 2],
      },
    });
  }

  return { type: 'FeatureCollection', features };
}

/**
 * Constrói uma máscara de spotlight em torno do município (estilo editorial NYT Graphics).
 */
export function criarMascaraMunicipal(distritos: GeoCollection): {
  type: 'FeatureCollection';
  features: Array<{
    type: 'Feature';
    properties: Record<string, never>;
    geometry: { type: 'Polygon'; coordinates: number[][][] };
  }>;
} {
  const mundo = [
    [-53.0, -25.0],
    [-49.0, -25.0],
    [-49.0, -21.5],
    [-53.0, -21.5],
    [-53.0, -25.0],
  ];
  const furos: number[][][] = [];
  for (const f of distritos.features || []) {
    if (f.geometry.type === 'Polygon') {
      furos.push(f.geometry.coordinates[0]);
    } else if (f.geometry.type === 'MultiPolygon') {
      for (const poly of f.geometry.coordinates) {
        furos.push(poly[0]);
      }
    }
  }
  return {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        properties: {},
        geometry: { type: 'Polygon', coordinates: [mundo, ...furos] },
      },
    ],
  };
}
