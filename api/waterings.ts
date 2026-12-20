import { handleError, json, parseBody, requireAuth } from "../server/src/http.js";
import {
  addWatering,
  addWateringInput,
  deleteWatering,
  idInput,
  updateWatering,
  updateWateringInput,
  waterNow,
  waterNowInput,
} from "../server/src/service.js";

/**
 * POST records a watering: with `wateredAt` it backfills an earlier
 * watering (optional note); without it, it waters right now.
 */
export async function POST(request: Request) {
  const denied = requireAuth(request);
  if (denied) return denied;
  try {
    const raw: unknown = await request.json().catch(() => null);
    if (raw && typeof raw === "object" && "wateredAt" in raw) {
      return json(await addWatering(addWateringInput.parse(raw)), 201);
    }
    return json(await waterNow(waterNowInput.parse(raw)), 201);
  } catch (err) {
    return handleError(err);
  }
}

export async function PATCH(request: Request) {
  const denied = requireAuth(request);
  if (denied) return denied;
  try {
    return json(await updateWatering(await parseBody(request, updateWateringInput)));
  } catch (err) {
    return handleError(err);
  }
}

export async function DELETE(request: Request) {
  const denied = requireAuth(request);
  if (denied) return denied;
  try {
    const id = Number(new URL(request.url).searchParams.get("id"));
    return json(await deleteWatering(idInput.parse({ id })));
  } catch (err) {
    return handleError(err);
  }
}
