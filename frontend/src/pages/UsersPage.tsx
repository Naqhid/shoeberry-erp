import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import { Pencil, Plus, Save, Search, Trash2 } from "lucide-react";
import { authFetch } from "../auth/AuthContext";
import { useToast } from "../components/ToastProvider";

type Role = { id: number; roleName: string; description?: string; isAdmin: boolean; canApprove: boolean; status: string };
type User = { id: number; username: string; employeeName: string; email?: string; roleId?: number; roleName: string; department?: string; status: string; lastLoginAt?: string };
type FormState = { username: string; password: string; employeeName: string; email: string; roleId: string; department: string; status: string };

const control = "w-full rounded-lg border border-[#cfd9e5] bg-white px-3 py-2.5 text-[12px] text-[#243447] outline-none transition placeholder:text-[#9aa7b5] focus:border-[#527da4] focus:ring-2 focus:ring-blue-50";
const emptyForm: FormState = { username: "", password: "", employeeName: "", email: "", roleId: "", department: "", status: "Active" };

export default function UsersPage() {
  const toast = useToast();
  const [roles, setRoles] = useState<Role[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<User | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);

  const loadRoles = useCallback(() => {
    authFetch("/api/users/roles").then(r => (r.ok ? r.json() : [])).then(setRoles).catch(() => setRoles([]));
  }, []);

  const loadUsers = useCallback(() => {
    setLoading(true);
    authFetch(`/api/users?search=${encodeURIComponent(search)}`)
      .then(r => (r.ok ? r.json() : Promise.reject(new Error("Could not load users (admin only)."))))
      .then((d: User[]) => setUsers(Array.isArray(d) ? d : []))
      .catch((e: Error) => { setUsers([]); toast(e.message, "error"); })
      .finally(() => setLoading(false));
  }, [search, toast]);

  useEffect(() => { loadRoles(); }, [loadRoles]);
  useEffect(() => { loadUsers(); }, [loadUsers]);

  const reset = () => { setEditing(null); setForm(emptyForm); };

  const edit = (u: User) => {
    setEditing(u);
    setForm({ username: u.username, password: "", employeeName: u.employeeName, email: u.email || "", roleId: String(u.roleId || ""), department: u.department || "", status: u.status });
  };

  async function save(e: FormEvent) {
    e.preventDefault();
    try {
      const isEdit = Boolean(editing);
      const body: Record<string, unknown> = {
        username: form.username, employeeName: form.employeeName, email: form.email,
        roleId: Number(form.roleId) || undefined, department: form.department, status: form.status,
      };
      if (!isEdit) { body.password = form.password; }
      else if (form.password) body.password = form.password;

      const r = await authFetch(isEdit ? `/api/users/${editing!.id}` : "/api/users", {
        method: isEdit ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || `Save failed (${r.status})`);
      toast(`User ${isEdit ? "updated" : "created"} successfully.`);
      reset();
      loadUsers();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not save user.", "error");
    }
  }

  async function remove(u: User) {
    if (!window.confirm(`Delete user "${u.username}"?`)) return;
    try {
      const r = await authFetch(`/api/users/${u.id}`, { method: "DELETE" });
      if (!r.ok && r.status !== 204) throw new Error((await r.json().catch(() => ({}))).error || "Delete failed");
      toast("User deleted.");
      loadUsers();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not delete user.", "error");
    }
  }

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(330px,0.9fr)_minmax(460px,1.1fr)]">
      {/* Editor */}
      <section className="rounded-xl border border-[#d7e1ec] bg-white p-4 md:p-5">
        <div className="flex items-start justify-between">
          <div>
            <div className="text-[9px] font-bold uppercase tracking-[.16em] text-[#6d8cac]">User account</div>
            <h3 className="mt-1 text-[15px] font-bold text-[#142b45]">{editing ? `Edit ${editing.username}` : "Create user"}</h3>
          </div>
          <span className="rounded-full bg-[#eef4f9] px-2.5 py-1 text-[10px] font-semibold text-[#527da4]">{editing ? "Edit" : "New"}</span>
        </div>
        <form onSubmit={save} className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label><span className="mb-1.5 block text-[11px] font-semibold text-[#34465a]">Username</span><input className={control} value={form.username} onChange={e => setForm(p => ({ ...p, username: e.target.value }))} placeholder="login name" required /></label>
          <label><span className="mb-1.5 block text-[11px] font-semibold text-[#34465a]">{editing ? "New password (optional)" : "Password"}</span><input type="password" className={control} value={form.password} onChange={e => setForm(p => ({ ...p, password: e.target.value }))} placeholder={editing ? "leave blank to keep" : "set a password"} required={!editing} /></label>
          <label><span className="mb-1.5 block text-[11px] font-semibold text-[#34465a]">Employee name</span><input className={control} value={form.employeeName} onChange={e => setForm(p => ({ ...p, employeeName: e.target.value }))} required /></label>
          <label><span className="mb-1.5 block text-[11px] font-semibold text-[#34465a]">Email</span><input type="email" className={control} value={form.email} onChange={e => setForm(p => ({ ...p, email: e.target.value }))} /></label>
          <label><span className="mb-1.5 block text-[11px] font-semibold text-[#34465a]">Role</span><select className={control} value={form.roleId} onChange={e => setForm(p => ({ ...p, roleId: e.target.value }))} required><option value="">Select role</option>{roles.map(r => <option key={r.id} value={r.id}>{r.roleName}</option>)}</select></label>
          <label><span className="mb-1.5 block text-[11px] font-semibold text-[#34465a]">Department</span><input className={control} value={form.department} onChange={e => setForm(p => ({ ...p, department: e.target.value }))} /></label>
          <label><span className="mb-1.5 block text-[11px] font-semibold text-[#34465a]">Status</span><select className={control} value={form.status} onChange={e => setForm(p => ({ ...p, status: e.target.value }))}><option>Active</option><option>Inactive</option></select></label>
          <div className="sm:col-span-2 mt-1 flex gap-2">
            <button type="submit" className="rounded-lg bg-[#142b45] px-4 py-2.5 text-[11px] font-bold text-white hover:bg-[#203e5d]"><Save size={14} className="mr-1.5 inline" />{editing ? "Update user" : "Create user"}</button>
            <button type="button" onClick={reset} className="rounded-lg border border-[#d7e1ec] px-4 py-2.5 text-[11px] font-semibold text-[#34465a] hover:bg-slate-50"><Plus size={14} className="mr-1.5 inline" />New</button>
          </div>
        </form>
      </section>

      {/* List */}
      <section className="rounded-xl border border-[#d7e1ec] bg-white p-4 md:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-[15px] font-bold text-[#142b45]">User accounts</h3>
            <p className="mt-1 text-[11px] text-[#718096]">Manage login access and roles. Roles control who can approve requests.</p>
          </div>
          <span className="rounded-full bg-slate-100 px-3 py-1.5 text-[10px] font-semibold text-[#526477]">{users.length} users</span>
        </div>
        <label className="mt-4 flex items-center gap-2 rounded-lg border border-[#d7e1ec] px-3"><Search size={14} className="text-[#718096]" /><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search users..." className="w-full py-2.5 text-xs outline-none" /></label>
        <div className="mt-3 overflow-x-auto rounded-lg border border-[#e1e8ef]">
          <table className="w-full min-w-[640px] text-left text-xs">
            <thead className="bg-[#f7f9fc] text-[10px] uppercase tracking-wide text-[#718096]"><tr><th className="px-3 py-3">Username</th><th className="px-3 py-3">Employee</th><th className="px-3 py-3">Role</th><th className="px-3 py-3">Status</th><th className="px-3 py-3 text-right">Actions</th></tr></thead>
            <tbody>
              {loading ? <tr><td colSpan={5} className="p-8 text-center text-[#718096]">Loading users…</td></tr>
              : users.length === 0 ? <tr><td colSpan={5} className="p-8 text-center text-[#718096]">No users found.</td></tr>
              : users.map(u => <tr key={u.id} className="border-t border-[#edf1f5] hover:bg-[#fbfdff]">
                  <td className="px-3 py-3 font-semibold text-[#243447]">{u.username}</td>
                  <td className="px-3 py-3 text-[#34465a]">{u.employeeName}<div className="text-[10px] text-[#8795a5]">{u.department || "—"}</div></td>
                  <td className="px-3 py-3 text-[#34465a]">{u.roleName}</td>
                  <td className="px-3 py-3"><span className={`rounded-full px-2 py-1 text-[10px] font-semibold ${u.status === "Active" ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"}`}>{u.status}</span></td>
                  <td className="px-3 py-2 text-right"><button title="Edit" onClick={() => edit(u)} className="mr-1 rounded-md border border-[#d7e1ec] p-1.5 text-[#527da4] hover:bg-blue-50"><Pencil size={13} /></button><button title="Delete" onClick={() => void remove(u)} className="rounded-md border border-[#d7e1ec] p-1.5 text-[#718096] hover:bg-rose-50 hover:text-rose-600"><Trash2 size={13} /></button></td>
                </tr>)}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
