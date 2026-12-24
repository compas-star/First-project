// Imported first by a tool: the game's texts in English in a headless run (EN=1).
if (process.env.EN) (globalThis as unknown as { localStorage: unknown }).localStorage = { getItem: (k: string) => (k === 'arena-lang-v1' ? 'en' : null), setItem: () => {} };
export {};
