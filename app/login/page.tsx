import { AuthForm } from "@/components/auth-form";

export default async function LoginPage({
  searchParams
}: {
  searchParams: Promise<{ next?: string | string[]; mode?: string }>;
}) {
  const { next, mode } = await searchParams;
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 px-4 py-8 sm:px-6">
      <section className="w-full space-y-6 rounded-card border border-campus-border bg-campus-card p-5 shadow-pop sm:p-6">
        <div className="space-y-2">
          <p className="text-sm font-semibold text-campus-brand">Welcome to DormLoot</p>
          <h1 className="text-3xl font-semibold tracking-tight">Log in or sign up</h1>
          <p className="text-sm leading-6 text-campus-muted">
            Use any .edu email to join. Pick Rose Hill or Lincoln Center when you post.
          </p>
        </div>

        <AuthForm initialMode={mode === "signup" ? "signup" : "login"} next={next} />
      </section>
    </main>
  );
}
