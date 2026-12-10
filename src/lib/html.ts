/**
 * Utilitários defensivos contra DOM/Stored XSS, URLs inseguras e falhas de Web Storage.
 */

const MAPA_ESCAPE: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

export function escapeHtml(valor: string): string {
  return String(valor).replace(/[&<>"']/g, (ch) => MAPA_ESCAPE[ch] || ch);
}

export function safeHttpsUrl(url: string | undefined | null): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    if (parsed.protocol === 'https:') {
      return parsed.href;
    }
  } catch {
    return null;
  }
  return null;
}

export function safeStorageGet(storage: 'local' | 'session', chave: string): string | null {
  try {
    const alvo = storage === 'local' ? window.localStorage : window.sessionStorage;
    return alvo.getItem(chave);
  } catch {
    return null;
  }
}

export function safeStorageSet(storage: 'local' | 'session', chave: string, valor: string): void {
  try {
    const alvo = storage === 'local' ? window.localStorage : window.sessionStorage;
    alvo.setItem(chave, valor);
  } catch {
    // Silencioso em navegação privada restrita / iframe sandboxed
  }
}
