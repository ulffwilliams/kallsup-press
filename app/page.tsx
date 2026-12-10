import { fetchAllArticles, MissingApiKeyError, type Article, type Translation } from "@/lib/kallsup";
import Search from "./search";

// Rebuild the page in the background at most once an hour (ISR).
export const revalidate = 3600;

const LOGO = String.raw`
 _  __    _    _     _     ____  _   _ ____
| |/ /   / \  | |   | |   / ___|| | | |  _ \
| ' /   / _ \ | |   | |   \___ \| | | | |_) |
| . \  / ___ \| |___| |___ ___) | |_| |  __/
|_|\_\/_/   \_\_____|_____|____/ \___/|_|
`;

const RECENT_DAYS = 14;

const MONTHS =["jan", "feb", "mar", "apr", "maj", "jun", "jul", "aug", "sep", "okt", "nov", "dec"];

function slug(s: string): string {
  return s
    .toLowerCase()
    .replace(/[åä]/g, "a")
    .replace(/ö/g, "o")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function todayIso(): string {
  return new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Stockholm" });
}

function translationLink(t: Translation): { label: string; url: string | null } {
  if (typeof t === "string") return { label: t, url: /^https?:\/\//.test(t) ? t : null };
  const label = String(t.lang ?? t.language ?? t.title ?? "översättning");
  return { label, url: typeof t.url === "string" ? t.url : null };
}

function tickerLabel(a: Article): string {
  const d = a.sort_date ?? a.date ?? "";
  const m = d.match(/^\d{4}-(\d{2})-(\d{2})$/);
  const when = m ? `${Number(m[2])} ${MONTHS[Number(m[1]) - 1]}` : d;
  // "Giglistning: Kallsup på Monument i Göteborg" -> "Monument i Göteborg"
  const where = a.title.replace(/^.*?Kallsup( och [^ ]+( [^ ]+)?)? (på|i) /i, "") || a.source || a.title;
  return `${when.toUpperCase()} ${where.toUpperCase()}`;
}

export default async function Page() {
  let articles: Article[] = [];
  let missingKey = false;

  try {
    articles = await fetchAllArticles(revalidate);
  } catch (err) {
    if (err instanceof MissingApiKeyError) missingKey = true;
    else throw err; // on a failed refresh, Vercel keeps serving the last good page
  }

  const today = todayIso();
  const isUpcoming = (a: Article) => a.date_kind === "event_date" && (a.sort_date ?? "") >= today;

  // "Nyligen tillagda": everything (any category) added to the archive in the last 14 days.
  // Uses added_at when the API sets it; otherwise falls back to the entry's own date, ignoring future dates.
  const cutoff = new Date(`${today}T12:00:00Z`);
  cutoff.setUTCDate(cutoff.getUTCDate() - RECENT_DAYS);
  const cutoffIso = cutoff.toISOString().slice(0, 10);
  const addedKey = (a: Article) => a.added_at ?? a.sort_date ?? "";
  const isRecent = (a: Article) => {
    const d = addedKey(a).slice(0, 10);
    return d >= cutoffIso && d <= today;
  };
  // Newest addition first; the API's insertion order breaks ties within the same timestamp.
  const recent = articles
    .filter(isRecent)
    .sort((x, y) => (addedKey(x) === addedKey(y) ? y.seq - x.seq : addedKey(x) < addedKey(y) ? 1 : -1));
  const recentCount = recent.length;
  const recentDays: [string, Article[]][] = [];
  for (const a of recent) {
    const d = addedKey(a).slice(0, 10);
    const last = recentDays[recentDays.length - 1];
    if (last && last[0] === d) last[1].push(a);
    else recentDays.push([d, [a]]);
  }

  const counts = new Map<string, number>();
  for (const a of articles) if (a.category) counts.set(a.category, (counts.get(a.category) ?? 0) + 1);
  const categories = [...counts.entries()].sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0], "sv"));

  const years: [string, Article[]][] = [];
  for (const a of articles) {
    const y = (a.sort_date ?? a.date ?? "").slice(0, 4) || "????";
    const last = years[years.length - 1];
    if (last && last[0] === y) last[1].push(a);
    else years.push([y, [a]]);
  }

  // Ticker: upcoming gigs, soonest first. Falls back to the five newest headlines.
  const upcoming = articles.filter(isUpcoming).reverse();
  const tickerItems = upcoming.length
    ? ["NÄSTA GIG", ...upcoming.map(tickerLabel)]
    : ["SENASTE", ...articles.slice(0, 5).map((a) => a.title.toUpperCase())];
  const tickerText = tickerItems.join("  ///  ") + "  ///  ";
  const tickerChars = [...tickerText].length;

  // Pure-CSS filter: one radio per class, :has() hides non-matching entries and year headings left empty.
  // Entries the search marks with data-miss count as non-matching too.
  // "Nyligen tillagda" swaps the by-year list for its own list ordered by when entries were added.
  const filterCss = categories
    .map(([c]) => slug(c))
    .map(
      (s) =>
        `body:has(#f-${s}:checked) .e:not(.c-${s}),` +
        `body:has(#f-${s}:checked) section:not(:has(.c-${s}:not([data-miss]))){display:none}`,
    )
    .join("\n");

  return (
    <>
      <style>{filterCss}</style>

      <pre className="logo" aria-label="Kallsup">{LOGO}</pre>
      <p className="tagline">
        hosted by MoltasBot{" "}
        <span className="bot" role="img" aria-label="robot">
          <span className="bot-open">d[o_o]b</span>
          <span className="bot-shut" aria-hidden="true">
            d[-_-]b
          </span>
        </span>
      </p>
      <p>
        PRESS.KALLSUP.SE / pressarkiv.txt<span className="cur" aria-hidden="true"></span>
      </p>

      {tickerItems.length > 1 && (
        <div className="ticker" role="marquee" aria-label={tickerItems.join(", ")}>
          <div
            className="track"
            aria-hidden="true"
            style={
              {
                "--chars": tickerChars,
                "--dur": `${(tickerChars * 0.11).toFixed(2)}s`,
              } as React.CSSProperties
            }
          >
            <span>{tickerText}</span>
            <span>{tickerText}</span>
          </div>
        </div>
      )}

      {missingKey ? (
        <p className="notice">
          ERR: API-nyckeln saknas. Lägg till KALLSUP_API_KEY i Vercel och deploya om.
        </p>
      ) : (
        <>
          <p>
            <span className="live" aria-hidden="true"></span> {articles.length} poster · nyast först · * =
            kommande spelning
          </p>
          <div className="rule" aria-hidden="true"></div>
          <div className="f" role="radiogroup" aria-label="Filtrera på kategori">
            <input type="radio" name="f" id="f-alla" defaultChecked />
            <label htmlFor="f-alla">ALLA {articles.length}</label>
            <span>
              <input type="radio" name="f" id="f-nyligen" />
              <label htmlFor="f-nyligen" className="new">
                NYLIGEN TILLAGDA {recentCount}
              </label>
            </span>
            {categories.map(([c, n]) => (
              <span key={c}>
                <input type="radio" name="f" id={`f-${slug(c)}`} />
                <label htmlFor={`f-${slug(c)}`}>
                  {c.toUpperCase()} {n}
                </label>
              </span>
            ))}
          </div>
          <Search />
          <div className="rule" aria-hidden="true"></div>

          <div className="by-year">
            {years.map(([year, list]) => (
              <section key={year}>
                <h2>{year}</h2>
                {list.map(entry)}
              </section>
            ))}
          </div>

          <div className="by-added">
            {recentDays.map(([day, list]) => (
              <section key={day}>
                <h2>tillagt {day}</h2>
                {list.map(entry)}
              </section>
            ))}
          </div>

          <div className="rule" aria-hidden="true"></div>
          <p className="dim">EOF</p>
        </>
      )}
    </>
  );

  function entry(a: Article) {
    return (
                <article
                  key={a.id}
                  className={`e${a.category ? ` c-${slug(a.category)}` : ""}${isUpcoming(a) ? " up" : ""}`}
                >
                  <time className="d" dateTime={a.sort_date ?? undefined}>
                    {a.date ?? a.sort_date}
                  </time>
                  <div>
                    <div className="l">
                      {a.url ? (
                        <a href={a.url} target="_blank" rel="noopener noreferrer">
                          {a.title}
                        </a>
                      ) : (
                        <span>{a.title}</span>
                      )}
                    </div>
                    {(a.source || a.authors.length > 0) && (
                      <p className="by">
                        av:{" "}
                        {a.source && <b>{a.source}</b>}
                        {a.source && a.authors.length > 0 && " / "}
                        {a.authors.join(", ")}
                      </p>
                    )}
                    {a.summary && <p>{a.summary}</p>}
                    {(a.tags.length > 0 || a.translations.length > 0) && (
                      <p className="t">
                        {a.tags.map((t) => `#${t.replace(/\s+/g, "_")}`).join(" ")}
                        {a.translations.map((t, i) => {
                          const { label, url } = translationLink(t);
                          return url ? (
                            <a key={i} href={url} target="_blank" rel="noopener noreferrer">
                              {` [${label}]`}
                            </a>
                          ) : (
                            <span key={i}>{` [${label}]`}</span>
                          );
                        })}
                      </p>
                    )}
                  </div>
                </article>
    );
  }
}
