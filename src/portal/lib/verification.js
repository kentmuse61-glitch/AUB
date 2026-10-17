const TYPES = new Set(["signup", "invite", "recovery", "email", "magiclink"]);
function proofFrom(params, legacy = false) {
  const key = params.has("token_hash") ? "token_hash" : legacy ? "token" : null;
  const token = key ? params.get(key) : null,
    type = params.get("type");
  if (
    !key ||
    params.getAll(key).length !== 1 ||
    params.getAll("type").length !== 1 ||
    !TYPES.has(type) ||
    !token ||
    token.length < 16 ||
    token.length > 1024 ||
    /\s|[<>]/.test(token)
  )
    throw new Error(
      "This verification link is incomplete or no longer valid. Request a new AAUB email.",
    );
  return { token_hash: token, type };
}
/** Parse a branded link only for this exact website. Fragments avoid token-bearing HTTP URLs. */
export function parseBrandedVerificationLink(value, appOrigin) {
  let link, app;
  try {
    link = new URL(String(value).trim());
    app = new URL(appOrigin);
  } catch {
    throw new Error("Open the complete verification link from your AAUB email.");
  }
  const local =
    link.protocol === "http:" &&
    ["localhost", "127.0.0.1"].includes(link.hostname);
  if (
    (link.protocol !== "https:" && !local) ||
    link.origin !== app.origin ||
    link.pathname !== "/verify" ||
    link.username ||
    link.password
  )
    throw new Error("This is not a verification link for this AAUB website.");
  const hash = new URLSearchParams(link.hash.replace(/^#/, "")),
    query = link.searchParams;
  if (hash.has("token_hash") && query.has("token_hash"))
    throw new Error(
      "This verification link has conflicting parameters. Request a new AAUB email.",
    );
  return proofFrom(hash.has("token_hash") ? hash : query);
}
/** Legacy provider links remain supported, with no arbitrary pasted-URL fetch. */
export function parseAubVerificationLink(value, projectUrl, appOrigin) {
  let link, project;
  try {
    link = new URL(String(value).trim());
    project = new URL(projectUrl);
  } catch {
    throw new Error("Use the complete AAUB confirmation link from your email.");
  }
  if (
    appOrigin &&
    link.origin === new URL(appOrigin).origin &&
    link.pathname === "/verify"
  )
    return parseBrandedVerificationLink(value, appOrigin);
  if (
    link.protocol !== "https:" ||
    link.origin !== project.origin ||
    link.pathname !== "/auth/v1/verify" ||
    link.username ||
    link.password
  )
    throw new Error("Use only the confirmation link for this AAUB project.");
  return proofFrom(link.searchParams, true);
}
export function readAuthReturnType(hash) {
  const type = new URLSearchParams(String(hash || "").replace(/^#/, "")).get(
    "type",
  );
  return TYPES.has(type) ? type : null;
}
