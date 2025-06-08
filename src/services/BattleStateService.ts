
"use client";

import { create } from 'zustand';
import type { PlayerOrblingStats as ContextPlayerOrblingStats, LevelUpResult as ContextLevelUpResult } from "@/contexts/GameDataContext";

// --- Type Definitions (consistent with previous hooks and GameDataContext) ---
export interface OrblingStats {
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

// Consistent with GameDataContext's LevelUpResult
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
  currentTurnIndex: number; // Index in the current turnQueue
  currentActorId: number | null; // ID of the Orbling whose turn it is
  roundCount: number;
  gameOver: "player_win" | "enemy_win" | null;
  battleOutcome: BattleOutcome | null;
  activePlayerOrbling: Orbling | null; // Specific to player's manual turn
  selectedTarget: Orbling | null;
  isTargeting: boolean;
  showActionButtons: boolean;
  isAutoBattleEnabled: boolean;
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
  updateOrblingHpInParty: (targetId: number, damage: number, isTargetPlayer: boolean) => boolean; // Returns true if target defeated
  setActivePlayerOrbling: (orbling: Orbling | null) => void;
  setSelectedTarget: (orbling: Orbling | null) => void;
  setIsTargeting: (targeting: boolean) => void;
  setShowActionButtons: (show: boolean) => void;
  setIsAutoBattleEnabled: (enabled: boolean) => void;
  initializeBattleParties: (playerParty: Orbling[], enemyParty: Orbling[]) => void;
}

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
};

export const useBattleStateStore = create<BattleState & BattleActions>((set, get) => ({
  ...initialBattleState,
  setPlayerParty: (party) => set({ playerParty: party }),
  setEnemyParty: (party) => set({ enemyParty: party }),
  addLogMessage: (message) => {
    // Check if the last message is the same to prevent duplicates, common in rapid state changes.
    const currentLog = get().battleLog;
    if (currentLog[0] !== message) {
      set((state) => ({ battleLog: [message, ...state.battleLog.slice(0, 49)] }));
    }
  },
  clearBattleLog: () => set({ battleLog: [] }),
  setTurnQueue: (queue) => set({ turnQueue: queue }),
  setCurrentTurnIndex: (index) => set({ currentTurnIndex: index }),
  setCurrentActorId: (actorId) => set({ currentActorId: actorId }),
  setRoundCount: (count) => set({ roundCount: count }),
  setGameOver: (outcome) => set({ gameOver: outcome, currentActorId: null }), // Clear current actor on game over
  setBattleOutcome: (outcome) => set({ battleOutcome: outcome }),
  
  setActivePlayerOrbling: (orbling) => set({ activePlayerOrbling: orbling }),
  setSelectedTarget: (orbling) => set({ selectedTarget: orbling }),
  setIsTargeting: (targeting) => set({ isTargeting: targeting }),
  setShowActionButtons: (show) => set({ showActionButtons: show }),
  setIsAutoBattleEnabled: (enabled) => set({ isAutoBattleEnabled: enabled }),

  initializeBattleParties: (playerParty, enemyParty) => set({
    ...initialBattleState, // Reset most state to initial
    playerParty,
    enemyParty,
    battleLog: ["Battle setup complete. Combatants are ready."], // Clearer initial log
    // Turn queue, current actor, round count will be set by BattleFlowService.startBattle
  }),

  resetBattleState: () => set(initialBattleState),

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
          battleLog: [targetDefeatedLog, ...state.battleLog.slice(0,48)] // Add defeat message
        };
      }
      return { [partyKey]: updatedParty };
    });
    return targetDefeated;
  },
}));
