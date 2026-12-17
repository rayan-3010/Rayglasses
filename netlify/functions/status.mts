// The glasses call this every 15 seconds while they are on. The home page asks it whether they are online.
// It stores only a time and the battery voltage.
import type { Config } from "@netlify/functions";
import { getStore } from "@netlify/blobs";

const FRESH_SECONDS = 40; // two missed calls and a bit

export default async (req: Request) => {
  const store = getStore({ name: "glasses", consistency: "strong" });
  if (req.method === "POST") {
    const body = await req.json().catch(() => ({}));
    const mv = Number.isInteger(body?.mv) && body.mv > 0 && body.mv < 10000 ? body.mv : 0;
    await store.setJSON("last", { at: Date.now(), mv });
    return new Response("ok");
  }
  const last = (await store.get("last", { type: "json" })) as { at: number; mv: number } | null;
  const seconds = last ? Math.max(0, Math.round((Date.now() - last.at) / 1000)) : null;
  return Response.json(
    { online: seconds !== null && seconds <= FRESH_SECONDS, seconds, mv: last?.mv ?? 0 },
    { headers: { "Cache-Control": "no-store" } },
  );
};

export const config: Config = { path: "/api/status", method: ["GET", "POST"] };
