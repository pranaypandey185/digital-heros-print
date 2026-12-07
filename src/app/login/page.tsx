import AuthForm from "@/components/AuthForm";

export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  const safe = next && next.startsWith("/") && !next.startsWith("//") ? next : "/account";
  return (
    <div>
      <h1 className="mb-6 font-display text-3xl font-extrabold">Sign in</h1>
      <AuthForm mode="login" next={safe} />
    </div>
  );
}
