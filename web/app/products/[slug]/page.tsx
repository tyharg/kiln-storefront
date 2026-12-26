import { price } from "../../price";
import { publicApi } from "@/generated/server";
import { ApiError } from "@/generated/api";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Grid, Photo, Add } from "../../shop";
export const dynamic = "force-dynamic";
async function Related({ slug }: { slug: string }) {
  const pieces = await publicApi.recommendationsShow(slug).catch(() => []);
  return pieces.length ? (
    <>
      <h2>Pairs well with</h2>
      <Grid products={pieces} />
    </>
  ) : null;
}
export default async function Detail({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const p = await publicApi.productsShow(slug).catch((e) => {
    if (e instanceof ApiError && e.status === 404) notFound();
    throw e;
  });
  return (
    <main className="wrap">
      <a href="/#collection">← All pieces</a>
      <section className="detail">
        <Photo p={p} />
        <div>
          <small>{p.category}</small>
          <h1>{p.name}</h1>
          <h3>{price(p.price)}</h3>
          <p>{p.description}</p>
          <Add product={p} />
          <p>{p.stock} available · Hand-finished stoneware</p>
        </div>
      </section>
      <Suspense fallback={<p>Finding pairings…</p>}>
        <Related slug={slug} />
      </Suspense>
    </main>
  );
}
