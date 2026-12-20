import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, type Plant, type Watering } from "./api";

/* ---------- dates ---------- */

function daysSince(iso: string, now: Date): number {
  const then = new Date(iso);
  const a = new Date(then.getFullYear(), then.getMonth(), then.getDate());
  const b = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.max(0, Math.round((b.getTime() - a.getTime()) / 86_400_000));
}

const dateFmt = new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short" });
const dateYearFmt = new Intl.DateTimeFormat(undefined, {
  day: "numeric",
  month: "short",
  year: "numeric",
});
const timeFmt = new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" });
const headFmt = new Intl.DateTimeFormat(undefined, {
  weekday: "short",
  day: "numeric",
  month: "short",
});

function entryDate(iso: string, now: Date): string {
  const d = new Date(iso);
  return d.getFullYear() === now.getFullYear() ? dateFmt.format(d) : dateYearFmt.format(d);
}

function toLocalInput(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function todayInput(): string {
  return toLocalInput(new Date().toISOString()).slice(0, 10);
}

/* ---------- pieces ---------- */

function Droplet({ filled }: { filled: boolean }) {
  return (
    <svg
      width="22"
      height="28"
      viewBox="0 0 22 28"
      aria-hidden="true"
      fill={filled ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth="1.6"
    >
      <path d="M11 1.5 C11 1.5 2 12.5 2 18.5 a9 8.5 0 0 0 18 0 C20 12.5 11 1.5 11 1.5 Z" />
    </svg>
  );
}

function Sheet({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center sm:items-center">
      <button
        type="button"
        aria-label="Close"
        onClick={onClose}
        className="absolute inset-0 bg-black/35"
      />
      <div
        role="dialog"
        aria-label={title}
        className="relative max-h-[94dvh] w-full max-w-xl overflow-y-auto overscroll-contain border-t-2 border-[var(--text)] bg-[var(--bg)] px-6 pt-4 pb-8 text-[var(--text)] sm:border-2"
      >
        <div className="mb-4 flex items-start justify-between gap-4">
          <h2 className="text-2xl font-medium tracking-tight">{title}</h2>
          <button
            type="button"
            aria-label={`Close ${title}`}
            onClick={onClose}
            className="-mr-2 flex h-11 w-11 shrink-0 items-center justify-center text-2xl leading-none"
          >
            ×
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

const labelCls = "mb-1 block text-[11px] font-medium tracking-[0.14em] text-[var(--dim)] uppercase";
const inputCls =
  "w-full border-0 border-b border-[var(--text)] bg-transparent px-0 py-1.5 text-lg text-[var(--text)] outline-none placeholder:text-[var(--dim)]/60 focus:border-b-2";
const primaryCls =
  "w-full bg-[var(--accent)] py-3 text-base font-medium tracking-wide text-[var(--on-accent)] disabled:opacity-30";
const quietCls = "py-2 text-sm font-medium tracking-wide text-[var(--dim)]";

function ErrorLine({ text }: { text: string }) {
  if (!text) return null;
  return (
    <p role="alert" className="mt-3 text-sm font-semibold">
      {text}
    </p>
  );
}

/* ---------- app ---------- */

function PlantsApp() {
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: ["plants"], queryFn: () => api.listPlants() });
  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["plants"] });
  const lock = useMutation({
    mutationFn: () => api.logout(),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["session"] }),
  });

  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(t);
  }, []);

  const [adding, setAdding] = useState(false);
  const [openId, setOpenId] = useState<number | null>(null);
  const [undo, setUndo] = useState<{ wateringId: number; name: string } | null>(null);
  const undoTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const water = useMutation({
    mutationFn: (plant: Plant) => api.waterNow({ plantId: plant.id }),
    onSuccess: ({ id }, plant) => {
      if (undoTimer.current) clearTimeout(undoTimer.current);
      setUndo({ wateringId: id, name: plant.name });
      undoTimer.current = setTimeout(() => setUndo(null), 7000);
    },
    onError: () => {},
    onSettled: invalidate,
  });

  const undoWatering = useMutation({
    mutationFn: (id: number) => api.deleteWatering({ id }),
    onSuccess: () => setUndo(null),
    onError: () => {},
    onSettled: invalidate,
  });

  const plants = useMemo(() => {
    const rows = (query.data?.plants ?? []).map((p) => {
      const last = p.waterings[0] ?? null;
      return { plant: p, last, days: last ? daysSince(last.wateredAt, now) : null };
    });
    rows.sort((a, b) => {
      if (!a.last && !b.last) return a.plant.name.localeCompare(b.plant.name);
      if (!a.last) return -1;
      if (!b.last) return 1;
      return a.last.wateredAt.localeCompare(b.last.wateredAt);
    });
    return rows;
  }, [query.data, now]);

  const open = query.data?.plants.find((p) => p.id === openId) ?? null;

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)]">

      <main className="mx-auto w-full max-w-2xl px-6 pt-4 pb-16">
        <div className="flex items-center justify-between">
          <p className="text-[11px] font-medium tracking-[0.18em] uppercase">
            {headFmt.format(now)}
          </p>
          <span className="flex items-center">
            <button
              type="button"
              onClick={() => lock.mutate()}
              disabled={lock.isPending}
              aria-label="Lock"
              className="flex h-12 w-10 items-center justify-center text-[var(--dim)]"
            >
              <svg
                width="16"
                height="20"
                viewBox="0 0 16 20"
                aria-hidden="true"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
              >
                <path d="M4 9V6a4 4 0 0 1 8 0v3" />
                <rect x="2" y="9" width="12" height="9" />
              </svg>
            </button>
            <button
              type="button"
              aria-label="Add plant"
              onClick={() => setAdding(true)}
              className="-mr-3 flex h-12 w-12 items-center justify-center"
            >
              <svg
                width="20"
                height="20"
                viewBox="0 0 20 20"
                aria-hidden="true"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
              >
                <path d="M10 3v14M3 10h14" />
              </svg>
            </button>
          </span>
        </div>

        <div className="mt-6 flex items-baseline border-b-2 border-[var(--text)] pb-2">
          <span className="w-28 shrink-0 text-[11px] font-medium tracking-[0.18em] text-[var(--dim)] uppercase">
            Days
          </span>
          <span className="text-[11px] font-medium tracking-[0.18em] text-[var(--dim)] uppercase">
            Plant
          </span>
        </div>

        {query.isPending && <p className="py-10 text-sm text-[var(--dim)]">…</p>}
        {query.error != null && (
          <div className="py-10">
            <p className="text-sm font-semibold">Couldn't load.</p>
            <button type="button" onClick={() => query.refetch()} className={quietCls}>
              Retry
            </button>
          </div>
        )}

        {query.data && plants.length === 0 && (
          <div className="py-16">
            <p className="text-5xl font-medium tracking-tight">0</p>
            <p className="mt-2 text-sm text-[var(--dim)]">No plants yet.</p>
            <button
              type="button"
              onClick={() => setAdding(true)}
              className="mt-8 bg-[var(--accent)] px-6 py-3 text-sm font-medium text-[var(--on-accent)]"
            >
              Add plant
            </button>
          </div>
        )}

        <ul>
          {plants.map(({ plant, last, days }) => (
            <li key={plant.id} className="flex items-center border-b border-[var(--border)]">
              <button
                type="button"
                onClick={() => setOpenId(plant.id)}
                aria-label={`${plant.name}, ${
                  days == null ? "never watered" : `${days} days since watering`
                }. Open history`}
                className="flex min-w-0 flex-1 items-center py-4 text-left"
              >
                <span
                  className="w-28 shrink-0 text-[56px] leading-none font-medium tracking-[-0.04em] tabular-nums"
                >
                  {days ?? "—"}
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-xl font-medium tracking-tight">
                    {plant.name}
                  </span>
                  {(plant.location || !last) && (
                    <span className="mt-0.5 block truncate text-[13px] text-[var(--dim)]">
                      {plant.location ?? "Never watered"}
                    </span>
                  )}
                </span>
              </button>
              <button
                type="button"
                aria-label={`Water ${plant.name} now`}
                onClick={() => water.mutate(plant)}
                disabled={water.isPending}
                className={`flex h-16 w-14 shrink-0 items-center justify-center transition-opacity ${
                  days === 0 ? "opacity-100" : "opacity-80"
                }`}
              >
                <Droplet filled={days === 0} />
              </button>
            </li>
          ))}
        </ul>
      </main>

      {undo && (
        <div className="fixed inset-x-0 bottom-6 z-30 flex justify-center px-6">
          <div className="flex w-full max-w-2xl items-center justify-between bg-[var(--accent)] py-1 pr-2 pl-5 text-[var(--on-accent)]">
            <p className="truncate text-sm font-medium">
              {undo.name} <span className="opacity-60">· watered</span>
            </p>
            <button
              type="button"
              onClick={() => undoWatering.mutate(undo.wateringId)}
              disabled={undoWatering.isPending}
              className="shrink-0 px-4 py-2.5 text-sm font-medium tracking-wide underline underline-offset-4"
            >
              Undo
            </button>
          </div>
        </div>
      )}

      {adding && (
        <AddPlant
          onClose={() => setAdding(false)}
          onDone={() => {
            setAdding(false);
            invalidate();
          }}
        />
      )}
      {open && (
        <PlantSheet plant={open} now={now} onClose={() => setOpenId(null)} onChanged={invalidate} />
      )}
    </div>
  );
}

