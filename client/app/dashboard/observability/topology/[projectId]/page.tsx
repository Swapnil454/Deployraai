import { Network } from 'lucide-react';
import { TopologyMap } from '@/components/observability/TopologyMap';

export default async function TopologyPage({
  params,
}: {
  params: Promise<{ projectId: string }>;
}) {
  const { projectId } = await params;

  return (
    <div className="flex-1 flex flex-col min-h-screen bg-black p-4 sm:p-6 space-y-5">
      <header className="flex items-start justify-between gap-4 border-b border-zinc-800/80 pb-4">
        <div>
          <span className="text-[11px] font-semibold uppercase tracking-[0.2em] text-zinc-400">
            Distributed Architecture
          </span>
          <h1 className="text-2xl font-bold tracking-tight text-white flex items-center gap-3 mt-1">
            <span className="w-9 h-9 rounded-lg bg-[#18181b] border border-zinc-700/80 flex items-center justify-center shrink-0">
              <Network className="w-4 h-4 text-zinc-100" />
            </span>
            Service Topology
          </h1>
          <p className="text-sm text-zinc-400 mt-1">
            Real-time architecture map computed directly from deduplicated OpenTelemetry spans, config, and hidden dependencies
          </p>
        </div>
      </header>

      <div className="flex-1 flex flex-col min-h-[760px]">
        <TopologyMap projectId={projectId} />
      </div>
    </div>
  );
}
