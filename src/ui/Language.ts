import { HINDI } from '../data/hindi';
import { MARATHI } from '../data/marathi';

export const LANGUAGES = { en: 'English', hi: 'हिन्दी', mr: 'मराठी' } as const;
export type Language = keyof typeof LANGUAGES;

const DICTIONARIES: Record<Language, Record<string, string>> = { en: {}, hi: HINDI, mr: MARATHI };
const ATTRIBUTES = ['title', 'aria-label'] as const;
const originals = new WeakMap<Node, string>();
let current: Language = 'en';

export const isLanguage = (value: unknown): value is Language => typeof value === 'string' && value in LANGUAGES;

/** English text is the key, so anything untranslated still reads correctly. `{name}` marks a value. */
export function t(text: string, values: Record<string, string | number> = {}): string {
  const translated = DICTIONARIES[current][text] ?? text;
  return translated.replace(/\{(\w+)\}/g, (match, key: string) => String(values[key] ?? match));
}

/** Translates the interface written in index.html. */
export function setLanguage(language: Language): void {
  current = language;
  document.documentElement.lang = language;
  const interfaceRoots = document.querySelectorAll('dialog, .hud-overlay, .touch-controls, #start-menu, [data-translate]');
  for (const root of interfaceRoots) {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const node = walker.currentNode;
      const text = originals.get(node) ?? node.textContent!;
      if (!text.trim() || node.parentElement?.closest('[data-live]')) continue;
      originals.set(node, text);
      node.textContent = text.replace(text.trim(), t(text.trim()));
    }
    for (const element of [root, ...root.querySelectorAll('*')]) {
      for (const name of ATTRIBUTES) {
        const attribute = element.getAttributeNode(name);
        if (!attribute) continue;
        const text = originals.get(attribute) ?? attribute.value;
        originals.set(attribute, text);
        attribute.value = t(text);
      }
    }
  }
}
