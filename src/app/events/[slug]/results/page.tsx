import { requireActiveGroup } from "@/lib/auth";
import { getFinishedEventRecap, isNarrator } from "@/lib/queries";
import { notFound } from "next/navigation";
import { EventResults } from "@/components/screens/EventResults";
import { standaloneReport } from "@/lib/aiReport";
import { gameReportInput, loadAiSettings } from "@/server/aiJudge";

export const dynamic = "force-dynamic";

/** A pending AI request this old is treated as lost (e.g. the server restarted mid-call). */
const AI_STALE_MS = 5 * 60_000;

function aiStale(status: string | null, requestedAt: Date | null) {
  return status === "pending" && (!requestedAt || Date.now() - requestedAt.getTime() > AI_STALE_MS);
}

export default async function EventResultsPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { user, groupId } = await requireActiveGroup();
  const event = await getFinishedEventRecap(groupId, slug);
  const game = event?.games[0];
  if (!event || event.status !== "finished" || !game?.winningFaction) notFound();
  const canManage = user.isGroupAdmin || isNarrator(user, event);
  const ai = canManage ? await loadAiSettings(groupId) : null;

  return (
    <EventResults
      event={JSON.parse(
        JSON.stringify({
          slug: event.slug,
          title: event.title,
          titleEn: event.titleEn,
          scenario: event.scenario,
        }),
      )}
      game={JSON.parse(
        JSON.stringify({
          currentDay: game.currentDay,
          winningFaction: game.winningFaction,
          startedAt: game.startedAt,
          finishedAt: game.finishedAt,
          players: game.players.map((player) => ({
            id: player.id,
            userId: player.userId,
            seatNumber: player.seatNumber,
            roleKey: player.roleKey,
            roleName: player.roleName,
            roleNameEn: player.roleNameEn,
            faction: player.faction,
            alive: player.alive,
            eliminationReason: player.eliminationReason,
            user: {
              displayName: player.user.displayName,
              displayNameEn: player.user.displayNameEn,
            },
          })),
          actions: game.actions.map((action) => ({
            actionType: action.actionType,
            dayNumber: action.dayNumber,
            phase: action.phase,
            targetPlayerId: action.targetPlayerId,
            actorPlayerId: action.actorPlayerId,
            metadata: action.metadata,
            messageEn: action.messageEn,
            message: action.message,
          })),
        }),
      )}
      ai={{
        gameId: game.id,
        status: aiStale(game.aiStatus, game.aiRequestedAt) ? "stale" : game.aiStatus,
        playerId: game.aiPlayerId,
        reason: game.aiReason,
        reasonFa: game.aiReasonFa,
        model: game.aiModel,
        error: canManage ? game.aiError : null,
      }}
      manage={
        canManage
            ? {
              configured: Boolean(ai?.baseUrl && ai.model),
              canAsk: user.isGroupAdmin,
              report: standaloneReport(gameReportInput({ ...game, event })),
            }
          : null
      }
    />
  );
}
