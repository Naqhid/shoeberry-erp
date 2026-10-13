import { useState } from "react";
import type { FormEvent } from "react";
import { Lock, LogIn, User } from "lucide-react";
import { useAuth } from "../auth/AuthContext";
import { useToast } from "../components/ToastProvider";

const control = "w-full rounded-lg border border-[#cfd9e5] bg-white px-10 py-2.5 text-[13px] text-[#243447] outline-none transition placeholder:text-[#9aa7b5] focus:border-[#527da4] focus:ring-2 focus:ring-blue-50";

export default function LoginPage() {
  const { login } = useAuth();
  const toast = useToast();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await login(username.trim(), password);
      toast("Signed in successfully.");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Login failed.", "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#f4f7fa] px-4 py-10">
      <div className="w-full max-w-[400px]">
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="grid h-14 w-14 place-items-center rounded-2xl bg-[#e6b86b] text-2xl font-bold text-[#142b45]">T</div>
          <h1 className="mt-3 text-[20px] font-bold tracking-wide text-[#142b45]">TexNode PLM</h1>
          <p className="mt-0.5 text-[10px] tracking-[.16em] text-[#8795a5]">PRODUCT LIFECYCLE MANAGEMENT</p>
        </div>

        <div className="rounded-2xl border border-[#dce4ec] bg-white p-6 shadow-sm">
          <h2 className="text-[15px] font-bold text-[#142b45]">Sign in to your workspace</h2>
          <p className="mt-1 text-[11px] text-[#718096]">Use your assigned username and password.</p>

          <form onSubmit={submit} className="mt-5 space-y-4">
            <label className="block">
              <span className="mb-1.5 block text-[11px] font-semibold text-[#526274]">Username</span>
              <div className="relative">
                <User size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#8795a5]" />
                <input autoFocus value={username} onChange={e => setUsername(e.target.value)} className={control} placeholder="e.g. admin" required />
              </div>
            </label>
            <label className="block">
              <span className="mb-1.5 block text-[11px] font-semibold text-[#526274]">Password</span>
              <div className="relative">
                <Lock size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#8795a5]" />
                <input type="password" value={password} onChange={e => setPassword(e.target.value)} className={control} placeholder="••••••••" required />
              </div>
            </label>
            <button type="submit" disabled={busy} className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#142b45] px-4 py-2.5 text-[12px] font-bold text-white transition hover:bg-[#203e5d] disabled:cursor-not-allowed disabled:opacity-50">
              <LogIn size={15} /> {busy ? "Signing in…" : "Sign in"}
            </button>
          </form>
        </div>

        <p className="mt-6 text-center text-[10px] text-[#8a98a9]">TexNode PLM · Footwear · PED · Prototype</p>
      </div>
    </div>
  );
}
