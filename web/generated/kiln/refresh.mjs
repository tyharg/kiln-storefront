// Keep one React renderer across dev bundle revisions. Registration is limited
// to exported island components. Hook layout changes remount the boundary.
export function refresh(components, hydrate) {
  const { runtime } = globalThis.__kilnReact;
  for (const [id, component] of Object.entries(components)) {
    if (typeof component !== "function") continue;
    const hooks = String(component).match(/\buse[A-Z]\w*/g) || [];
    runtime.setSignature(component, hooks.join(":"));
    runtime.register(component, id);
  }
  if (!customElements.get("kiln-island")) hydrate(components);
  else runtime.performReactRefresh();
}
