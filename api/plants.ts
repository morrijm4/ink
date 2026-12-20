import { renewalCookie } from "../server/src/auth.js";
import { handleError, json, parseBody, requireAuth } from "../server/src/http.js";
import {
  addPlant,
  addPlantInput,
  deletePlant,
  idInput,
  listPlants,
  updatePlant,
  updatePlantInput,
} from "../server/src/service.js";

export async function GET(request: Request) {
  const denied = requireAuth(request);
  if (denied) return denied;
  try {
    const renewal = renewalCookie(request);
    return json(await listPlants(), 200, renewal ? { "set-cookie": renewal } : {});
  } catch (err) {
    return handleError(err);
  }
}

export async function POST(request: Request) {
  const denied = requireAuth(request);
  if (denied) return denied;
  try {
    return json(await addPlant(await parseBody(request, addPlantInput)), 201);
  } catch (err) {
    return handleError(err);
  }
}

export async function PATCH(request: Request) {
  const denied = requireAuth(request);
  if (denied) return denied;
  try {
    return json(await updatePlant(await parseBody(request, updatePlantInput)));
  } catch (err) {
    return handleError(err);
  }
}

export async function DELETE(request: Request) {
  const denied = requireAuth(request);
  if (denied) return denied;
  try {
    const id = Number(new URL(request.url).searchParams.get("id"));
    return json(await deletePlant(idInput.parse({ id })));
  } catch (err) {
    return handleError(err);
  }
}