/* ---------- add ---------- */

function AddPlant({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const [name, setName] = useState("");
  const [location, setLocation] = useState("");
  const [when, setWhen] = useState<"unsure" | "now" | "date">("unsure");
  const [date, setDate] = useState(todayInput());
  const [error, setError] = useState("");

  const add = useMutation({
    mutationFn: () =>
      api.addPlant({
        name: name.trim(),
        location: location.trim() || null,
        wateredAt:
          when === "now"
            ? new Date().toISOString()
            : when === "date" && date
              ? new Date(`${date}T12:00:00`).toISOString()
              : null,
      }),
    onSuccess: onDone,
    onError: (e) => setError(e instanceof Error ? e.message : "Couldn't add."),
  });

  const options = [
    { key: "unsure", label: "Not sure" },
    { key: "now", label: "Just now" },
    { key: "date", label: "Date" },
  ] as const;

  return (
    <Sheet title="Add plant" onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim()) {
            setError("Name needed.");
            return;
          }
          if (when === "date" && !date) {
            setError("Date needed.");
            return;
          }
          setError("");
          add.mutate();
        }}
        className="space-y-5"
      >
        <div>
          <label htmlFor="plant-name" className={labelCls}>
            Name
          </label>
          <input
            id="plant-name"
            aria-label="Name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoFocus
            className={inputCls}
          />
        </div>
        <div>
          <label htmlFor="plant-location" className={labelCls}>
            Location
          </label>
          <input
            id="plant-location"
            aria-label="Location"
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            placeholder="Optional"
            className={inputCls}
          />
        </div>
        <div>
          <span className={labelCls}>Last watered</span>
          <div className="mt-2 flex border border-[var(--text)]" role="group" aria-label="Last watered">
            {options.map((o, i) => (
              <button
                key={o.key}
                type="button"
                aria-pressed={when === o.key}
                onClick={() => setWhen(o.key)}
                className={`flex-1 py-2.5 text-sm font-medium ${
                  i > 0 ? "border-l border-[var(--text)]" : ""
                } ${when === o.key ? "bg-[var(--accent)] text-[var(--on-accent)]" : ""}`}
              >
                {o.label}
              </button>
            ))}
          </div>
          {when === "date" && (
            <input
              type="date"
              aria-label="Last watered date"
              value={date}
              max={todayInput()}
              onChange={(e) => setDate(e.target.value)}
              className={`${inputCls} mt-4`}
            />
          )}
        </div>
        <div>
          <button type="submit" disabled={add.isPending} className={primaryCls}>
            Add
          </button>
          <ErrorLine text={error} />
        </div>
      </form>
    </Sheet>
  );
}

