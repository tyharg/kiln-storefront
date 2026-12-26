// Compile file names once at build time. Match decoded segments at request time.
export function routes(files) {
  const used = new Set();
  const result = files
    .filter((f) => /(^|\/)page\.tsx$/.test(f))
    .sort()
    .map((file) => {
      const path = file.split("/").slice(0, -1);
      const params = new Set();
      const segments = path
        .filter((s) => !/^\([^)]+\)$/.test(s))
        .map((s, i, all) => {
          const m = /^\[(\.\.\.)?([a-zA-Z_]\w*)\]$/.exec(s);
          if (!m) {
            if (!/^[\w.-]+$/.test(s))
              throw Error("Unsupported route segment in " + file);
            return { rank: 0, name: s };
          }
          if (params.has(m[2]) || (m[1] && i !== all.length - 1))
            throw Error("Invalid parameter in " + file);
          params.add(m[2]);
          return { rank: m[1] ? 2 : 1, name: m[2] };
        });
      const signature = segments
        .map((s) => (s.rank === 0 ? s.name : s.rank === 1 ? "[]" : "[...]"))
        .join("/");
      if (used.has(signature)) throw Error("Duplicate route: " + file);
      used.add(signature);
      const layouts = path
        .concat("")
        .map((_, i) => [...path.slice(0, i), "layout.tsx"].join("/"))
        .filter((f) => files.includes(f));
      return { file, segments, layouts };
    });
  return result.sort((a, b) => {
    for (let i = 0; i < Math.min(a.segments.length, b.segments.length); i++) {
      const d = a.segments[i].rank - b.segments[i].rank;
      if (d) return d;
    }
    return a.segments.length - b.segments.length;
  });
}

export function match(table, pathname) {
  const parts = pathname
    .replace(/^\/|\/$/g, "")
    .split("/")
    .filter(Boolean)
    .map(decodeURIComponent);
  if (
    parts.some((s) => s.includes("/") || s.includes("\\") || s.includes("\0"))
  )
    throw new URIError("Bad segment");
  outer: for (const route of table) {
    const { segments } = route;
    if (
      parts.length < segments.length ||
      (parts.length !== segments.length && segments.at(-1)?.rank !== 2)
    )
      continue;
    const params = Object.create(null);
    for (const [i, s] of segments.entries()) {
      if (s.rank === 0 && parts[i] !== s.name) continue outer;
      if (s.rank === 1) params[s.name] = parts[i];
      if (s.rank === 2) params[s.name] = parts.slice(i);
    }
    return { route, params };
  }
}
