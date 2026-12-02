import { cleanShare, saveShare } from "@/lib/shareStore";

/** POST /api/share { title, value, context, … } → { id, path } for a short /s/<id> link. */
export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Expected JSON." }, { status: 400 });
  }
  const card = cleanShare(body);
  if (!card) return Response.json({ error: "A card needs at least a title." }, { status: 400 });
  try {
    const id = await saveShare(card);
    return Response.json({ id, path: `/s/${id}` });
  } catch (e) {
    console.error("share save failed", e);
    return Response.json({ error: "Couldn't make a short link right now." }, { status: 502 });
  }
}
