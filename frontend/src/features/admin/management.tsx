"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { ADMIN_PAGE_SIZE, MAX_ADMIN_OFFSET } from "@/lib/admin-validation";
import { ApiError } from "@/services/api-client";
import type { PageMetadata, Pagination } from "@/types/admin";

export const field = "w-full min-w-0 rounded-xl border bg-card px-3 py-2.5 text-sm font-normal text-foreground focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-60";
export const action = "rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50";
export const secondary = "rounded-xl border px-3 py-2 text-sm font-semibold hover:bg-secondary disabled:opacity-50";
export const heading = "font-heading text-lg font-semibold tracking-tight";

function failure(error: unknown, writing: boolean) {
  const status = error instanceof ApiError ? error.status : 0;
  if (status === 401) {
    window.location.replace("/login");
    return "Your session expired. Sign in again.";
  }
  if (status === 403) return "You no longer have permission for this action.";
  if (status === 404) return "This record is no longer available.";
  if (status === 409) return "Change rejected. Check for duplicate accounts or conflicting permissions.";
  if (status === 400 || status === 422) return "Check the submitted details and try again.";
  return writing
    ? "Change unconfirmed. Check the refreshed records before trying again."
    : "Could not load records.";
}

export function useAdminPage<T extends PageMetadata>(load: (page: Pagination) => Promise<T>) {
  const [request, setRequest] = useState({ limit: ADMIN_PAGE_SIZE, offset: 0 });
  const [result, setResult] = useState<{ data?: T; error?: string }>({});

  useEffect(() => {
    let current = true;
    load(request).then(
      data => { if (current) setResult({ data }); },
      error => { if (current) setResult({ error: failure(error, false) }); },
    );
    return () => { current = false; };
  }, [load, request]);

  function go(offset = request.offset) {
    setResult({});
    setRequest({ limit: ADMIN_PAGE_SIZE, offset });
  }

  return { ...result, go };
}

export function useAdminChange(refresh: () => void) {
  const lock = useRef(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ error: boolean; text: string }>();

  async function change(question: string, save: () => Promise<string>) {
    if (lock.current || !window.confirm(question)) return;
    lock.current = true;
    setBusy(true);
    setNotice(undefined);
    try {
      const text = await save();
      setNotice({ error: false, text });
    } catch (error) {
      setNotice({ error: true, text: failure(error, true) });
    } finally {
      refresh();
      lock.current = false;
      setBusy(false);
    }
  }

  return { change, busy, notice };
}

export function ManagementHeader({ title, children, notice, busy }:
  { title: string; children: ReactNode } & Pick<ReturnType<typeof useAdminChange>, "notice" | "busy">) {
  return <>
    <header className="intelligence-surface relative isolate overflow-hidden p-6 sm:p-9">
      <div aria-hidden className="absolute -top-24 -right-16 -z-10 size-80 rounded-full border-[44px] border-indigo-300/10 ring-1 ring-indigo-200/20" />
      <p className="section-eyebrow text-indigo-200">Administration</p>
      <h1 className="mt-3 font-heading text-3xl font-semibold tracking-tight sm:text-4xl">{title}</h1>
      <p className="mt-3 max-w-xl text-sm leading-6 text-white/80">{children}</p>
    </header>
    {(busy || notice) && <p role={notice?.error ? "alert" : "status"}
      className={"rounded-xl p-4 text-sm " + (notice?.error ? "bg-red-50 text-red-900" : "bg-secondary text-primary")}>
      {busy ? "Saving changes..." : notice?.text}
    </p>}
  </>;
}

export function Records<T extends PageMetadata>({ page, label, busy, children }: {
  page: { data?: T; error?: string; go: (offset?: number) => void };
  label: string;
  busy: boolean;
  children: (data: T) => ReactNode;
}) {
  const { data, error, go } = page;
  if (error) return <div role="alert" className="my-4 text-sm">
    {error} <button className={secondary} disabled={busy} onClick={() => go()}>Retry {label}</button>
  </div>;
  if (!data) return <p role="status" className="py-5 text-sm">Loading {label}...</p>;
  const { limit, offset, has_more } = data;
  const capped = offset + limit > MAX_ADMIN_OFFSET;
  return <>
    {children(data)}
    {(offset > 0 || has_more) && <nav aria-label={label + " pages"}
      className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t pt-3 text-xs">
      <button className={secondary} aria-label={"Previous " + label} disabled={busy || !offset}
        onClick={() => go(offset - limit)}>Previous</button>
      <span>Page {offset / limit + 1}</span>
      <button className={secondary} aria-label={"Next " + label} disabled={busy || !has_more || capped}
        onClick={() => go(offset + limit)}>Next</button>
      {capped && has_more && <span>Page limit reached.</span>}
    </nav>}
  </>;
}
