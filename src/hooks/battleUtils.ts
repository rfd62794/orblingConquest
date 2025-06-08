
import type { Orbling, useBattleStateStore } from "@/services/BattleStateService";

// Type for the addLogMessage action from the Zustand store
type AddLogMessageAction = ReturnType<typeof useBattleStateStore>['addLogMessage'];
type UpdateOrblingHpAction = ReturnType<typeof useBattleStateStore>['updateOrblingHpInParty'];

export const addLogMessageUtil = (
  message: string,
  addLogMessage: AddLogMessageAction
) => {
  addLogMessage(message);
};

export const getOrblingWithLatestStatsUtil = (
  orblingFromQueue: Orbling | undefined | null, // Allow null
  playerParty: Orbling[],
  enemyParty: Orbling[]
): Orbling | undefined => {
  if (!orblingFromQueue) return undefined;
  const sourceParty = orblingFromQueue.isPlayer ? playerParty : enemyParty;
  return sourceParty.find(o => o.id === orblingFromQueue.id);
};

export const updateOrblingHPInPartyUtil = (
  targetId: number,
  damage: number,
  isTargetPlayer: boolean,
  updateOrblingHpInStore: UpdateOrblingHpAction,
  // addLogMessage: AddLogMessageAction // Defeat log is now handled within the Zustand action
) => {
  updateOrblingHpInStore(targetId, damage, isTargetPlayer);
};
