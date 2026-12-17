"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useAdmin } from "@/lib/admin-context";
import { formatDateTime, ui } from "@/lib/format";
import { ROLE_HELP, ROLE_LABEL, type BackOfficeRole, type Role } from "@/lib/roles";
import { supabaseBrowser as db } from "@/lib/supabase-browser";

type Person = { id: string; full_name: string | null; email: string | null; role: Role; created_at: string };
type Change = {
  id: string;
  user_email: string | null;
  old_role: Role;
  new_role: Role;
  changed_by_email: string | null;
  changed_at: string;
};

const ASSIGNABLE: Role[] = ["warehouse", "collections", "admin", "customer"];
const BACK_OFFICE: BackOfficeRole[] = ["admin", "warehouse", "collections"];

function confirmText(name: string, role: Role) {
  if (role === "admin") {
    return `Make ${name} an owner? Owners can see costs and profit, change prices, and decide who has access.`;
  }
  if (role === "customer") return `Remove ${name}'s back-office access? They will become an ordinary customer.`;
  return `Give ${name} the ${ROLE_LABEL[role]} role?`;
}

export default function AdminTeam() {
  const { userId } = useAdmin();
  const [team, setTeam] = useState<Person[]>([]);
  const [changes, setChanges] = useState<Change[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [email, setEmail] = useState("");
  const [role, setRole] = useState<Role>("warehouse");
  const [adding, setAdding] = useState(false);

  const load = useCallback(async () => {
    const [p, c] = await Promise.all([
      db
        .from("profiles")
        .select("id, full_name, email, role, created_at")
        .neq("role", "customer")
        .order("created_at"),
      db
        .from("role_changes")
        .select("id, user_email, old_role, new_role, changed_by_email, changed_at")
        .order("changed_at", { ascending: false })
        .limit(10),
    ]);
    const err = p.error ?? c.error;
    if (err) setError(err.message);
    setTeam((p.data ?? []) as Person[]);
    setChanges((c.data ?? []) as Change[]);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function changeRole(person: Person, next: Role) {
    const name = person.full_name || person.email || "this person";
    if (!window.confirm(confirmText(name, next))) return;
    setBusyId(person.id);
    setError(null);
    setNotice(null);
    const { error } = await db.rpc("set_user_role", { p_user_id: person.id, p_role: next });
    if (error) setError(error.message);
    else setNotice(`${name} is now: ${ROLE_LABEL[next]}.`);
    await load();
    setBusyId(null);
  }

  async function addByEmail(e: FormEvent) {
    e.preventDefault();
    const target = email.trim();
    if (!target) return;
    if (!window.confirm(confirmText(target, role))) return;
    setAdding(true);
    setError(null);
    setNotice(null);
    const { error } = await db.rpc("set_user_role_by_email", { p_email: target, p_role: role });
    if (error) {
      setError(error.message);
    } else {
      setNotice(`${target} is now: ${ROLE_LABEL[role]}.`);
      setEmail("");
    }
    await load();
    setAdding(false);
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-display text-3xl font-extrabold">Team</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted">
          Everyone who signs up starts as a customer. Give a role to the people who work in the back office. What each
          person can see and do is decided by the role, and enforced by the database.
        </p>
      </div>

      {error && <p className={ui.errorBox}>{error}</p>}
      {notice && (
        <p className={ui.okBox} role="status">
          {notice}
        </p>
      )}

      <section>
        <h2 className="font-display text-xl font-bold">What each role can do</h2>
        <dl className="mt-2 border-t-2 border-ink">
          {BACK_OFFICE.map((r) => (
            <div key={r} className="grid gap-1 border-b border-line py-3 sm:grid-cols-[9rem_1fr] sm:gap-4">
              <dt className="font-semibold">{ROLE_LABEL[r]}</dt>
              <dd className="text-[15px]">{ROLE_HELP[r]}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section>
        <h2 className="font-display text-xl font-bold">Give someone a role</h2>
        <p className="mb-3 text-sm text-muted">
          They must have created an account on the shop first. Enter the email they signed up with.
        </p>
        <form onSubmit={addByEmail} className="grid max-w-2xl gap-3 border-t-2 border-ink bg-surface p-4 sm:grid-cols-[1fr_12rem_auto] sm:items-end">
          <div>
            <label htmlFor="team-email" className={ui.label}>
              Their email
            </label>
            <input
              id="team-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className={ui.field}
            />
          </div>
          <div>
            <label htmlFor="team-role" className={ui.label}>
              Role
            </label>
            <select id="team-role" value={role} onChange={(e) => setRole(e.target.value as Role)} className={ui.field}>
              {ASSIGNABLE.filter((r) => r !== "customer").map((r) => (
                <option key={r} value={r}>
                  {ROLE_LABEL[r]}
                </option>
              ))}
            </select>
          </div>
          <button disabled={adding} className={ui.btn}>
            {adding ? "Saving..." : "Give access"}
          </button>
        </form>
      </section>

      <section>
        <h2 className="font-display text-xl font-bold">The team</h2>
        {loading ? (
          <p className="mt-2 text-sm text-muted">Loading the team...</p>
        ) : team.length === 0 ? (
          <p className="mt-2 border-t-2 border-ink pt-3 text-sm">Nobody has a back-office role yet.</p>
        ) : (
          <div className="mt-2 overflow-x-auto">
            <table className="ledger min-w-xl">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Role</th>
                </tr>
              </thead>
              <tbody>
                {team.map((p) => (
                  <tr key={p.id}>
                    <td>{p.full_name || "No name given"}</td>
                    <td>{p.email}</td>
                    <td>
                      {p.id === userId ? (
                        <span className="font-semibold">{ROLE_LABEL[p.role]} (you)</span>
                      ) : (
                        <>
                          <label htmlFor={`role-${p.id}`} className="sr-only">
                            Role for {p.full_name || p.email}
                          </label>
                          <select
                            id={`role-${p.id}`}
                            value={p.role}
                            disabled={busyId === p.id}
                            onChange={(e) => changeRole(p, e.target.value as Role)}
                            className={`${ui.field} max-w-56`}
                          >
                            {ASSIGNABLE.map((r) => (
                              <option key={r} value={r}>
                                {ROLE_LABEL[r]}
                              </option>
                            ))}
                          </select>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="mt-2 text-sm text-muted">You can&apos;t change your own role, so the shop always has an owner.</p>
      </section>

      <section>
        <h2 className="font-display text-xl font-bold">Recent changes</h2>
        {changes.length === 0 ? (
          <p className="mt-2 border-t-2 border-ink pt-3 text-sm">No roles have been changed yet.</p>
        ) : (
          <div className="mt-2 overflow-x-auto">
            <table className="ledger min-w-xl">
              <thead>
                <tr>
                  <th>When</th>
                  <th>Person</th>
                  <th>Change</th>
                  <th>Done by</th>
                </tr>
              </thead>
              <tbody>
                {changes.map((c) => (
                  <tr key={c.id}>
                    <td className="whitespace-nowrap text-muted">{formatDateTime(c.changed_at)}</td>
                    <td>{c.user_email}</td>
                    <td>
                      {ROLE_LABEL[c.old_role]} to {ROLE_LABEL[c.new_role]}
                    </td>
                    <td className="text-muted">{c.changed_by_email}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
