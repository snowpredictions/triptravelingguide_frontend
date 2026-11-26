import { createHash, timingSafeEqual } from "crypto";
import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";

export const runtime = "nodejs";

// POST { "paths": ["/web-stories/my-story/"] } with header x-revalidate-secret.
// The CMS calls this after it publishes, edits or removes content. Pages otherwise
// rebuild only once a day (see `revalidate` on each page), which keeps ISR usage low.

const sha = (s: string) => createHash("sha256").update(s).digest();

export async function POST(request: Request): Promise<NextResponse> {
  const secret = process.env.REVALIDATE_SECRET;
  const given = request.headers.get("x-revalidate-secret") || "";
  if (!secret || !timingSafeEqual(sha(given), sha(secret))) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json().catch(() => ({}));
  const extra: string[] = Array.isArray((body as { paths?: unknown }).paths)
    ? (body as { paths: unknown[] }).paths.filter((p): p is string => typeof p === "string" && p.startsWith("/")).slice(0, 20)
    : [];

  // Everything under the root layout: home, blog, explore, categories and every post.
  revalidatePath("/", "layout");
  // Not covered by the layout: the sitemap, and the web stories (their pages are prebuilt route handlers).
  for (const path of ["/sitemap.xml", "/web-stories", ...extra]) {
    revalidatePath(path.length > 1 ? path.replace(/\/+$/, "") : path);
  }
  return NextResponse.json({ ok: true });
}
