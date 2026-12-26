"use client";
import { api } from "@/generated/api";
import { useState, useEffect } from "react";
export type Piece = Awaited<ReturnType<typeof api.productsShow>>;
type Bag = Awaited<ReturnType<typeof api.cartIndex>>;
import { price } from "./price";
export function Photo({ p }: { p: Piece }) {
  return (
    <div
      className="photo"
      role="img"
      aria-label={p.name}
      style={{
        backgroundPosition:
          (p.image % 3) * 50 + "% " + (p.image < 3 ? 0 : 100) + "%",
      }}
    />
  );
}
export function Grid({ products }: { products: Piece[] }) {
  return (
    <div className="grid">
      {products.map((p) => (
        <article key={p.id}>
          <a href={"/products/" + p.slug}>
            <Photo p={p} />
            <div className="row">
              <h3>{p.name}</h3>
              <span>{price(p.price)}</span>
            </div>
            <span className="muted">{p.category}</span>
          </a>
          <Add product={p} quick />
        </article>
      ))}
    </div>
  );
}
export function BagLink() {
  const [n, set] = useState(0);
  useEffect(() => {
    const update = () =>
      api
        .cartIndex()
        .then((b) => set(b.lines.reduce((s, l) => s + l.quantity, 0)))
        .catch(() => set(0));
    update();
    window.addEventListener("bag", update);
    return () => window.removeEventListener("bag", update);
  }, []);
  return (
    <a href="/bag">
      <svg viewBox="0 0 24 24">
        <path d="M4 8h16l1 13H3L4 8Zm4 2V7a4 4 0 018 0v3" />
      </svg>
      Bag ({n})
    </a>
  );
}
export function Add({
  product: p,
  quick = false,
}: {
  product: Piece;
  quick?: boolean;
}) {
  const [busy, set] = useState(false),
    [message, say] = useState("");
  async function add() {
    set(true);
    try {
      const b = await api.cartIndex();
      const n = b.lines.find((l) => l.product.id === p.id)?.quantity || 0;
      await api.cartCreate({ id: p.id, quantity: n + 1 });
      window.dispatchEvent(new Event("bag"));
      say("Added to bag");
      setTimeout(() => say(""), 2200);
    } catch (e) {
      say(String(e));
    } finally {
      set(false);
    }
  }
  return (
    <>
      <button
        disabled={busy || p.stock === 0}
        aria-label={"Add " + p.name + " to bag"}
        className={quick ? "plus" : "button"}
        onClick={add}
      >
        {!p.stock
          ? "Sold out"
          : quick
            ? "+"
            : "Add to bag  —  " + price(p.price)}
      </button>
      {message && (
        <a href="/bag" role="status" className="toast">
          {message} ↗
        </a>
      )}
    </>
  );
}
export function Cart() {
  const [bag, set] = useState<Bag>(),
    [error, say] = useState(""),
    [busy, toggle] = useState(false);
  useEffect(() => {
    api
      .cartIndex()
      .then(set)
      .catch((e) => say(String(e)));
  }, []);
  async function change(id: number, quantity: number) {
    toggle(true);
    try {
      set(await api.cartCreate({ id, quantity }));
      window.dispatchEvent(new Event("bag"));
      say("");
    } catch (e) {
      say(String(e));
    } finally {
      toggle(false);
    }
  }
  async function checkout() {
    if (!bag) return;
    toggle(true);
    try {
      const user = await api.sessionIndex();
      if (!user.id) {
        location.assign("/account?checkout=1");
        return;
      }
      const receipt = await api.ordersCreate({ key: bag.key });
      location.assign("/account?placed=" + receipt.id);
    } catch (e) {
      say(String(e));
      toggle(false);
    }
  }
  return (
    <main className="wrap narrow">
      <h1>Your bag</h1>
      {error && <p role="alert">{error}</p>}
      {!bag ? (
        "Loading…"
      ) : bag.lines.length === 0 ? (
        <p>
          Your bag is empty. <a href="/#collection">Explore the collection →</a>
        </p>
      ) : (
        <>
          {bag.lines.map(({ product: p, quantity: q }) => (
            <div key={p.id} className="line">
              <Photo p={p} />
              <div>
                <h3>{p.name}</h3>
                <div className="qty">
                  <button
                    disabled={busy}
                    aria-label="Decrease"
                    onClick={() => change(p.id, q - 1)}
                  >
                    −
                  </button>
                  {q}
                  <button
                    disabled={busy}
                    aria-label="Increase"
                    onClick={() => change(p.id, q + 1)}
                  >
                    +
                  </button>
                </div>
              </div>
              <span>{price(q * p.price)}</span>
            </div>
          ))}
          <div className="row">
            <h3>Total</h3>
            <h3>{price(bag.total)}</h3>
          </div>
          <p>Demo checkout · No charge or shipment.</p>
          <button className="button" onClick={checkout} disabled={busy}>
            Place demo order →
          </button>
        </>
      )}
    </main>
  );
}
export function Login({ checkout }: { checkout: boolean }) {
  const [error, say] = useState("");
  async function submit(data: FormData) {
    try {
      await api.sessionCreate({
        email: String(data.get("email")),
        password: String(data.get("password")),
      });
      location.assign(checkout ? "/bag" : "/account");
    } catch (e) {
      say(String(e));
    }
  }
  return (
    <form action={submit} className="stack">
      <h1>Sign in</h1>
      {checkout && <p>Sign in to complete your order.</p>}
      <label>
        Email
        <input
          name="email"
          type="email"
          autoComplete="email"
          defaultValue="buyer@kiln.test"
          required
        />
      </label>
      <label>
        Password
        <input
          name="password"
          type="password"
          autoComplete="current-password"
          required
        />
      </label>
      <button className="button">Sign in →</button>
      {error && <p role="alert">{error}</p>}
      <p>
        Local demo accounts
        <br />
        buyer@kiln.test or admin@kiln.test
        <br />
        Password <code>pottery-demo</code>
      </p>
    </form>
  );
}
export function Logout() {
  return (
    <button
      onClick={async () => {
        await api.sessionPatch();
        location.assign("/");
      }}
    >
      Sign out ↗
    </button>
  );
}
