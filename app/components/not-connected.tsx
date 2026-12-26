export function NotConnected({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="panel p-8">
      <h1 className="title">{title}</h1>
      <p className="quiet mt-2 max-w-prose">{children}</p>
    </section>
  );
}
