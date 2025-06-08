// src/services/BattleRewardService.ts

// This service is currently a placeholder.
// The primary logic for awarding battle rewards (XP, RP, handling level-ups)
// is orchestrated in `useBattleLogic.ts` which calls `awardBattleRewards` from `GameDataContext`.
// `GameDataContext` then uses `LevelProgressionService` which interacts with `OrblingDataService`.

// This file can be deleted if the current reward flow is deemed sufficient,
// or expanded if a more dedicated service is needed for complex reward calculations (e.g., item drops, gold).
// For now, it's being kept minimal/empty to reflect its unused status and avoid confusion.

export const BattleRewardService = {
  // Placeholder, actual logic is in useBattleLogic -> GameDataContext -> LevelProgressionService
};
