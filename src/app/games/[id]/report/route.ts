import { getSessionUser } from "@/lib/auth";
import { standaloneReport } from "@/lib/aiReport";
import { getGameForNarrator } from "@/lib/queries";
import { gameReportInput } from "@/server/aiJudge";

/** The AI judge's prompt and game report as Markdown, for admins and the game's narrators. */
export async function GET(_request: Request, ctx: RouteContext<"/games/[id]/report">) {
  const { id } = await ctx.params;
  const user = await getSessionUser();
  const game = user ? await getGameForNarrator(id, user) : null;
  if (!game) return new Response("Not found", { status: 404 });
  return new Response(standaloneReport(gameReportInput(game)), {
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      "Content-Disposition": `inline; filename="mafia-game-${game.event.slug}.md"`,
      "Cache-Control": "no-store",
    },
  });
}
