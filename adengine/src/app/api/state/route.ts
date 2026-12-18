import { stateFor, brandIdFrom, fail } from "@/lib/api";

export async function GET(req: Request) {
  const brandId = brandIdFrom(req);
  if (!brandId) return fail("No brands found. Add a JSON file to the brands folder.", 500);
  return Response.json(await stateFor(brandId));
}
