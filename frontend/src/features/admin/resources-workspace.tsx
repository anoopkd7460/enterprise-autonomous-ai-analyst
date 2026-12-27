"use client";
import { BusinessSources } from "./business-sources";

import { useCallback, useState } from "react";
import {
  grantManagedResourceAccess, listManagedGrants, listManagedResources,
  listManagedUsers, revokeManagedResourceAccess,
} from "@/services/admin-service";
import type { ManagedResource, Pagination } from "@/types/admin";
import {
  action, field, heading, ManagementHeader, Records, secondary, useAdminChange, useAdminPage,
} from "./management";

const kinds = { source: "Database", sql_table: "SQL table", document: "Document", dataset: "Dataset" };

function AccessPanel({ resource, busy, change }: {
  resource: ManagedResource;
} & Pick<ReturnType<typeof useAdminChange>, "busy" | "change">) {
  const load = useCallback((page: Pagination) => listManagedGrants(resource.id, page), [resource.id]);
  const grants = useAdminPage(load);
  const accounts = useAdminPage(listManagedUsers);
  const [candidate, setCandidate] = useState("");
  const eligible = accounts.data?.users.filter(user =>
    user.is_active && user.id !== resource.owner_id &&
    !grants.data?.grants.some(grant => grant.user_id === user.id)
  ) ?? [];
  const target = eligible.find(user => user.id === candidate);
  const identity = resource.name + " (" + resource.id + ")";

  return <section className="editorial-card min-w-0 space-y-5 p-5 sm:p-6">
    <div>
      <p className="section-eyebrow">Manage access</p>
      <h2 className={heading + " mt-2 wrap-anywhere"}>{resource.name}</h2>
      <p className="mt-2 text-sm wrap-anywhere">Owner: {resource.owner_email}</p>
      <p className="mt-1 font-mono text-xs text-muted-foreground wrap-anywhere">{resource.id}</p>
    </div>
    <div className="rounded-2xl bg-muted p-4">
      <Records page={{ ...accounts, go: offset => { setCandidate(""); accounts.go(offset); } }} label="accounts" busy={busy}>{() => <>
        <label className="grid gap-2 text-sm font-semibold">Active account
          <select className={field} disabled={busy || !grants.data} value={target?.id ?? ""}
            onChange={event => setCandidate(event.target.value)}>
            <option value="">Choose an account</option>
            {eligible.map(user => <option key={user.id} value={user.id}>{user.email}</option>)}
          </select>
        </label>
        {!eligible.length && <p className="mt-2 text-sm">No eligible accounts on this page.</p>}
        <button className={action + " mt-3"} disabled={busy || !target || !grants.data}
          onClick={() => {
            if (!target || !grants.data) return;
            void change("Grant " + target.email + " access to " + identity + "?", async () => {
              await grantManagedResourceAccess(resource.id, target.id);
              return "Access confirmed for " + target.email + ".";
            });
          }}>Grant access</button>
      </>}</Records>
    </div>
    <h3 className="font-heading font-semibold">Current grants</h3>
    <Records page={{ ...grants, go: offset => { setCandidate(""); grants.go(offset); } }} label="grants" busy={busy}>{data =>
      data.grants.length === 0 ? <p className="text-sm">No grants on this page.</p> :
        <ul className="divide-y">{data.grants.map(grant =>
          <li className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm" key={grant.user_id}>
            <div className="wrap-anywhere">
              <p className="font-semibold">{grant.user_email}</p>
              <p className="text-xs text-muted-foreground capitalize">{grant.user_role} / {grant.user_is_active ? "Active" : "Inactive"}</p>
            </div>
            <button disabled={busy} className={secondary + " text-destructive"}
              aria-label={"Revoke access for " + grant.user_email}
              onClick={() => void change("Revoke access to " + identity + " for " + grant.user_email + "?", async () => {
                const result = await revokeManagedResourceAccess(resource.id, grant.user_id);
                return result.revoked ? "Grant revoked for " + grant.user_email + "." : "The grant was already absent.";
              })}>Revoke</button>
          </li>
        )}</ul>
    }</Records>
  </section>;
}

export function ResourcesWorkspace() {
  const page = useAdminPage(listManagedResources);
  const [id, setId] = useState("");
  const selected = page.data?.resources.find(resource => resource.id === id);
  const { change, busy, notice } = useAdminChange(() => page.go());

  return <main className="workspace-container grid grid-cols-1 gap-5 py-6">
    <ManagementHeader title="Control data access." busy={busy} notice={notice}>
      Review ownership and explicit grants. Administrators need ownership or a grant to read resource content.
    </ManagementHeader>
    <BusinessSources changed={() => page.go()} />
    <div className="grid min-w-0 items-start gap-5 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
      <section className="editorial-card min-w-0 p-5 sm:p-6">
        <h2 className={heading}>Resource directory</h2>
        <Records page={{ ...page, go: offset => { setId(""); page.go(offset); } }} label="resources" busy={busy}>
          {({ resources }) => resources.length === 0
            ? <p className="mt-4 text-sm">No resources on this page.</p>
            : <ul className="mt-4 space-y-2">{resources.map(resource =>
              <li key={resource.id}>
                <button aria-pressed={resource.id === id} disabled={busy}
                  onClick={() => {
                    setId(resource.id);
                    document.getElementById("access-panel")?.focus();
                  }}
                  className="w-full rounded-2xl border p-4 text-left hover:bg-muted aria-pressed:border-primary aria-pressed:bg-secondary">
                  <span className="flex flex-wrap justify-between gap-2 text-xs font-semibold text-primary">
                    <span>{kinds[resource.resource_type]}</span>
                    <span>{resource.grant_count} {resource.grant_count === 1 ? "grant" : "grants"}</span>
                  </span>
                  <span className="mt-2 block font-semibold wrap-anywhere">{resource.name}</span>
                  <span className="mt-1 block text-xs text-muted-foreground wrap-anywhere">Owner: {resource.owner_email}</span>
                  <span className="mt-1 block font-mono text-xs text-muted-foreground wrap-anywhere">{resource.id}</span>
                </button>
              </li>
            )}</ul>}
        </Records>
      </section>
      <div id="access-panel" tabIndex={-1} className="min-w-0 scroll-mt-24 rounded-2xl">
        {selected ? <AccessPanel key={selected.id} resource={selected} busy={busy} change={change} /> :
          <p className="editorial-card p-6 text-sm text-muted-foreground">
            {id && page.data ? "The selected resource is no longer on this page." : "Select a resource to review its grants."}
          </p>}
      </div>
    </div>
  </main>;
}
