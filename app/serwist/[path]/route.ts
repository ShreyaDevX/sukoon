import { createSerwistRoute } from "@serwist/turbopack";

// Changes on every deploy, so the precached offline page is refreshed.
const revision = process.env.VERCEL_GIT_COMMIT_SHA ?? crypto.randomUUID();

// The `dynamic`, `dynamicParams` and `revalidate` exports that Serwist also
// returns are left out: `cacheComponents` does not allow them.
export const { generateStaticParams, GET } = createSerwistRoute({
  swSrc: "app/sw.ts",
  additionalPrecacheEntries: [{ url: "/~offline", revision }],
  useNativeEsbuild: true,
});
