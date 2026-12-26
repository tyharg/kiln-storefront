import chapters from "./chapters.json";
import { notFound } from "@/generated/kiln/request";
import "./guide.css";

function href(slug: string) {
  return slug ? "/docs/" + slug : "/docs";
}
const anchor = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, "-");

export function renderGuide({
  slug = "quickstart",
  query = "",
}: {
  slug?: string;
  query?: string;
}) {
  const current = chapters.findIndex((c) => c.slug === slug);
  if (current < 0) notFound();
  const chapter = chapters[current];
  const prev = chapters[current - 1],
    next = chapters[current + 1];
  const q = query.trim().slice(0, 100);
  const matches = q
    ? chapters.filter((c) =>
        q
          .toLowerCase()
          .split(/\s+/)
          .every((w) =>
            [
              c.title,
              c.summary,
              ...c.sections.flatMap((s) => [s.title, s.code, s.body, s.note]),
            ]
              .join(" ")
              .toLowerCase()
              .includes(w),
          ),
      )
    : [];
  const links = chapters.map((c) => (
    <a
      key={c.slug}
      href={href(c.slug)}
      aria-current={!q && c.slug === slug ? "page" : undefined}
    >
      {c.title}
    </a>
  ));
  return (
    <main className="kiln-guide">
      <title>{`Kiln Docs · ${q ? "Search" : chapter.title}`}</title>
      <div className="kg-nav">
        <a className="kg-brand" href="/docs">
          <img src="/jug.svg" alt="" width="28" height="33" />
          Kiln <span>Docs</span>
        </a>
        <form action="/docs" role="search">
          <input
            name="q"
            aria-label="Search documentation"
            placeholder="Search the guide"
            defaultValue={q}
            maxLength={100}
          />
          <button aria-label="Search" type="submit">
            →
          </button>
        </form>
        <div className="kg-topics" role="navigation" aria-label="Chapters">
          {links}
        </div>
        <details>
          <summary>All chapters</summary>
          {links}
        </details>
      </div>
      <div className="kg-page">
        {q ? (
          <>
            <h1>Search results</h1>
            <p>
              {matches.length} {matches.length === 1 ? "chapter" : "chapters"}{" "}
              matching “{q}”
            </p>
            {matches.map((c) => (
              <section key={c.slug}>
                <h2>
                  <a href={href(c.slug)}>{c.title}</a>
                </h2>
                <p>{c.summary}</p>
              </section>
            ))}
            {!matches.length && (
              <p>Try a term like “Redis”, “routes” or “login”.</p>
            )}
            <a href="/docs">Back to the guide</a>
          </>
        ) : (
          <>
            <h1>{chapter.title}</h1>
            <p className="kg-intro">{chapter.summary}</p>
            {slug === "quickstart" && (
              <div className="kg-jump" aria-label="Quickstart sections">
                <a href="#start-a-new-app">New app</a>
                <a href="#add-a-database-backed-route">Full stack</a>
                <a href="#run-the-example-instead">Storefront</a>
              </div>
            )}
            {chapter.sections.map((s) => (
              <section key={s.title} id={anchor(s.title)}>
                <h2>
                  <a href={"#" + anchor(s.title)}>{s.title}</a>
                </h2>
                <p>{s.body}</p>
                {s.code && (
                  <pre tabIndex={0}>
                    <code>{s.code}</code>
                  </pre>
                )}
                {s.note && <p>{s.note}</p>}
              </section>
            ))}
            <div className="kg-steps">
              {prev ? <a href={href(prev.slug)}>← {prev.title}</a> : <span />}
              {next ? (
                <a href={href(next.slug)}>{next.title} →</a>
              ) : (
                <a href="/docs">Back to the start ↑</a>
              )}
            </div>
          </>
        )}
      </div>
    </main>
  );
}