/* ---------- one plant ---------- */

type Mode =
  | { kind: "history" }
  | { kind: "editPlant" }
  | { kind: "backfill" }
  | { kind: "entry"; entry: Watering };

function PlantSheet({
  plant,
  now,
  onClose,
  onChanged,
}: {
  plant: Plant;
  now: Date;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [mode, setMode] = useState<Mode>({ kind: "history" });
  const back = () => setMode({ kind: "history" });

  return (
    <Sheet title={plant.name} onClose={onClose}>
      {mode.kind === "history" && (
        <>
          <div className="-mt-2 mb-4 flex items-baseline justify-between">
            <p className="text-sm text-[var(--dim)]">{plant.location ?? ""}</p>
            <button type="button" onClick={() => setMode({ kind: "editPlant" })} className={quietCls}>
              Edit
            </button>
          </div>
          {plant.waterings.length === 0 ? (
            <p className="border-t border-[var(--border)] py-5 text-sm text-[var(--dim)]">
              Never watered.
            </p>
          ) : (
            <ul className="border-t-2 border-[var(--text)]">
              {plant.waterings.map((w) => (
                <li key={w.id} className="border-b border-[var(--border)]">
                  <button
                    type="button"
                    onClick={() => setMode({ kind: "entry", entry: w })}
                    aria-label={`Watered ${entryDate(w.wateredAt, now)} ${timeFmt.format(new Date(w.wateredAt))}. Edit entry`}
                    className="flex w-full items-baseline gap-4 py-3.5 text-left"
                  >
                    <span className="w-24 shrink-0 text-lg font-medium tracking-tight tabular-nums">
                      {entryDate(w.wateredAt, now)}
                    </span>
                    <span className="shrink-0 text-sm text-[var(--dim)] tabular-nums">
                      {timeFmt.format(new Date(w.wateredAt))}
                    </span>
                    {w.note && (
                      <span className="min-w-0 truncate text-sm text-[var(--dim)]">{w.note}</span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          )}
          <button
            type="button"
            onClick={() => setMode({ kind: "backfill" })}
            className="mt-6 w-full border border-[var(--text)] py-3 text-sm font-medium tracking-wide"
          >
            + Earlier watering
          </button>
        </>
      )}

      {mode.kind === "editPlant" && (
        <EditPlant
          plant={plant}
          onBack={back}
          onChanged={() => {
            onChanged();
            back();
          }}
          onRemoved={() => {
            onChanged();
            onClose();
          }}
        />
      )}
      {mode.kind === "backfill" && (
        <EntryForm
          heading="Earlier watering"
          initialWhen={`${todayInput()}T12:00`}
          initialNote=""
          submitLabel="Add"
          onBack={back}
          onSubmit={async (wateredAt, note) => {
            await api.addWatering({ plantId: plant.id, wateredAt, note });
          }}
          onDone={() => {
            onChanged();
            back();
          }}
        />
      )}
      {mode.kind === "entry" && (
        <EntryForm
          heading={entryDate(mode.entry.wateredAt, now)}
          initialWhen={toLocalInput(mode.entry.wateredAt)}
          initialNote={mode.entry.note ?? ""}
          submitLabel="Save"
          onBack={back}
          onSubmit={async (wateredAt, note) => {
            await api.updateWatering({ id: mode.entry.id, wateredAt, note });
          }}
          onRemove={async () => {
            await api.deleteWatering({ id: mode.entry.id });
          }}
          onDone={() => {
            onChanged();
            back();
          }}
        />
      )}
    </Sheet>
  );
}

function EditPlant({
  plant,
  onBack,
  onChanged,
  onRemoved,
}: {
  plant: Plant;
  onBack: () => void;
  onChanged: () => void;
  onRemoved: () => void;
}) {
  const [name, setName] = useState(plant.name);
  const [location, setLocation] = useState(plant.location ?? "");
  const [error, setError] = useState("");
  const [confirming, setConfirming] = useState(false);

  const save = useMutation({
    mutationFn: () =>
      api.updatePlant({ id: plant.id, name: name.trim(), location: location.trim() || null }),
    onSuccess: onChanged,
    onError: (e) => setError(e instanceof Error ? e.message : "Couldn't save."),
  });
  const remove = useMutation({
    mutationFn: () => api.deletePlant({ id: plant.id }),
    onSuccess: onRemoved,
    onError: (e) => setError(e instanceof Error ? e.message : "Couldn't remove."),
  });

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!name.trim()) {
          setError("Name needed.");
          return;
        }
        setError("");
        save.mutate();
      }}
      className="space-y-5"
    >
      <div>
        <label htmlFor="edit-name" className={labelCls}>
          Name
        </label>
        <input
          id="edit-name"
          aria-label="Name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          className={inputCls}
        />
      </div>
      <div>
        <label htmlFor="edit-location" className={labelCls}>
          Location
        </label>
        <input
          id="edit-location"
          aria-label="Location"
          value={location}
          onChange={(e) => setLocation(e.target.value)}
          placeholder="Optional"
          className={inputCls}
        />
      </div>
      <div>
        <button type="submit" disabled={save.isPending} className={primaryCls}>
          Save
        </button>
        <ErrorLine text={error} />
        <div className="mt-2 flex items-center justify-between">
          <button type="button" onClick={onBack} className={quietCls}>
            Back
          </button>
          {confirming ? (
            <span className="flex items-center gap-4">
              <button
                type="button"
                onClick={() => remove.mutate()}
                disabled={remove.isPending}
                className="py-2 text-sm font-medium text-[var(--dim)] underline underline-offset-4"
              >
                Remove?
              </button>
              <button type="button" onClick={() => setConfirming(false)} className={quietCls}>
                Keep
              </button>
            </span>
          ) : (
            <button
              type="button"
              onClick={() => setConfirming(true)}
              className="py-2 text-sm font-medium text-[var(--dim)] underline underline-offset-4"
            >
              Remove plant
            </button>
          )}
        </div>
      </div>
    </form>
  );
}

function EntryForm({
  heading,
  initialWhen,
  initialNote,
  submitLabel,
  onBack,
  onSubmit,
  onRemove,
  onDone,
}: {
  heading: string;
  initialWhen: string;
  initialNote: string;
  submitLabel: string;
  onBack: () => void;
  onSubmit: (wateredAt: string, note: string | null) => Promise<void>;
  onRemove?: () => Promise<void>;
  onDone: () => void;
}) {
  const [when, setWhen] = useState(initialWhen);
  const [note, setNote] = useState(initialNote);
  const [error, setError] = useState("");
  const [confirming, setConfirming] = useState(false);

  const save = useMutation({
    mutationFn: () => onSubmit(new Date(when).toISOString(), note.trim() || null),
    onSuccess: onDone,
    onError: (e) => setError(e instanceof Error ? e.message : "Couldn't save."),
  });
  const remove = useMutation({
    mutationFn: async () => {
      if (onRemove) await onRemove();
    },
    onSuccess: onDone,
    onError: (e) => setError(e instanceof Error ? e.message : "Couldn't remove."),
  });

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!when || Number.isNaN(new Date(when).getTime())) {
          setError("Date needed.");
          return;
        }
        setError("");
        save.mutate();
      }}
      className="space-y-5"
    >
      <p className="-mt-2 text-sm text-[var(--dim)]">{heading}</p>
      <div>
        <label htmlFor="entry-when" className={labelCls}>
          Watered
        </label>
        <input
          id="entry-when"
          aria-label="Watered"
          type="datetime-local"
          value={when}
          onChange={(e) => setWhen(e.target.value)}
          className={inputCls}
        />
      </div>
      <div>
        <label htmlFor="entry-note" className={labelCls}>
          Note
        </label>
        <input
          id="entry-note"
          aria-label="Note"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Optional"
          className={inputCls}
        />
      </div>
      <div>
        <button type="submit" disabled={save.isPending} className={primaryCls}>
          {submitLabel}
        </button>
        <ErrorLine text={error} />
        <div className="mt-2 flex items-center justify-between">
          <button type="button" onClick={onBack} className={quietCls}>
            Back
          </button>
          {onRemove &&
            (confirming ? (
              <span className="flex items-center gap-4">
                <button
                  type="button"
                  onClick={() => remove.mutate()}
                  disabled={remove.isPending}
                  className="py-2 text-sm font-medium text-[var(--dim)] underline underline-offset-4"
                >
                  Remove?
                </button>
                <button type="button" onClick={() => setConfirming(false)} className={quietCls}>
                  Keep
                </button>
              </span>
            ) : (
              <button
                type="button"
                onClick={() => setConfirming(true)}
                className="py-2 text-sm font-medium text-[var(--dim)] underline underline-offset-4"
              >
                Remove entry
              </button>
            ))}
        </div>
      </div>
    </form>
  );
}

