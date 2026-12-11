/**
 * Detecção e recuperação defensiva de erros de import() dinâmico após novo deploy
 * (quando o HTML em cache aponta para hashes de chunk substituídos no Cloudflare Pages).
 */

const CHAVE_RELOAD_TS = 'te-amo-londrina:chunk-reload-ts';

export function ehErroDeChunk(erro: unknown): boolean {
  const msg = String((erro as { message?: string } | null)?.message || erro || '');
  return /Failed to fetch dynamically imported module|Importing a module script failed|ChunkLoadError|Unable to preload CSS|error loading dynamically imported module/i.test(
    msg,
  );
}

export function tentarRecarregarPorNovaVersao(): boolean {
  try {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return false;
    const agora = Date.now();
    const ultimo = Number(window.sessionStorage.getItem(CHAVE_RELOAD_TS) || '0');
    if (agora - ultimo < 30_000) return false;
    window.sessionStorage.setItem(CHAVE_RELOAD_TS, String(agora));
    window.location.reload();
    return true;
  } catch {
    return false;
  }
}
