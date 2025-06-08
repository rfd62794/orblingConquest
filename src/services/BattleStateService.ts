
"use client";

import { create } from 'zustand';
import type { PlayerOrblingStats as ContextPlayerOrblingStats, LevelUpResult as ContextLevelUpResult } from "@/contexts/GameDataContext";

// --- Type Definitions (consistent with previous hooks and GameDataContext) ---
export interface OrblingStats {
  hp: number; maxHp: number; mp: number; maxMp: number;
  atk: number; def: number; matk: number; mdef: number; spd: number;
}

export interface Orbling extends OrblingStats {
  id: number; // Changed from string to number for consistency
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
  currentTurnIndex: number;
  roundCount: number;
  gameOver: "player_win" | "enemy_win" | null;
  battleOutcome: BattleOutcome | null;
  activePlayerOrbling: Orbling | null;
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
  setRoundCount: (count: number) => void;
  setGameOver: (outcome: "player_win" | "enemy_win" | null) => void;
  setBattleOutcome: (outcome: BattleOutcome | null) => void;
  resetBattleState: () => void;
  updateOrblingInParty: (partyType: 'player' | 'enemy', orblingId: number, updates: Partial<Orbling>) => void;
  updateOrblingHpInParty: (targetId: number, damage: number, isTargetPlayer: boolean) => void;
  updateOrblingInTurnQueue: (orblingId: number, updates: Partial<Orbling>) => void;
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
  battleLog: [],
  turnQueue: [],
  currentTurnIndex: -1,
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
  addLogMessage: (message) => set((state) => ({ battleLog: [message, ...state.battleLog.slice(0, 49)] })),
  clearBattleLog: () => set({ battleLog: [] }),
  setTurnQueue: (queue) => set({ turnQueue: queue }),
  setCurrentTurnIndex: (index) => set({ currentTurnIndex: index }),
  setRoundCount: (count) => set({ roundCount: count }),
  setGameOver: (outcome) => set({ gameOver: outcome }),
  setBattleOutcome: (outcome) => set({ battleOutcome: outcome }),
  
  setActivePlayerOrbling: (orbling) => set({ activePlayerOrbling: orbling }),
  setSelectedTarget: (orbling) => set({ selectedTarget: orbling }),
  setIsTargeting: (targeting) => set({ isTargeting: targeting }),
  setShowActionButtons: (show) => set({ showActionButtons: show }),
  setIsAutoBattleEnabled: (enabled) => set({ isAutoBattleEnabled: enabled }),

  initializeBattleParties: (playerParty, enemyParty) => set({
    playerParty,
    enemyParty,
    battleLog: ["Battle setup complete. Combatants are ready."],
    turnQueue: [],
    currentTurnIndex: -1,
    roundCount: 0,
    gameOver: null,
    battleOutcome: null,
    activePlayerOrbling: null,
    selectedTarget: null,
    isTargeting: false,
    showActionButtons: false,
    // isAutoBattleEnabled is reset in useBattleLogic's initializeBattleWrapper
  }),

  resetBattleState: () => set(initialBattleState),

  updateOrblingInParty: (partyType, orblingId, updates) => set((state) => {
    const partyKey = partyType === 'player' ? 'playerParty' : 'enemyParty';
    const updatedParty = state[partyKey].map(orbling =>
      orbling.id === orblingId ? { ...orbling, ...updates } : orbling
    );
    return { [partyKey]: updatedParty } as Pick<BattleState, 'playerParty' | 'enemyParty'>;
  }),

  updateOrblingHpInParty: (targetId: number, damage: number, isTargetPlayer: boolean) => {
    const partyKey = isTargetPlayer ? 'playerParty' : 'enemyParty';
    set((state) => {
      let targetDefeatedLog = "";
      const updatedParty = state[partyKey].map(o => {
        if (o.id === targetId) {
          const newHp = Math.max(0, o.currentHp - damage);
          if (newHp === 0 && o.currentHp > 0) {
            targetDefeatedLog = `${o.name} has been defeated!`;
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
  },

  updateOrblingInTurnQueue: (orblingId, updates) => set((state) => ({
    turnQueue: state.turnQueue.map(orbling =>
      orbling.id === orblingId ? { ...orbling, ...updates } : orbling
    )
  })),
}));

// Remove the duplicate store definition if it was present
