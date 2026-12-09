import { fetchAllArticles, MissingApiKeyError, type Article } from "@/lib/kallsup";
import Archive from "./archive";

// Rebuild the page in the background at most once an hour (ISR).
export const revalidate = 3600;

export default async function Page() {
  let articles: Article[] = [];
  let missingKey = false;

  try {
    articles = await fetchAllArticles(revalidate);
  } catch (err) {
    if (err instanceof MissingApiKeyError) missingKey = true;
    else throw err; // on a failed refresh, Vercel keeps serving the last good page
  }

  return (
    <main className="wrap">
      <header className="masthead">
        <p className="kicker">press.kallsup.se</p>
        <h1>Kallsup i pressen</h1>
        <p className="lede">Recensioner, intervjuer och omnämnanden, nyast först.</p>
      </header>

      {missingKey ? (
        <p className="notice">
          API-nyckeln saknas. Lägg till <code>KALLSUP_API_KEY</code> i Vercel och deploya om.
        </p>
      ) : (
        <Archive articles={articles} />
      )}
    </main>
  );
}
