import { publicApi } from "@/generated/server";
import { Grid } from "./shop";
export const dynamic = "force-dynamic";
export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; category?: string }>;
}) {
  const { category = "", q = "" } = await searchParams;
  const products = await publicApi.productsIndex({ category, q });
  return (
    <main>
      {!q && !category && (
        <section className="hero">
          <div>
            <small>Small-batch stoneware</small>
            <h1>
              For the
              <br />
              <em>everyday.</em>
            </h1>
            <a className="button" href="#collection">
              Shop the collection <span>↓</span>
            </a>
          </div>
        </section>
      )}
      <section id="collection" className="wrap">
        <div className="toolbar">
          <h2>
            {category || "The collection"} <sup>({products.length})</sup>
          </h2>
          <form action="/#collection" className="search">
            <svg viewBox="0 0 24 24">
              <circle cx="10" cy="10" r="7" />
              <path d="m15 15 6 6" />
            </svg>
            <input
              name="q"
              placeholder="Search pieces"
              defaultValue={q}
              aria-label="Search pieces"
            />
            {category && (
              <input type="hidden" name="category" value={category} />
            )}
            <button aria-label="Search">→</button>
          </form>
        </div>
        <div className="filters">
          {["", "Tableware", "Vessels"].map((v) => (
            <a
              className={category === v ? "selected" : ""}
              key={v}
              href={
                "/?category=" +
                v +
                "&q=" +
                encodeURIComponent(q) +
                "#collection"
              }
            >
              {v || "All pieces"}
            </a>
          ))}
          {(q || category) && <a href="/#collection">Clear ×</a>}
        </div>
        {products.length ? (
          <Grid products={products} />
        ) : (
          <p>
            No pieces match that search.{" "}
            <a href="/#collection">View all pieces</a>
          </p>
        )}
      </section>
    </main>
  );
}
