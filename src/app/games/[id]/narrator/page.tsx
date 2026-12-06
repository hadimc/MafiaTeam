import { loadNarratorGame } from "@/lib/narrator";
import { NarratorFlow } from "@/components/narrator/NarratorFlow";

export const dynamic = "force-dynamic";

export default async function NarratorPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { game } = await loadNarratorGame(id);
  return <NarratorFlow game={game as never} />;
}
