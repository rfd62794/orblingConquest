
"use client";

import { create } from 'zustand';
import type { PlayerOrblingStats as ContextPlayerOrblingStats, LevelUpResult as ContextLevelUpResult } from "@/contexts/GameDataContext";

// --- Type Definitions ---
interface OrblingStats {
  hp: number; maxHp: number; mp: number; maxMp: number;
  atk: number; def: number; matk: number; mdef: number; spd: number;
}

export interface Orbling extends OrblingStats {
  id: number;
  name: string;
  role: string;
  isPlayer: boolean;
  currentHp: number;
  currentMp: number;
  level: number;
}

export interface LevelUpResult extends ContextLevelUpResult {}

export interface BattleOutcome {
  totalXpAwarded: number;
  totalRpAwarded: number;
  individualResults: LevelUpResult[];
}

// --- Zustand Store Definition ---
interface BattleState {
  playerParty: Orbling[];
  enemyParty: Orbling[];
  battleLog: string[];
  turnQueue: Orbling[];
  currentTurnIndex: number;
  currentActorId: number | null;
  roundCount: number;
  gameOver: "player_win" | "enemy_win" | null;
  battleOutcome: BattleOutcome | null;
  activePlayerOrbling: Orbling | null;
  selectedTarget: Orbling | null;
  isTargeting: boolean;
  showActionButtons: boolean;
  isAutoBattleEnabled: boolean;
  isProcessingTurn: boolean;
}

interface BattleActions {
  setPlayerParty: (party: Orbling[]) => void;
  setEnemyParty: (party: Orbling[]) => void;
  addLogMessage: (message: string) => void;
  clearBattleLog: () => void;
  setTurnQueue: (queue: Orbling[]) => void;
  setCurrentTurnIndex: (index: number) => void;
  setCurrentActorId: (actorId: number | null) => void;
  setRoundCount: (count: number) => void;
  setGameOver: (outcome: "player_win" | "enemy_win" | null) => void;
  setBattleOutcome: (outcome: BattleOutcome | null) => void;
  resetBattleState: () => void;
  updateOrblingHpInParty: (targetId: number, damage: number, isTargetPlayer: boolean) => boolean;
  setActivePlayerOrbling: (orbling: Orbling | null) => void;
  setSelectedTarget: (orbling: Orbling | null) => void;
  setIsTargeting: (targeting: boolean) => void;
  setShowActionButtons: (show: boolean) => void;
  setIsAutoBattleEnabled: (enabled: boolean) => void;
  setIsProcessingTurn: (processing: boolean) => void;
  initializeBattleParties: (playerParty: Orbling[], enemyParty: Orbling[]) => void;
}

// Combine State and Actions into a single type for the store
export interface FullBattleStore extends BattleState, BattleActions {}

const initialBattleState: BattleState = {
  playerParty: [],
  enemyParty: [],
  battleLog: ["Battle initializing..."],
  turnQueue: [],
  currentTurnIndex: -1,
  currentActorId: null,
  roundCount: 0,
  gameOver: null,
  battleOutcome: null,
  activePlayerOrbling: null,
  selectedTarget: null,
  isTargeting: false,
  showActionButtons: false,
  isAutoBattleEnabled: false,
  isProcessingTurn: false,
};

console.log('[BattleStateService.ts] File evaluated at:', new Date().toLocaleTimeString());

export const useBattleStateStore = create<FullBattleStore>((set, get) => ({
  ...initialBattleState,
  // Action implementations:
  setPlayerParty: (party) => set({ playerParty: party }),
  setEnemyParty: (party) => set({ enemyParty: party }),
  addLogMessage: (message) => {
    const currentLog = get().battleLog;
    if (currentLog.length > 0 && currentLog[0] === message) return;
    set((state) => ({ battleLog: [message, ...state.battleLog.slice(0, 49)] }));
  },
  clearBattleLog: () => set({ battleLog: [] }),
  setTurnQueue: (queue) => set({ turnQueue: queue }),
  setCurrentTurnIndex: (index) => set({ currentTurnIndex: index }),
  setCurrentActorId: (actorId) => set({ currentActorId: actorId }),
  setRoundCount: (count) => set({ roundCount: count }),
  setGameOver: (outcome) => set({ gameOver: outcome, currentActorId: null, isProcessingTurn: false }),
  setBattleOutcome: (outcome) => set({ battleOutcome: outcome }),
  setActivePlayerOrbling: (orbling) => set({ activePlayerOrbling: orbling }),
  setSelectedTarget: (orbling) => set({ selectedTarget: orbling }),
  setIsTargeting: (targeting) => set({ isTargeting: targeting }),
  setShowActionButtons: (show) => set({ showActionButtons: show }),
  setIsAutoBattleEnabled: (enabled) => set({ isAutoBattleEnabled: enabled }),
  setIsProcessingTurn: (processing) => {
    // console.log('[BattleStateService] setIsProcessingTurn called with:', processing);
    set({ isProcessingTurn: processing });
  },
  initializeBattleParties: (playerParty, enemyParty) => set({
    ...initialBattleState,
    playerParty,
    enemyParty,
    battleLog: ["Battle setup complete. Combatants are ready."],
  }),
  resetBattleState: () => {
    // console.log('[BattleStateService] resetBattleState called');
    set(initialBattleState);
  },
  updateOrblingHpInParty: (targetId: number, damage: number, isTargetPlayer: boolean) => {
    let targetDefeated = false;
    const partyKey = isTargetPlayer ? 'playerParty' : 'enemyParty';
    set((state) => {
      let targetDefeatedLog = "";
      const updatedParty = state[partyKey].map(o => {
        if (o.id === targetId) {
          const newHp = Math.max(0, o.currentHp - damage);
          if (newHp === 0 && o.currentHp > 0) {
            targetDefeatedLog = `${o.name} has been defeated!`;
            targetDefeated = true;
          }
          return { ...o, currentHp: newHp };
        }
        return o;
      });
      if (targetDefeatedLog) {
        return {
          [partyKey]: updatedParty,
          battleLog: [targetDefeatedLog, ...state.battleLog.slice(0,48)]
        };
      }
      return { [partyKey]: updatedParty };
    });
    return targetDefeated;
  },
}));

// Log to confirm the store object structure after creation
// console.log('[BattleStateService.ts] Store object after creation:', useBattleStateStore.getState());
// const sampleSetIsProcessingTurn = useBattleStateStore.getState().setIsProcessingTurn;
// console.log('[BattleStateService.ts] typeof sampleSetIsProcessingTurn from getState():', typeof sampleSetIsProcessingTurn);

// if (typeof sampleSetIsProcessingTurn !== 'function') {
//   console.error("[BattleStateService.ts] CRITICAL ERROR: setIsProcessingTurn is NOT a function on the store after creation!");
// }
