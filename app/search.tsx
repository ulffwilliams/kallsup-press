"use client";

import { useEffect, useRef, useState } from "react";

const norm = (s: string) => s.toLocaleLowerCase("sv").replace(/\s+/g, " ");
const haystack = new WeakMap<HTMLElement, string>();
const textOf = (el: HTMLElement) => {
  let s = haystack.get(el);
  if (s === undefined) haystack.set(el, (s = norm(el.textContent ?? "")));
  return s;
};

/**
 * Free-text search over the server-rendered entries. Marks non-matching <article class="e"> with
 * data-miss; CSS hides them, so it stacks with the pure-CSS category filter.
 * "/" focuses the box, Esc clears it, and the query is kept in ?q= so a search can be shared.
 */
export default function Search() {
  const [query, setQuery] = useState("");
  const [shown, setShown] = useState<number | null>(null);
  const input = useRef<HTMLInputElement>(null);

  // Start from ?q= if the page was opened with one.
  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get("q");
    if (q) setQuery(q);
  }, []);

  useEffect(() => {
    const terms = norm(query).trim().split(" ").filter(Boolean);
    const entries = document.querySelectorAll<HTMLElement>("article.e");

    for (const el of entries) {
      const text = textOf(el);
      const hit = terms.every((t) => text.includes(t));
      if (hit) el.removeAttribute("data-miss");
      else el.setAttribute("data-miss", "");
    }

    const count = () =>
      setShown(terms.length ? [...entries].filter((el) => el.offsetParent !== null).length : null);
    count();

    // Keep the count right when a category radio changes.
    const onChange = (e: Event) => {
      if ((e.target as HTMLInputElement)?.name === "f") count();
    };
    document.addEventListener("change", onChange);

    const url = new URL(window.location.href);
    if (terms.length) url.searchParams.set("q", query.trim());
    else url.searchParams.delete("q");
    window.history.replaceState(null, "", url);

    return () => document.removeEventListener("change", onChange);
  }, [query]);

  // "/" jumps to the search box, like in a terminal pager.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.key === "/" && !/^(INPUT|TEXTAREA)$/.test(t.tagName) && !t.isContentEditable) {
        e.preventDefault();
        input.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div className="search">
      <label htmlFor="q">&gt; sök:</label>
      <input
        ref={input}
        id="q"
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape") setQuery("");
        }}
        placeholder="titel, källa, stad, tagg…  [/]"
        autoComplete="off"
        spellCheck={false}
      />
      <span className="hits" aria-live="polite">
        {shown === null ? "" : shown === 0 ? "0 träffar :(" : `${shown} ${shown === 1 ? "träff" : "träffar"}`}
      </span>
    </div>
  );
}
