"use client";

import { useEffect, useState } from "react";
import { action, field, secondary } from "./management";

type Source = { id: string; name: string; owned: boolean };

function useSources() {
  const [items, setItems] = useState<Source[]>([]);
  const [status, setStatus] = useState("Loading sources…");
  const [revision, refresh] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch("/api/sources", { cache: "no-store", signal: controller.signal });
        if (!response.ok) throw new Error();
        const rows = await response.json();
        if (!Array.isArray(rows)) throw new Error();
        if (!controller.signal.aborted) {
          setItems(rows);
          setStatus("");
        }
      } catch {
        if (!controller.signal.aborted) setStatus("External sources unavailable.");
      }
    }
    void load();
    return () => controller.abort();
  }, [revision]);
  return { items, status, reload: () => refresh(x => x + 1) };
}

export function SourcePicker({ value, change, disabled }: {
  value: string; change: (id: string) => void; disabled: boolean;
}) {
  const { items, status } = useSources();
  return <label className="block text-sm font-medium">Business database
    <select className={field + " mt-1"} disabled={disabled} value={value}
      onChange={e => change(e.target.value)}>
      <option value="">Default PostgreSQL</option>
      {items.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
    </select>
    {status && <span className="text-xs text-muted-foreground">{status}</span>}
  </label>;
}

export function BusinessSources({ changed }: { changed: () => void }) {
  const [open, setOpen] = useState(false);
  return <details className="editorial-card p-5" onToggle={e => setOpen(e.currentTarget.open)}>
    <summary className="cursor-pointer font-semibold">Manage business databases</summary>
    {open && <SourceForm changed={changed} />}
  </details>;
}

function SourceForm({ changed }: { changed: () => void }) {
  const { items, status, reload } = useSources();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [id, setId] = useState("");
  const [engine, setEngine] = useState("postgresql");
  const selected = items.find(row => row.id === id && row.owned);

  async function send(form: HTMLFormElement, mode: string) {
    if (busy) return;
    const remove = mode === "disable";
    if (remove && (!selected || !window.confirm("Disable this source and erase its credentials?"))) return;
    const { name, tables, port, ...values } = Object.fromEntries(new FormData(form));
    const test = mode === "test";
    setBusy(true);
    setNotice("");
    try {
      const response = await fetch("/api/sources" + (test ? "?test" : selected ? "?id=" + selected.id : ""), {
        method: remove ? "DELETE" : test || !selected ? "POST" : "PUT",
        headers: { "Content-Type": "application/json" },
        body: remove ? undefined : JSON.stringify({
          name, config: { ...values, port: Number(port), tables: String(tables).split(",").map(s => s.trim()) },
        }),
      });
      if (!response.ok) throw new Error();
      setNotice(test ? "Connection and tables verified." : remove ? "Source disabled." : "Source saved.");
      if (!test) {
        form.reset();
        setId("");
        setEngine("postgresql");
        reload();
        changed();
      }
    } catch {
      setNotice("Request failed. Check the approved destination, reader permissions and table names.");
    } finally {
      const password = form.elements.namedItem("password");
      if (password instanceof HTMLInputElement) password.value = "";
      setBusy(false);
    }
  }

  return <>
    <p className="my-3 text-sm">Each grant covers all listed tables. Use a separate name for a different scope.
      To rotate a password, re-enter the same connection details. {status}</p>
    <select aria-label="Source to manage" className={field} value={id} disabled={busy}
      onChange={e => { setId(e.target.value); setNotice(""); }}>
      <option value="">Register a database</option>
      {items.filter(row => row.owned).map(row => <option key={row.id} value={row.id}>{row.name}</option>)}
    </select>
    <form key={id} autoComplete="off" onSubmit={e => {
      e.preventDefault();
      const button = (e.nativeEvent as SubmitEvent).submitter;
      void send(e.currentTarget, button?.getAttribute("value") ?? "test");
    }}>
      <fieldset disabled={busy} className="mt-4 grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
        <label>Name<input name="name" className={field} required maxLength={64}
          readOnly={!!selected} defaultValue={selected?.name} /></label>
        <label>Engine<select className={field} name="engine" value={engine}
          onChange={e => setEngine(e.target.value)}>
          <option value="postgresql">PostgreSQL</option><option value="mysql">MySQL</option>
        </select></label>
        <label>Approved IPv4<input name="host" required className={field} /></label>
        <label>Port<input key={engine} name="port" type="number" min={1} max={65535} required
          className={field} defaultValue={engine === "mysql" ? 3306 : 5432} /></label>
        <label>Database<input name="database" required className={field} /></label>
        <label>Reader username<input name="username" required className={field} /></label>
        <label>Password<input name="password" type="password" autoComplete="new-password" required className={field} /></label>
        <label>Tables, comma separated<input name="tables" required className={field} /></label>
        <button className={secondary} value="test">Test connection</button>
        <button className={action} value="save">{selected ? "Rotate password" : "Register source"}</button>
        {selected && <button className={secondary} value="disable" formNoValidate>Disable source</button>}
      </fieldset>
    </form>
    <p aria-live="polite" className="mt-2 text-sm">{busy ? "Checking…" : notice}</p>
  </>;
}
