// Plain fetch client for the /api serverless routes. The session cookie is
// HttpOnly and same-origin, so the browser sends it automatically.

export type Watering = {
  id: number;
  wateredAt: string;
  note: string | null;
};

export type Plant = {
  id: number;
  name: string;
  location: string | null;
  waterings: Watering[];
};

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    credentials: "same-origin",
    headers: { "content-type": "application/json" },
    ...init,
  });
  const data: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const message =
      data && typeof data === "object" && "error" in data && typeof data.error === "string"
        ? data.error
        : "Something went wrong";
    throw new ApiError(res.status, message);
  }
  return data as T;
}

const post = <T>(path: string, body: unknown) =>
  request<T>(path, { method: "POST", body: JSON.stringify(body) });
const patch = <T>(path: string, body: unknown) =>
  request<T>(path, { method: "PATCH", body: JSON.stringify(body) });
const del = <T>(path: string) => request<T>(path, { method: "DELETE" });

export const api = {
  session: () => request<{ authenticated: boolean }>("/api/session"),
  login: (password: string) => post<{ ok: boolean }>("/api/login", { password }),
  logout: () => post<{ ok: boolean }>("/api/logout", {}),

  listPlants: () => request<{ plants: Plant[] }>("/api/plants"),
  addPlant: (args: { name: string; location: string | null; wateredAt: string | null }) =>
    post<{ id: number }>("/api/plants", args),
  updatePlant: (args: { id: number; name: string; location: string | null }) =>
    patch<{ ok: boolean }>("/api/plants", args),
  deletePlant: (args: { id: number }) => del<{ ok: boolean }>(`/api/plants?id=${args.id}`),

  waterNow: (args: { plantId: number }) => post<{ id: number }>("/api/waterings", args),
  addWatering: (args: { plantId: number; wateredAt: string; note: string | null }) =>
    post<{ id: number }>("/api/waterings", args),
  updateWatering: (args: { id: number; wateredAt: string; note: string | null }) =>
    patch<{ ok: boolean }>("/api/waterings", args),
  deleteWatering: (args: { id: number }) =>
    del<{ ok: boolean }>(`/api/waterings?id=${args.id}`),
};
