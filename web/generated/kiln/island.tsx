import { createElement, type ComponentType } from "react";

// Keep the server component tree out of the browser bundle.
export function island(Component: ComponentType<any>, id: string) {
  return function KilnIsland(props: Record<string, unknown>) {
    const data = JSON.stringify(props, (_, v) => {
      if (typeof v === "function" || typeof v === "symbol") {
        throw Error("Client components require JSON props: " + id);
      }
      return v;
    });
    return createElement(
      "kiln-island",
      {
        style: { display: "contents" },
        "data-id": id,
        "data-props": data,
      },
      createElement(Component, JSON.parse(data)),
    );
  };
}
