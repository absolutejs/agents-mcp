// Package-owned offline checks. Only static call metadata is inspected.
const targets = [
  { from: "@absolutejs/agents-mcp", name: "parsePackageRegistryIndex" },
  { from: "@absolutejs/agents-mcp", name: "parseRegistryIndex" },
];
function inspect(input, { absent, unknown }) {
  function registries(r, c) {
    const agents = c.name === "parseRegistryIndex",
      key = agents ? "agents" : "packages";
    const generation = r.get("generatedAt");
    if (agents) {
      const schema = r.get("schema");
      if (schema === unknown) r.pending.add("schema");
      else if (
        schema !==
        "https://absolutejs.github.io/agents/schemas/agent-registry-index/v2.json"
      )
        r.errors.add("Use the agent registry v2 schema");
      timestamp(r, "generatedAt", generation, true);
    } else {
      r.text("schema");
      r.text("generatedAt");
    }
    const rows = list(r, key, r.get(key), c.members?.(key, "list"));
    const count = r.get("count");
    range(r, "count", count, 0, Number.MAX_SAFE_INTEGER, true);
    if (rows && typeof count === "number" && rows.length !== count)
      r.errors.add("Registry count differs from entries");
    const seen = new Set();
    for (const row of rows ?? []) {
      const prefix = agents ? "agent." : "";
      for (const field of ["name", "description", "version"])
        text(r, field, row.literal(prefix + field));
      if (!agents) {
        text(r, "category", row.literal("category"));
        const name = row.literal("name");
        if (typeof name === "string" && !name.startsWith("@absolutejs/"))
          r.errors.add("Package outside @absolutejs");
        for (const k of ["npm", "repository"]) https(r, k, row.literal(k));
        if (row.literal("standards") !== absent)
          for (const entry of list(
            r,
            "standards",
            row.literal("standards"),
            row.items?.("standards"),
          ) ?? []) {
            const v = entry.literal("$self");
            if (v === unknown) r.pending.add("standard");
            else if (typeof v !== "string")
              r.errors.add("Use string standard names");
          }
        continue;
      }
      const kind = row.literal("verification.kind"),
        at = row.literal("verification.checkedAt");
      if (
        kind === unknown ||
        at === unknown ||
        row.literal("verified") === unknown
      )
        r.pending.add("snapshot evidence");
      if (
        (kind !== unknown && kind !== "snapshot") ||
        (at !== unknown && generation !== unknown && at !== generation) ||
        (row.literal("verified") !== absent &&
          row.literal("verified") !== unknown)
      )
        r.errors.add("Use snapshot evidence from the registry generation time");
      list(
        r,
        "signatures",
        row.literal("signatures"),
        row.items?.("signatures"),
        true,
      );
      const id = row.literal("agent.id");
      https(r, "agent identity", id);
      https(r, "agent URL", row.literal("agent.url"));
      if (typeof id === "string") {
        if (seen.has(id)) r.errors.add("Duplicate agent identity");
        seen.add(id);
      }
      for (const k of ["agent.interfaces", "agent.capabilities"]) {
        for (const item of list(r, k, row.literal(k), row.items?.(k), true) ??
          []) {
          if (k === "agent.interfaces") {
            text(r, "interface type", item.literal("type"));
            https(r, "interface URL", item.literal("url"));
          } else {
            text(r, "capability ID", item.literal("id"));
            if (item.literal("effects") !== absent)
              for (const effect of list(
                r,
                "effects",
                item.literal("effects"),
                item.items?.("effects"),
              ) ?? []) {
                const value = effect.literal("$self");
                if (value === unknown) r.pending.add("effect");
                else if (typeof value !== "string")
                  r.errors.add("Use string effects");
              }
          }
        }
      }
    }
  }
  function timestamp(r, key, v, past = false) {
    if (v === unknown) r.pending.add(key);
    else if (
      typeof v !== "string" ||
      !Number.isFinite(Date.parse(v)) ||
      new Date(v).toISOString() !== v ||
      (past && Date.parse(v) > Date.now())
    )
      r.errors.add("Invalid UTC timestamp for " + key);
  }
  function list(r, key, v, items, nonempty = false) {
    if (!items && v === unknown) r.pending.add(key);
    else if (!items || (nonempty && !items.length))
      r.errors.add(
        "Provide " + (nonempty ? "a nonempty list" : "a list") + " for " + key,
      );
    return items;
  }
  function range(r, key, v, min, max, integer = false) {
    if (v === unknown) r.pending.add(key);
    else if (
      typeof v !== "number" ||
      !Number.isFinite(v) ||
      v < min ||
      v > max ||
      (integer && !Number.isSafeInteger(v))
    )
      r.errors.add("Invalid range for " + key);
  }
  function text(r, key, v) {
    if (v === unknown) r.pending.add(key);
    else if (typeof v !== "string" || !v.trim())
      r.errors.add("Provide nonblank " + key);
  }
  function https(r, key, v, exact = false) {
    if (v === unknown) {
      r.pending.add(key);
      return;
    }
    const url = typeof v === "string" ? URL.parse(v) : null;
    if (
      !url ||
      url.protocol !== "https:" ||
      url.username ||
      url.password ||
      (exact && url.origin !== v)
    ) {
      r.errors.add(
        "Use a credential-free HTTPS " +
          (exact ? "origin" : "URL") +
          " for " +
          key,
      );
      return;
    }
    return url.origin;
  }
  registries(input, input.call);
}
export default {
  contract: 1,
  check(context) {
    if (!context.reviewSource)
      return [
        {
          id: "source",
          label: "agents-mcp diagnostics",
          status: "skip",
          detail: "Use Doctor 0.147.0 or later for package source checks.",
        },
      ];
    return context.reviewSource(targets, inspect);
  },
};
