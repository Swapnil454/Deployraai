import { notFound } from "next/navigation";

const pages: Record<string, { title: string; description: string }> = { incidents: { title: "Incidents", description: "Track uptime events and keep your team informed." }, maintenance: { title: "Maintenance", description: "Plan scheduled maintenance windows without surprises." }, "team-members": { title: "Team members", description: "Manage teammates and notification access." }, integrations: { title: "Integrations & API", description: "Connect alerting and incident-management tools." } };

export default async function UptimeSectionPage({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params; const page = pages[section]; if (!page) notFound();
  return <main className="min-h-full bg-black px-6 py-7 text-zinc-100 lg:px-10"><div className="mx-auto w-full max-w-7xl"><header className="border-b border-zinc-800 pb-6"><p className="mb-1.5 text-[11px] font-medium uppercase tracking-[0.16em] text-zinc-400">Uptime Monitoring</p><h1 className="text-2xl font-semibold tracking-tight text-white">{page.title}</h1><p className="mt-2 text-[13.5px] text-zinc-400">{page.description}</p></header><section className="mt-6 flex min-h-64 flex-col items-center justify-center rounded-xl border border-zinc-700/75 bg-[#18181b] p-8 text-center shadow-sm"><h2 className="text-lg font-semibold text-white">{page.title} is ready when you are</h2><p className="mt-2 text-sm text-zinc-400">This area is part of your Uptime Cron Job workspace.</p></section></div></main>;
}
