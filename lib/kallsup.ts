import "server-only";

export type Translation =
  | string
  | { lang?: string; language?: string; title?: string; url?: string; [key: string]: unknown };

export type Article = {
  id: string;
  title: string;
  source: string | null;
  url: string | null;
  summary: string | null;
  category: string | null;
  tags: string[];
  translations: Translation[];
  date: string | null;
  date_kind: string | null;
  sort_date: string | null;
  added_at: string | null;
  /** People credited for the piece. Filled from whichever author-like field the API sends, if any. */
  authors: string[];
  /** Position in the API's own listing, which is in the order entries were added (0 = first added). */
  seq: number;
};

// Field names the API may use for bylines. None of them is in the current response,
// so the site shows only the outlet until one appears.
const AUTHOR_FIELDS = ["authors", "author", "byline", "bylines", "posted_by", "credits", "writers"] as const;

function pickAuthors(raw: Record<string, unknown>): string[] {
  for (const field of AUTHOR_FIELDS) {
    const v = raw[field];
    const list = Array.isArray(v) ? v : typeof v === "string" ? v.split(/\s*(?:,|&| och )\s*/) : [];
    const names = list
      .map((x) => (typeof x === "string" ? x : (x as { name?: unknown })?.name))
      .filter((x): x is string => typeof x === "string" && x.trim() !== "")
      .map((x) => x.trim());
    if (names.length) return names;
  }
  return [];
}

type ArticlesPage = {
  articles: Article[];
  next_cursor: string | null;
  has_more: boolean;
};

const API_BASE =
  process.env.KALLSUP_API_BASE ?? "https://kallsup-pressarkiv.koncepta-9408.chatgpt.site";
const PAGE_LIMIT = 100;
const MAX_PAGES = 200; // guard against a cursor that never ends

export class MissingApiKeyError extends Error {}

/**
 * Fetches every article by following next_cursor while has_more is true.
 * Runs on the server only: the key is read from KALLSUP_API_KEY and never sent to the browser.
 */
export async function fetchAllArticles(revalidateSeconds: number): Promise<Article[]> {
  const key = process.env.KALLSUP_API_KEY;
  if (!key) throw new MissingApiKeyError("KALLSUP_API_KEY is not set");

  const byId = new Map<string, Article>();
  let cursor: string | null = null;

  for (let page = 0; page < MAX_PAGES; page++) {
    const url = new URL("/api/v1/articles", API_BASE);
    url.searchParams.set("limit", String(PAGE_LIMIT));
    if (cursor) url.searchParams.set("after", cursor);

    const res = await fetch(url, {
      headers: { "OAI-Sites-Authorization": `Bearer ${key}` },
      next: { revalidate: revalidateSeconds },
    });
    if (!res.ok) {
      throw new Error(`Kallsup API ${res.status} ${res.statusText} for ${url.pathname}${url.search}`);
    }

    const data = (await res.json()) as ArticlesPage;
    for (const a of data.articles ?? []) if (!byId.has(a.id)) byId.set(a.id, normalize(a, byId.size));

    if (!data.has_more || !data.next_cursor || data.next_cursor === cursor) break;
    cursor = data.next_cursor;
  }

  return [...byId.values()].sort(compareNewestFirst);
}

function normalize(a: Article, seq: number): Article {
  return {
    ...a,
    seq,
    tags: Array.isArray(a.tags) ? a.tags : [],
    translations: Array.isArray(a.translations) ? a.translations : [],
    authors: pickAuthors(a as unknown as Record<string, unknown>),
  };
}

function compareNewestFirst(a: Article, b: Article): number {
  const da = a.sort_date ?? "";
  const db = b.sort_date ?? "";
  if (da !== db) return da < db ? 1 : -1;
  return a.title.localeCompare(b.title, "sv");
}
