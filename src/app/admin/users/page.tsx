import { supabaseAdmin } from "@/lib/supabase/server";
import { setRole } from "../actions";

export default async function Users() {
  const { data } = await supabaseAdmin().from("profiles").select("*").order("created_at", { ascending: false });
  return (
    <div>
      <h1 className="mb-5 font-display text-3xl font-extrabold tracking-tight">Users</h1>
      <table className="w-full text-sm">
        <thead><tr className="border-b border-ink text-left"><th className="py-2">Name</th><th>Email</th><th>Joined</th><th>Role</th></tr></thead>
        <tbody>
          {data?.map((u) => (
            <tr key={u.id} className="border-b border-line">
              <td className="py-3">{u.full_name || "No name"}</td><td>{u.email}</td><td>{new Date(u.created_at).toLocaleDateString("en-GB")}</td>
              <td><form action={setRole} className="flex gap-2"><input type="hidden" name="userId" value={u.id} />
                <select name="role" defaultValue={u.role} aria-label={`Role for ${u.email}`} className="border border-line bg-surface px-2 py-1"><option value="customer">Customer</option><option value="admin">Administrator</option></select>
                <button className="border border-ink px-3 py-1 font-semibold hover:bg-signal-tint">Save</button></form></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
