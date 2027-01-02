import { Suspense } from "react";
import { LoginForm } from "./LoginForm";

export default function LoginPage() {
  return (
    <div className="flex min-h-screen flex-col bg-white lg:flex-row">
      <section className="flex flex-col justify-between gap-8 login-side p-6 sm:p-10 lg:w-[55%] lg:p-14">
        <p className="title !text-[24px]">Control</p>
        <div>
          <h1 className="headline max-w-xl !text-[40px] sm:!text-[64px]">Meta ads, judged by profit</h1>
          <p className="mt-4 max-w-md text-[17px] text-[#3a3148]">See how much of each order is left to spend on winning the next one.</p>
        </div>
        <div aria-hidden className="login-order">
          <div className="strip h-20 lg:h-40"><i className="w-[38%] bg-[#1d1230]" /><i className="w-[15%] bg-[#4b3780]" /><i className="w-[15%] bg-[#7d68b3]" /><i className="flex-1 bg-[var(--sun)]" /></div>
          <span className="note-flat" data-tone="pink" style={{ left: "6%", "--at": 4 } as React.CSSProperties}>goods</span>
          <span className="note-flat" data-tone="blue" style={{ left: "38%", "--at": 5 } as React.CSSProperties}>delivery</span>
          <span className="note-flat" data-tone="mint" style={{ left: "69%", "--at": 6 } as React.CSSProperties}>left for ads</span>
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
