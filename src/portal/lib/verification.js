/** Parse only this application's Supabase email-verification link.
 * Never fetch arbitrary pasted URLs or log/store the one-time token.
 */
export function parseAubVerificationLink(value, projectUrl) {
  let link, project;
  try {
    link = new URL(String(value).trim());
    project = new URL(projectUrl);
  } catch {
    throw new Error(
      "Paste the actual AUB confirmation link from your email, not a password or an address from the dashboard.",
    );
  }
  if (
    link.protocol !== "https:" ||
    link.origin !== project.origin ||
    link.pathname !== "/auth/v1/verify" ||
    link.username ||
    link.password
  ) {
    throw new Error(
      "This is not a verification link for this AUB project. Use only the confirmation link from your AUB email.",
    );
  }
  const type = link.searchParams.get("type");
  const token =
    link.searchParams.get("token_hash") || link.searchParams.get("token");
  if (
    !["signup", "invite", "recovery", "email"].includes(type) ||
    !token ||
    token.length < 16 ||
    token.length > 1024 ||
    /\s/.test(token)
  ) {
    throw new Error(
      "The AUB email link is incomplete. Copy the complete confirmation link from the email.",
    );
  }
  return { token_hash: token, type };
}
