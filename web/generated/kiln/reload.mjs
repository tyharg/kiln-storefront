// Served by the development supervisor only. EventSource reconnects after a
// CLI restart and the revision check catches changes made while offline.
let revision = new URL(import.meta.url).searchParams.get("revision");
const events = new EventSource("/_kiln/events");
let overlay;
function showError(message) {
  if (!overlay) {
    overlay = document.createElement("pre");
    overlay.setAttribute("role", "alert");
    overlay.id = "kiln-build-error";
    overlay.style.cssText =
      "position:fixed;inset:auto 1rem 1rem;z-index:2147483647;margin:0;padding:1rem;border-radius:8px;background:#241c20;color:#fff;font:14px/1.5 monospace;white-space:pre-wrap;max-height:48vh;overflow:auto;box-shadow:0 4px 25px #0004";
    document.body.append(overlay);
  }
  overlay.textContent = "Kiln · build error\n\n" + message;
}
function reload() {
  events.close();
  location.reload();
}
async function update(data) {
  if (data.error) return showError(data.error);
  if (!data.revision || data.revision === revision) return;
  if (data.previous !== revision) return reload();
  revision = data.revision;
  overlay?.remove();
  overlay = undefined;
  if (data.kind === "reload") return reload();
  if (data.kind === "refresh")
    await import("/_kiln/client.js?revision=" + revision);
  await Promise.all(
    [
      ...document.querySelectorAll('link[rel="stylesheet"][href^="/_kiln/"]'),
    ].map(
      (old) =>
        new Promise((resolve, reject) => {
          const link = old.cloneNode();
          link.onload = () => {
            old.remove();
            resolve();
          };
          link.onerror = reject;
          link.href = old.href.split("?")[0] + "?revision=" + revision;
          old.after(link);
        }),
    ),
  );
}
let queue = Promise.resolve();
events.onmessage = (e) => {
  queue = queue.then(() => update(JSON.parse(e.data))).catch(() => reload());
};
