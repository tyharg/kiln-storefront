import { createElement } from "react";
import { hydrateRoot } from "react-dom/client";

export function hydrate(components) {
  class KilnIsland extends HTMLElement {
    connectedCallback() {
      if (this.root) return;
      if (
        document.readyState === "loading" &&
        !this.nextSibling &&
        !this.firstChild
      ) {
        document.addEventListener(
          "DOMContentLoaded",
          () => {
            if (this.isConnected) this.connectedCallback();
          },
          { once: true },
        );
        return;
      }
      const Component = components[this.dataset.id];
      const props = JSON.parse(this.dataset.props);
      this.root = hydrateRoot(this, createElement(Component, props));
    }
    disconnectedCallback() {
      // Suspense can move an already hydrated subtree into the document.
      queueMicrotask(() => {
        if (!this.isConnected && this.root) {
          this.root.unmount();
          this.root = undefined;
        }
      });
    }
  }
  customElements.define("kiln-island", KilnIsland);
}
