"use client";

import { useMemo, useState } from "react";
import type { Article, Translation } from "@/lib/kallsup";

const KIND_LABELS: Record<string, string> = {
  publication_date: "Publicerad",
  play_date: "Spelad",
  airplay_date: "Spelad",
  game_date: "Spelad",
  radio_week: "Radiovecka",
};

const dateFmt = new Intl.DateTimeFormat("sv-SE", { day: "numeric", month: "long", year: "numeric" });

function formatDate(a: Article): string {
  const raw = a.date ?? a.sort_date;
  if (!raw) return "";
  const label = a.date_kind ? KIND_LABELS[a.date_kind] ?? humanize(a.date_kind) : null;

  let value = raw;
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    value = dateFmt.format(new Date(`${raw}T12:00:00Z`));
  } else {
    const week = raw.match(/^(\d{4})-W(\d{1,2})$/i);
    if (week) {
      const n = `${Number(week[2])}, ${week[1]}`;
      value = label && /vecka/i.test(label) ? n : `vecka ${n}`;
    }
  }
  return label && label !== "Publicerad" ? `${label} ${value}` : value;
}

function humanize(kind: string): string {
  const s = kind.replace(/_/g, " ");
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function translationLink(t: Translation): { label: string; url: string | null } {
  if (typeof t === "string") return { label: t, url: /^https?:\/\//.test(t) ? t : null };
  const label = String(t.lang ?? t.language ?? t.title ?? "Översättning");
  const url = typeof t.url === "string" ? t.url : null;
  return { label, url };
}

function yearOf(a: Article): string {
  return (a.sort_date ?? a.date ?? "").slice(0, 4) || "Odaterat";
}

export default function Archive({ articles }: { articles: Article[] }) {
  const [category, setCategory] = useState<string | null>(null);
  const [query, setQuery] = useState("");

  const categories = useMemo(() => {
    const counts = new Map<string, number>();
    for (const a of articles) if (a.category) counts.set(a.category, (counts.get(a.category) ?? 0) + 1);
    return [...counts.entries()].sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0], "sv"));
  }, [articles]);

  const filtered = useMemo(() => {
    const q = query.trim().toLocaleLowerCase("sv");
    return articles.filter((a) => {
      if (category && a.category !== category) return false;
      if (!q) return true;
      const hay = [a.title, a.source, a.summary, a.category, ...a.tags].join(" ").toLocaleLowerCase("sv");
      return hay.includes(q);
    });
  }, [articles, category, query]);

  const byYear = useMemo(() => {
    const groups: [string, Article[]][] = [];
    for (const a of filtered) {
      const y = yearOf(a);
      const last = groups[groups.length - 1];
      if (last && last[0] === y) last[1].push(a);
      else groups.push([y, [a]]);
    }
    return groups;
  }, [filtered]);

  if (articles.length === 0) return <p className="notice">Inga artiklar ännu.</p>;

  return (
    <>
      <div className="controls">
        <input
          type="search"
          className="search"
          placeholder="Sök rubrik, källa, taggar…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="Sök i pressarkivet"
        />
        <div className="chips" role="group" aria-label="Filtrera på kategori">
          <button className="chip" aria-pressed={category === null} onClick={() => setCategory(null)}>
            Alla <span className="count">{articles.length}</span>
          </button>
          {categories.map(([name, n]) => (
            <button
              key={name}
              className="chip"
              aria-pressed={category === name}
              onClick={() => setCategory(category === name ? null : name)}
            >
              {name} <span className="count">{n}</span>
            </button>
          ))}
        </div>
      </div>

      <p className="result-count" aria-live="polite">
        {filtered.length} {filtered.length === 1 ? "artikel" : "artiklar"}
      </p>

      {byYear.map(([year, items]) => (
        <section key={year} className="year">
          <h2>{year}</h2>
          <ol className="list">
            {items.map((a) => (
              <li key={a.id} className="item">
                <div className="meta">
                  {a.source && <span className="source">{a.source}</span>}
                  <time dateTime={a.date ?? a.sort_date ?? undefined}>{formatDate(a)}</time>
                  {a.category && <span className="category">{a.category}</span>}
                </div>
                <h3>
                  {a.url ? (
                    <a href={a.url} target="_blank" rel="noopener noreferrer">
                      {a.title}
                    </a>
                  ) : (
                    a.title
                  )}
                </h3>
                {a.summary && <p className="summary">{a.summary}</p>}
                {(a.tags.length > 0 || a.translations.length > 0) && (
                  <div className="extras">
                    {a.tags.map((t) => (
                      <span key={t} className="tag">
                        {t}
                      </span>
                    ))}
                    {a.translations.map((t, i) => {
                      const { label, url } = translationLink(t);
                      return url ? (
                        <a key={i} className="tag tag-link" href={url} target="_blank" rel="noopener noreferrer">
                          {label} ↗
                        </a>
                      ) : (
                        <span key={i} className="tag">
                          {label}
                        </span>
                      );
                    })}
                  </div>
                )}
              </li>
            ))}
          </ol>
        </section>
      ))}

      {filtered.length === 0 && <p className="notice">Inget matchar filtret.</p>}
    </>
  );
}
