import Image from "next/image";
import type { Metadata } from "next";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const { next } = await searchParams;

  return (
    <main className="app-canvas flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-sm rounded-[14px] border border-mr-line bg-white p-8 shadow-card">
        <Image
          src="/logo.png"
          alt="Mandarin Roots"
          width={218}
          height={40}
          priority
          className="mb-8 h-10 w-auto"
        />
        <p className="micro-label">Operations platform</p>
        <h1 className="mt-1 text-[30px] font-extrabold leading-none tracking-[-0.03em]">Sign in</h1>
        <p className="mt-2 text-sm text-mr-body">For the Mandarin Roots team.</p>
        <div className="mt-6">
          <LoginForm next={next} />
        </div>
      </div>
    </main>
  );
}
