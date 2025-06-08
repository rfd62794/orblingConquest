
import type { Orbling, useBattleStateStore } from "@/services/BattleStateService";

export const getOrblingWithLatestStatsUtil = (
  orblingFromQueue: Orbling | undefined | null, // Allow null
  playerParty: Orbling[],
  enemyParty: Orbling[]
): Orbling | undefined => {
  if (!orblingFromQueue) return undefined;
  const sourceParty = orblingFromQueue.isPlayer ? playerParty : enemyParty;
  return sourceParty.find(o => o.id === orblingFromQueue.id);
};