/* ---------- login ---------- */

function Login() {
  const queryClient = useQueryClient();
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  const login = useMutation({
    mutationFn: () => api.login(password),
    onSuccess: () => {
      setPassword("");
      queryClient.invalidateQueries({ queryKey: ["session"] });
      queryClient.invalidateQueries({ queryKey: ["plants"] });
    },
    onError: () => setError("Couldn't sign in."),
  });

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)]">
      <main className="mx-auto w-full max-w-2xl px-6 pt-24 pb-16">
        <div className="flex items-center justify-between">
          <p className="text-[11px] font-medium tracking-[0.18em] uppercase">Ink</p>
          <Droplet filled={false} />
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!password) return;
            setError("");
            login.mutate();
          }}
          className="mt-16 space-y-5"
        >
          <div>
            <label htmlFor="password" className={labelCls}>
              Password
            </label>
            <input
              id="password"
              aria-label="Password"
              type="password"
              autoComplete="current-password"
              autoFocus
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className={inputCls}
            />
          </div>
          <div>
            <button type="submit" disabled={login.isPending || !password} className={primaryCls}>
              Enter
            </button>
            <ErrorLine text={error} />
          </div>
        </form>
      </main>
    </div>
  );
}

export function App() {
  const session = useQuery({ queryKey: ["session"], queryFn: () => api.session() });

  if (session.isPending) {
    return (
      <div className="min-h-screen bg-[var(--bg)] text-[var(--text)]">
        <main className="mx-auto w-full max-w-2xl px-6 pt-24">
          <p className="text-sm text-[var(--dim)]">…</p>
        </main>
      </div>
    );
  }
  if (!session.data?.authenticated) return <Login />;
  return <PlantsApp />;
}
