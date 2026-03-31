import Link from "next/link";

export default function DetailIndexPage() {
  return (
    <div className="space-y-5">
      <header className="space-y-1.5">
        <h1 className="font-display text-2xl font-bold tracking-tight gradient-neon-text">
          地点详情
        </h1>
        <p className="text-sm text-muted-foreground">
          这里通常会进入某个 POI 的详情页。
        </p>
      </header>

      <section className="glass-card rounded-2xl p-4 text-sm text-foreground/90">
        先去{" "}
        <Link className="font-medium text-primary underline-offset-4 hover:underline" href="/go">
          出发
        </Link>{" "}
        获取推荐，再进入具体地点详情。
      </section>
    </div>
  );
}
