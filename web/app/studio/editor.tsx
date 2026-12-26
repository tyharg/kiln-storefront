"use client";
import { api } from "@/generated/api";
import type { Piece } from "../shop";
import { useState } from "react";
const empty: Piece = {
  id: 0,
  name: "",
  price: 4200,
  stock: 1,
  category: "Vessels",
  slug: "",
  image: 0,
  description: "",
};
export default function Editor({ products }: { products: Piece[] }) {
  const [piece, set] = useState(empty),
    [error, say] = useState("");
  async function save(data: FormData) {
    const p = {
      ...piece,
      ...Object.fromEntries(data),
      stock: Number(data.get("stock")),
      image: Number(data.get("image")),
      price: Number(data.get("price")),
    };
    try {
      if (piece.id) await api.productsUpdate(piece.id, p);
      else await api.productsCreate(p);
      location.reload();
    } catch (e) {
      say(String(e));
    }
  }
  return (
    <>
      <div className="filters">
        <button onClick={() => set(empty)}>+ New</button>
        {products.map((p) => (
          <button key={p.id} onClick={() => set(p)}>
            {p.name} ({p.stock})
          </button>
        ))}
      </div>
      <form key={piece.id} action={save} className="stack">
        <h2>{piece.id ? "Edit piece" : "Add a piece"}</h2>
        {Object.entries(piece)
          .filter(([k]) => k !== "id")
          .map(([k, v]) => (
            <label key={k}>
              {k === "price"
                ? "price in cents"
                : k === "image"
                  ? "image (0–5)"
                  : k}
              <input
                name={k}
                required
                defaultValue={v}
                type={typeof v === "number" ? "number" : "text"}
              />
            </label>
          ))}
        <button className="button">Save piece</button>
        {!!piece.id && (
          <button
            type="button"
            onClick={async () => {
              if (confirm("Archive this piece?")) {
                await api.productsDelete(piece.id);
                location.reload();
              }
            }}
          >
            Archive
          </button>
        )}
        {error && <p role="alert">{error}</p>}
      </form>
    </>
  );
}
