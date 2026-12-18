"use client";

import { useState, type FormEvent } from "react";
import { isAdminRole, isCreateUserInput, normalizeAdminEmail } from "@/lib/admin-validation";
import { createManagedUser, listManagedUsers, updateManagedUser } from "@/services/admin-service";
import type { ManagedUser, UpdateUserInput } from "@/types/admin";
import {
  action, field, heading, ManagementHeader, Records, secondary, useAdminChange, useAdminPage,
} from "./management";

function Roles() {
  return <>
    <option value="viewer">Viewer</option>
    <option value="analyst">Analyst</option>
    <option value="admin">Admin</option>
  </>;
}

export function UsersWorkspace({ currentUserId }: { currentUserId: string }) {
  const page = useAdminPage(listManagedUsers);
  const { change, busy, notice } = useAdminChange(() => page.go());
  const [invalid, setInvalid] = useState(false);

  function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    const input = {
      email: normalizeAdminEmail(String(values.get("email"))),
      password: values.get("password"),
      role: values.get("role"),
    };
    if (!isCreateUserInput(input)) {
      setInvalid(true);
      return;
    }
    setInvalid(false);
    void change("Create " + input.email + " as " + input.role + "?", async () => {
      await createManagedUser(input);
      form.reset();
      return "Account created for " + input.email + ".";
    });
  }

  function update(user: ManagedUser, input: UpdateUserInput) {
    if (user.id === currentUserId) return;
    const question = input.role
      ? "Change " + user.email + " from " + user.role + " to " + input.role + "?"
      : (input.is_active ? "Activate " : "Deactivate ") + user.email + "?";
    void change(question, async () => {
      await updateManagedUser(user.id, input);
      return "Account updated for " + user.email + ".";
    });
  }

  return <main className="workspace-container grid min-w-0 grid-cols-1 gap-5 py-6">
    <ManagementHeader title="Manage your team." busy={busy} notice={notice}>
      Create accounts and control which tools each person can use.
    </ManagementHeader>
    <section className="editorial-card p-5 sm:p-6">
      <h2 className={heading}>Create account</h2>
      <form method="post" onSubmit={create} noValidate className="mt-4 grid items-end gap-4 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_10rem_auto]">
        <label className="grid gap-2 text-sm font-semibold">Email address
          <input name="email" disabled={busy} type="email" autoComplete="off" required maxLength={254} className={field} />
        </label>
        <label className="grid gap-2 text-sm font-semibold">Password
          <input name="password" disabled={busy} type="password" autoComplete="new-password" required aria-describedby="password-help" className={field} />
        </label>
        <label className="grid gap-2 text-sm font-semibold">Initial role
          <select className={field} name="role" disabled={busy} defaultValue="viewer"><Roles /></select>
        </label>
        <button type="submit" className={action} disabled={busy || !page.data}>Create user</button>
      </form>
      <p id="password-help" className="mt-3 text-xs text-muted-foreground">Use 12 to 1,024 characters for the password.</p>
      {invalid && <p role="alert" className="mt-2 text-sm text-destructive">Enter a valid email, password and role.</p>}
    </section>
    <section className="editorial-card min-w-0 p-5 sm:p-6">
      <h2 className={heading}>Team directory</h2>
      <p className="my-3 text-sm text-muted-foreground">Your own role and status are protected.</p>
      <Records page={page} busy={busy} label="users">{({ users }) => users.length === 0
        ? <p>No accounts on this page.</p>
        : <div className="overflow-x-auto">
          <table className="w-full text-left text-sm" aria-label="Team directory">
            <thead className="bg-muted text-xs text-muted-foreground">
              <tr>{["Account", "Role", "Status", "Action"].map(label =>
                <th key={label} scope="col" className="p-3">{label}</th>)}</tr>
            </thead>
            <tbody>{users.map(user => {
              const self = user.id === currentUserId;
              const verb = user.is_active ? "Deactivate" : "Activate";
              return <tr key={user.id} className="border-b">
                <th scope="row" className="min-w-44 max-w-sm p-3 font-medium wrap-anywhere">
                  {user.email}{self && <span className="ml-2 text-xs text-primary">You</span>}
                </th>
                <td className="min-w-36 p-3">
                  <select aria-label={"Role for " + user.email} className={field} value={user.role}
                    disabled={busy || self} onChange={event => {
                      const role = event.target.value;
                      if (isAdminRole(role) && role !== user.role) update(user, { role });
                    }}><Roles /></select>
                </td>
                <td className="p-3"><span className={user.is_active ? "rounded-full bg-teal-50 px-3 py-1 text-teal-800" : "text-muted-foreground"}>
                  {user.is_active ? "Active" : "Inactive"}
                </span></td>
                <td className="p-3"><button disabled={busy || self} className={secondary}
                  aria-label={verb + " " + user.email} onClick={() => update(user, { is_active: !user.is_active })}>
                  {verb}
                </button></td>
              </tr>;
            })}</tbody>
          </table>
        </div>}
      </Records>
    </section>
  </main>;
}
