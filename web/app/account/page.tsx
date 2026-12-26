import { price } from "../price";
import { serverApi } from "@/generated/server";
import { Login, Logout, OrderStatus } from "../shop";
export default async function Account({
  searchParams,
}: {
  searchParams: { checkout?: string; placed?: string };
}) {
  const api = await serverApi(),
    user = await api.sessionIndex(),
    query = searchParams;
  if (!user.id)
    return (
      <main className="wrap narrow">
        <Login checkout={!!query.checkout} />
      </main>
    );
  const orders = await api.ordersIndex();
  return (
    <main className="wrap narrow">
      <div className="row">
        <p>{user.id}</p>
        <Logout />
      </div>
      {user.role === "admin" && (
        <a className="button" href="/studio">
          Manage inventory →
        </a>
      )}
      <h1>Your orders</h1>
      {orders.some((r) => String(r.id) === query.placed) && (
        <p role="status">Thank you. Order #{query.placed} received.</p>
      )}
      {!orders.length && <p>Your first order will appear here.</p>}
      {orders.map((r) => (
        <section key={r.id} className="order">
          <div className="row">
            <h3>
              #{r.id} · {r.date}
            </h3>
            <strong>{price(r.total)}</strong>
          </div>
          <p>{r.items.join(", ")}</p>
          {!r.confirmed && String(r.id) === query.placed ? (
            <OrderStatus id={r.id} confirmed={r.confirmed} />
          ) : (
            <small>{r.confirmed ? "Confirmed" : "Processing"}</small>
          )}
        </section>
      ))}
    </main>
  );
}
