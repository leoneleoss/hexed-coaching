/**
 * Sanitización de texto libre (bio, notas, feedback). React ya escapa al renderizar;
 * esto elimina etiquetas/controles para que el contenido sea seguro también en correos y PDFs.
 */
export function sanitizeText(strInput: string, nMaxLength = 2000): string {
  return strInput
    .replace(/<[^>]*>/g, '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/\r\n/g, '\n')
    .trim()
    .slice(0, nMaxLength);
}

export function sanitizeOptional(strInput: string | null | undefined, nMaxLength = 2000): string | null {
  if (strInput === null || strInput === undefined) return null;
  const strClean = sanitizeText(strInput, nMaxLength);
  return strClean.length > 0 ? strClean : null;
}

export function escapeHtml(strInput: string): string {
  return strInput
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Acepta solo URLs http(s) — evita `javascript:` y similares en enlaces de replay/avatar. */
export function isSafeHttpUrl(strUrl: string): boolean {
  try {
    const objUrl = new URL(strUrl);
    return objUrl.protocol === 'https:' || objUrl.protocol === 'http:';
  } catch {
    return false;
  }
}
