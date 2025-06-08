
"use client";

import { useState, useEffect, useCallback, useRef }  from "react";
import type { PlayerOrbling as ContextPlayerOrbling, LevelUpResult } from "@/contexts/GameDataContext";


export interface OrblingStats {
  hp: number; maxHp: number; mp: number; maxMp: number;
  atk: number; def: number; matk: number; mdef: number; spd: number;
}

export interface Orbling extends OrblingStats {
  id: number; name: string; role: string; isPlayer: boolean;
  currentHp: number; currentMp: number; level: number;
}

export interface BattleOutcome {
  totalXpAwarded: number; totalRpAwarded: number;
  individualResults: LevelUpResult[];
}


export interface BattleStateReturnType {
  playerParty: Orbling[];
  setPlayerParty: React.Dispatch<React.SetStateAction<Orbling[]>>;
  enemyParty: Orbling[];
  setEnemyParty: React.Dispatch<React.SetStateAction<Orbling[]>>;
  battleLog: string[];
  setBattleLog: React.Dispatch<React.SetStateAction<string[]>>;
  turnQueue: Orbling[];
  setTurnQueue: React.Dispatch<React.SetStateAction<Orbling[]>>;
  currentTurnIndex: number;
  setCurrentTurnIndex: React.Dispatch<React.SetStateAction<number>>;
  roundCount: number;
  setRoundCount: React.Dispatch<React.SetStateAction<number>>;
  gameOver: "player_win" | "enemy_win" | null;
  setGameOver: React.Dispatch<React.SetStateAction<"player_win" | "enemy_win" | null>>;
  battleOutcome: BattleOutcome | null;
  setBattleOutcome: React.Dispatch<React.SetStateAction<BattleOutcome | null>>;
  activePlayerOrbling: Orbling | null;
  setActivePlayerOrbling: React.Dispatch<React.SetStateAction<Orbling | null>>;
  selectedTarget: Orbling | null;
  setSelectedTarget: React.Dispatch<React.SetStateAction<Orbling | null>>;
  isTargeting: boolean;
  setIsTargeting: React.Dispatch<React.SetStateAction<boolean>>;
  showActionButtons: boolean;
  setShowActionButtons: React.Dispatch<React.SetStateAction<boolean>>;
  isAutoBattleEnabled: boolean;
  setIsAutoBattleEnabled: React.Dispatch<React.SetStateAction<boolean>>;
  
  // Refs
  currentActorForDisplayRef: React.MutableRefObject<Orbling | null>;
  isProcessingTurnRef: React.MutableRefObject<boolean>;
  isHandlingActionDelayRef: React.MutableRefObject<boolean>;
  isAutoProcessingCurrentActorRef: React.MutableRefObject<boolean>;
  initialBattleSetupDoneRef: React.MutableRefObject<boolean>;
  initialPlayerPartyIdsRef: React.MutableRefObject<number[]>;
  isAutoBattleEnabledRef: React.MutableRefObject<boolean>;
  gameOverRef: React.MutableRefObject<"player_win" | "enemy_win" | null>;


  // Timeout Refs
  playerActionTimeoutRef: React.MutableRefObject<NodeJS.Timeout | null>;
  enemyActionTimeoutRef: React.MutableRefObject<NodeJS.Timeout | null>;
  autoBattleActionTimeoutRef: React.MutableRefObject<NodeJS.Timeout | null>;
  
  // Utility Functions
  clearAllActionTimeouts: () => void;
}

export function useBattleState(): BattleStateReturnType {
  const [playerParty, setPlayerParty] = useState<Orbling[]>([]);
  const [enemyParty, setEnemyParty] = useState<Orbling[]>([]);
  const [battleLog, setBattleLog] = useState<string[]>([]);
  const [turnQueue, setTurnQueue] = useState<Orbling[]>([]);
  const [currentTurnIndex, setCurrentTurnIndex] = useState(-1); // Start at -1, first advance makes it 0
  const [roundCount, setRoundCount] = useState(0); // Start at 0, first advance makes it 1
  const [gameOver, setGameOver] = useState<"player_win" | "enemy_win" | null>(null);
  const [battleOutcome, setBattleOutcome] = useState<BattleOutcome | null>(null);

  const [activePlayerOrbling, setActivePlayerOrbling] = useState<Orbling | null>(null);
  const [selectedTarget, setSelectedTarget] = useState<Orbling | null>(null);
  const [isTargeting, setIsTargeting] = useState(false);
  const [showActionButtons, setShowActionButtons] = useState(false);
  const [isAutoBattleEnabled, setIsAutoBattleEnabled] = useState(false);

  // Refs
  const currentActorForDisplayRef = useRef<Orbling | null>(null);
  const isProcessingTurnRef = useRef(false); // Main lock for turn processing
  const isHandlingActionDelayRef = useRef(false); // Lock for post-action delays (player/enemy)
  const isAutoProcessingCurrentActorRef = useRef(false); // Lock for auto-battle pre-action delay
  const initialBattleSetupDoneRef = useRef(false);
  const initialPlayerPartyIdsRef = useRef<number[]>([]);
  const isAutoBattleEnabledRef = useRef(isAutoBattleEnabled);
  const gameOverRef = useRef(gameOver);


  // Timeout Refs
  const playerActionTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const enemyActionTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const autoBattleActionTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const clearAllActionTimeouts = useCallback(() => {
    if (playerActionTimeoutRef.current) clearTimeout(playerActionTimeoutRef.current);
    if (enemyActionTimeoutRef.current) clearTimeout(enemyActionTimeoutRef.current);
    if (autoBattleActionTimeoutRef.current) clearTimeout(autoBattleActionTimeoutRef.current);
    playerActionTimeoutRef.current = null;
    enemyActionTimeoutRef.current = null;
    autoBattleActionTimeoutRef.current = null;
  }, []);

   useEffect(() => {
    // Cleanup timeouts when the component unmounts or hook is re-evaluated extensively
    return () => clearAllActionTimeouts();
  }, [clearAllActionTimeouts]);


  return {
    playerParty, setPlayerParty,
    enemyParty, setEnemyParty,
    battleLog, setBattleLog,
    turnQueue, setTurnQueue,
    currentTurnIndex, setCurrentTurnIndex,
    roundCount, setRoundCount,
    gameOver, setGameOver,
    battleOutcome, setBattleOutcome,
    activePlayerOrbling, setActivePlayerOrbling,
    selectedTarget, setSelectedTarget,
    isTargeting, setIsTargeting,
    showActionButtons, setShowActionButtons,
    isAutoBattleEnabled, setIsAutoBattleEnabled,
    
    currentActorForDisplayRef,
    isProcessingTurnRef,
    isHandlingActionDelayRef,
    isAutoProcessingCurrentActorRef,
    initialBattleSetupDoneRef,
    initialPlayerPartyIdsRef,
    isAutoBattleEnabledRef,
    gameOverRef,

    playerActionTimeoutRef,
    enemyActionTimeoutRef,
    autoBattleActionTimeoutRef,
    clearAllActionTimeouts,
  };
}
