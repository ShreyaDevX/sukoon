// Small, dependency-free helpers shared by the push code and its tests.

/** Push services a browser can hand out an endpoint for. */
const PUSH_HOSTS = [
  /^fcm\.googleapis\.com$/, // Chrome, Edge, Android, Samsung
  /^([a-z0-9-]+\.)*push\.services\.mozilla\.com$/, // Firefox
  /^([a-z0-9-]+\.)*push\.apple\.com$/, // Safari, iPhone Home Screen apps
  /^([a-z0-9-]+\.)*notify\.windows\.com$/, // Windows (Edge)
];

/**
 * Whether an endpoint is an https address on a real push service. The server
 * calls this address, so anything else (an internal address, say) is refused.
 */
export function isPushEndpoint(value: unknown): value is string {
  if (typeof value !== "string" || value.length > 2048) return false;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  return (
    url.protocol === "https:" &&
    !url.username &&
    !url.password &&
    (url.port === "" || url.port === "443") &&
    PUSH_HOSTS.some((host) => host.test(url.hostname))
  );
}

/** A path on this site, or the patient home. Stops a notification opening another website. */
export function safeAppPath(value: unknown) {
  const fallback = "/patient";
  if (typeof value !== "string") return fallback;
  if (!value.startsWith("/") || value.startsWith("//") || value.includes("\\")) {
    return fallback;
  }
  return value.length <= 500 ? value : fallback;
}

/** The keys a browser gives with a subscription: URL-safe base64 text. */
export function isPushKey(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length >= 1 &&
    value.length <= 512 &&
    /^[A-Za-z0-9_-]+={0,2}$/.test(value)
  );
}
