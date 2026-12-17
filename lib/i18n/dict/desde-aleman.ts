/**
 * Sus textos que ella cambió en alemán (Mi página en DE o Traducciones) y que se han traducido después DESDE ese alemán
 * al español y al inglés. La clave es el texto original en español tal cual (el que une el texto a su traducción);
 * `de` es el alemán del que salen `es` y `en`: si ella vuelve a cambiar el alemán, deja de valer y el texto vuelve a
 * estar «pendiente» (lib/i18n/from-german.ts). Solo para el servidor.
 *
 * Se rellena en el chat con Claude Code, como lib/i18n/dict/contenido.ts: Traducciones › «Copiar lo que falta» copia
 * también estos textos (en alemán), se traducen en el chat, se añaden aquí y se sube a GitHub.
 */
export const DESDE_ALEMAN: Record<string, { de: string; es: string; en: string }> = {};
