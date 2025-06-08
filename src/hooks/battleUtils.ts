
import type { Orbling, BattleStateReturnType } from "./battleState";

export const addLogMessageUtil = (
  message: string,
  setBattleLog: BattleStateReturnType['setBattleLog']
) => {
  setBattleLog(prev => [message, ...prev.slice(0, 49)]);
};

export const getOrblingWithLatestStatsUtil = (
  orblingFromQueue: Orbling | undefined,
  playerParty: BattleStateReturnType['playerParty'],
  enemyParty: BattleStateReturnType['enemyParty']
): Orbling | undefined => {
  if (!orblingFromQueue) return undefined;
  const sourceParty = orblingFromQueue.isPlayer ? playerParty : enemyParty;
  return sourceParty.find(o => o.id === orblingFromQueue.id);
};

export const updateOrblingHPInPartyUtil = (
  targetId: number,
  damage: number,
  isTargetPlayer: boolean,
  setPlayerParty: BattleStateReturnType['setPlayerParty'],
  setEnemyParty: BattleStateReturnType['setEnemyParty'],
  setBattleLog: BattleStateReturnType['setBattleLog'] // For logging defeat
) => {
  const partyUpdater = isTargetPlayer ? setPlayerParty : setEnemyParty;
  partyUpdater(prevParty => prevParty.map(o => {
    if (o.id === targetId) {
      const newHp = Math.max(0, o.currentHp - damage);
      if (newHp === 0 && o.currentHp > 0) {
         addLogMessageUtil(`${o.name} has been defeated!`, setBattleLog);
      }
      return { ...o, currentHp: newHp };
    }
    return o;
  }));
};
