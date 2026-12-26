// Exact, case-insensitive hosts without ports. Never trust forwarded headers
// when deciding which origin is allowed to reach this process.
export function hostPolicy(fallback = "") {
  const entries = process.env.KILN_ALLOWED_HOSTS || fallback;
  const names = new Set(
    entries
      .toLowerCase()
      .split(",")
      .map((v) => v.trim())
      .filter(Boolean),
  );
  return (host) => {
    if (!entries) return true;
    const match = /^(?:\[([\da-f:]+)\]|([^:\s/]+))(?::\d+)?$/i.exec(host || "");
    return !!match && names.has((match[1] || match[2]).toLowerCase());
  };
}
