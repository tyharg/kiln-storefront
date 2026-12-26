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
    [error, say] = useState(""),
    [saving, setSaving] = useState(false);
  function select(next: Piece) {
    say("");
    set(next);
  }
  async function save(data: FormData) {
    if (saving) return;
    setSaving(true);
    say("");
    const p = {
      ...piece,
      ...Object.fromEntries(data),
      stock: Number(data.get("stock")),
      image: Number(data.get("image")),
      price: Number(data.get("price")),
    };
    try {
      if (piece.id) {
        const changes = Object.fromEntries(
          Object.entries(p).filter(
            ([k, v]) => k !== "id" && v !== piece[k as keyof Piece],
          ),
        );
        if (!Object.keys(changes).length) {
          say("No changes to save.");
          return;
        }
        await api.productsUpdate(piece.id, changes);
      } else await api.productsCreate(p);
      location.reload();
    } catch (e) {
      say(String(e));
    } finally {
      setSaving(false);
    }
  }
  return (
    <>
      <div className="filters">
        <button disabled={saving} onClick={() => select(empty)}>+ New</button>
        {products.map((p) => (
          <button key={p.id} disabled={saving} onClick={() => select(p)}>
            {p.name} ({p.stock})
          </button>
        ))}
      </div>
      <form
        key={piece.id}
        className="stack"
        onSubmit={(event) => {
          event.preventDefault();
          void save(new FormData(event.currentTarget));
        }}
      >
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
        <button className="button" disabled={saving}>
          {saving ? "Saving…" : "Save piece"}
        </button>
        {!!piece.id && (
          <button
            type="button"
            disabled={saving}
            onClick={async () => {
              if (confirm("Archive this piece?")) {
                try {
                  await api.productsDelete(piece.id);
                  location.reload();
                } catch (e) {
                  say(String(e));
                }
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
