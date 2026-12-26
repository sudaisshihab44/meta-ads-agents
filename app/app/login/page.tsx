import { Suspense } from "react";
import { LoginForm } from "./LoginForm";

export default function LoginPage() {
  return (
    <div className="flex min-h-screen flex-col lg:flex-row">
      <section className="flex flex-col justify-between gap-8 bg-[var(--night)] p-6 text-white sm:p-10 lg:w-[55%] lg:p-14">
        <p className="text-lg font-bold">Control</p>
        <div>
          <h1 className="max-w-lg text-3xl font-bold leading-[1.08] sm:text-5xl">Meta ads, judged by profit</h1>
          <p className="mt-4 max-w-md text-[17px] text-[#d9d0ea]">See how much of each order is left to spend on winning the next one.</p>
        </div>
        <div aria-hidden className="-mr-6 flex h-16 gap-1 sm:-mr-10 lg:-mr-14 lg:h-44">
          <i className="w-[38%] rounded-l-lg bg-[#5b4690]" /><i className="w-[15%] bg-[#7d68b3]" /><i className="w-[9%] bg-[#a493d1]" /><i className="w-[6%] bg-[#d0c5ec]" /><i className="flex-1 bg-[var(--sun)]" />
        </div>
      </section>
      <main className="flex flex-1 items-center justify-center bg-white p-6 py-12">
        <div className="w-full max-w-sm">
          <h2 className="title mb-6">Sign in</h2>
          <Suspense fallback={null}><LoginForm /></Suspense>
        </div>
      </main>
    </div>
  );
}
