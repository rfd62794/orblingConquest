
"use client";

import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { useGameData, type PlayerOrbling as ContextPlayerOrbling, type LevelUpResult } from "@/contexts/GameDataContext";
import { useToast } from "@/hooks/use-toast";

// --- Constants for Battle Mechanics ---
const XP_REWARD_PER_BATTLE = 5;
const RP_REWARD_PER_BATTLE = 1;
const ENEMY_ACTION_DELAY = 500; // Slightly faster for smoother auto-battle observation
const PLAYER_ACTION_DELAY = 250;
const AUTO_BATTLE_ACTION_DELAY = 400;

// --- Interfaces for Battle Entities ---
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

// --- Enemy Stat Definitions ---
const ENEMY_L1_BASIC_ORBLING_STATS: Omit<OrblingStats, 'maxHp' | 'maxMp'> = {
  hp: 25, mp: 5, atk: 8, def: 7, matk: 5, mdef: 5, spd: 10,
};
const ENEMY_L3_STATS_BY_ROLE: Record<string, Omit<OrblingStats, 'maxHp' | 'maxMp'>> = {
  "Knight":        { hp: 75, mp: 15, atk: 15, def: 30, matk: 5,  mdef: 15, spd: 8  },
  "Warrior":       { hp: 60, mp: 10, atk: 30, def: 20, matk: 3,  mdef: 8,  spd: 18 },
  "Archer":        { hp: 50, mp: 20, atk: 22, def: 12, matk: 10, mdef: 10, spd: 28 },
  "Mage":          { hp: 45, mp: 40, atk: 8,  def: 10, matk: 28, mdef: 22, spd: 12 },
  "Cleric":        { hp: 55, mp: 35, atk: 10, def: 15, matk: 15, mdef: 25, spd: 10 },
  "Basic Orbling": { hp: 50, mp: 20, atk: 18, def: 18, matk: 18, mdef: 18, spd: 18 },
};
const POSSIBLE_ENEMY_ROLES_L3: string[] = ["Knight", "Warrior", "Archer", "Mage", "Cleric", "Basic Orbling"];


export function useBattleLogic() {
  // --- Game Data Context & Toast ---
  const { gameData, updateOrblingName: updateContextOrblingName, updatePlayerOrblingBattleStats, awardBattleRewards, incrementCurrentAreaWins, isGameLoaded } = useGameData();
  const { playerOrblings: contextPlayerOrblings, currentAreaWins } = gameData;
  const { toast } = useToast();

  // --- Battle State ---
  const [playerParty, setPlayerParty] = useState<Orbling[]>([]);
  const [enemyParty, setEnemyParty] = useState<Orbling[]>([]);
  const [battleLog, setBattleLog] = useState<string[]>([]);
  const [turnQueue, setTurnQueue] = useState<Orbling[]>([]);
  const [currentTurnIndex, setCurrentTurnIndex] = useState(-1);
  const [roundCount, setRoundCount] = useState(1);
  const [gameOver, setGameOver] = useState<"player_win" | "enemy_win" | null>(null);
  const [battleOutcome, setBattleOutcome] = useState<BattleOutcome | null>(null);

  // --- Player Action State ---
  const [activePlayerOrbling, setActivePlayerOrbling] = useState<Orbling | null>(null);
  const [selectedTarget, setSelectedTarget] = useState<Orbling | null>(null);
  const [isTargeting, setIsTargeting] = useState(false);
  const [showActionButtons, setShowActionButtons] = useState(false);

  // --- Auto-Battle State ---
  const [isAutoBattleEnabled, setIsAutoBattleEnabled] = useState(false);

  // --- Refs for Managing Asynchronous Operations and State ---
  const currentActorForDisplayRef = useRef<Orbling | null>(null); // To track the actor for the main useEffect
  const isProcessingTurnRef = useRef(false); // Primary lock for turn processing
  const isHandlingActionDelayRef = useRef(false); // Lock for post-action delay before next turn
  const initialBattleSetupDoneRef = useRef(false);
  const initialPlayerPartyIdsRef = useRef<number[]>([]); // Store IDs of player orblings at battle start

  // --- Timeout Refs ---
  const actionDelayTimeoutRef = useRef<NodeJS.Timeout | null>(null); // Generic for post-action delays
  const autoBattlePreActionTimeoutRef = useRef<NodeJS.Timeout | null>(null); // Specific for auto-battle pre-attack delay

  // --- Utility Functions ---
  const addLogMessage = useCallback((message: string) => {
    setBattleLog(prev => [message, ...prev.slice(0, 49)]);
  }, []);

  const clearAllTimeouts = useCallback(() => {
    if (actionDelayTimeoutRef.current) clearTimeout(actionDelayTimeoutRef.current);
    if (autoBattlePreActionTimeoutRef.current) clearTimeout(autoBattlePreActionTimeoutRef.current);
    actionDelayTimeoutRef.current = null;
    autoBattlePreActionTimeoutRef.current = null;
  }, []);

  const getOrblingWithLatestStats = useCallback((orblingFromQueue: Orbling | undefined): Orbling | undefined => {
    if (!orblingFromQueue) return undefined;
    const sourceParty = orblingFromQueue.isPlayer ? playerParty : enemyParty;
    return sourceParty.find(o => o.id === orblingFromQueue.id);
  }, [playerParty, enemyParty]);

  const updateOrblingHPInParty = useCallback((targetId: number, damage: number, isTargetPlayer: boolean) => {
    const partyUpdater = isTargetPlayer ? setPlayerParty : setEnemyParty;
    partyUpdater(prevParty => prevParty.map(o => {
      if (o.id === targetId) {
        const newHp = Math.max(0, o.currentHp - damage);
        if (newHp === 0 && o.currentHp > 0) addLogMessage(`${o.name} has been defeated!`);
        return { ...o, currentHp: newHp };
      }
      return o;
    }));
  }, [addLogMessage]);

  // --- Game Over and Reward Logic ---
  const checkAndHandleGameOver = useCallback((): boolean => {
    if (!initialBattleSetupDoneRef.current) return false;

    const livingPlayerOrblings = playerParty.filter(o => o.currentHp > 0);
    const livingEnemyOrblings = enemyParty.filter(o => o.currentHp > 0);
    let newGameOverState: "player_win" | "enemy_win" | null = null;

    if (playerParty.length > 0 && livingPlayerOrblings.length === 0) newGameOverState = "enemy_win";
    else if (enemyParty.length > 0 && livingEnemyOrblings.length === 0 && playerParty.length > 0 && livingPlayerOrblings.length > 0) newGameOverState = "player_win";
    else if (playerParty.length === 0 && enemyParty.length > 0 && isGameLoaded) newGameOverState = "enemy_win";

    if (newGameOverState && gameOver !== newGameOverState) {
      setGameOver(newGameOverState);
      addLogMessage(newGameOverState === "player_win" ? "All enemy Orblings defeated! Player wins!" : "All player Orblings defeated! Enemy wins!");
      setShowActionButtons(false); setActivePlayerOrbling(null); setIsTargeting(false);
      clearAllTimeouts();
      isProcessingTurnRef.current = false; isHandlingActionDelayRef.current = false;
      return true;
    }
    return newGameOverState !== null && newGameOverState === gameOver; // Return true if already game over
  }, [playerParty, enemyParty, gameOver, isGameLoaded, addLogMessage, clearAllTimeouts]);

  // --- Turn Management ---
  const advanceToNextActor = useCallback(() => {
    clearAllTimeouts(); // Clear any lingering timeouts
    isHandlingActionDelayRef.current = false;

    if (checkAndHandleGameOver()) return;

    let currentQueue = [...turnQueue];
    currentQueue = currentQueue.filter(o => (getOrblingWithLatestStats(o)?.currentHp ?? 0) > 0);

    if (currentQueue.length === 0) { // All combatants defeated, or queue became empty
      if (!checkAndHandleGameOver()) addLogMessage("No living Orblings. Game should be over.");
      isProcessingTurnRef.current = false;
      return;
    }

    let newTurnIndex = currentTurnIndex;
    if (newTurnIndex === -1 || newTurnIndex >= currentQueue.length -1 ) { // End of round or first turn
      newTurnIndex = -1; // Will be incremented to 0
      setRoundCount(prev => {
        const newRound = prev + 1;
        if (prev > 0) addLogMessage(`Round ${newRound} begins!`); // Don't log for initial setup as "Round 1"
        return newRound;
      });
      // Re-sort queue by speed for new round if desired (GDD: "Turn order determined by speed")
      // For simplicity, if we just cycle, this is fine. If resorting:
      // currentQueue = [...playerParty, ...enemyParty].filter(o => o.currentHp > 0).sort((a, b) => b.spd - a.spd);
    }
    
    newTurnIndex = (newTurnIndex + 1) % currentQueue.length;
    setTurnQueue(currentQueue); // Update queue if it was filtered/resorted
    setCurrentTurnIndex(newTurnIndex);

    const nextActor = getOrblingWithLatestStats(currentQueue[newTurnIndex]);
    currentActorForDisplayRef.current = nextActor || null;
    
    isProcessingTurnRef.current = false; // Release lock, main useEffect will pick up new actor
  }, [turnQueue, currentTurnIndex, checkAndHandleGameOver, getOrblingWithLatestStats, addLogMessage, clearAllTimeouts]);


  // --- Action Handlers ---
  const performAttack = useCallback((attacker: Orbling, target: Orbling) => {
    const currentAttackerStats = getOrblingWithLatestStats(attacker);
    if (!currentAttackerStats || currentAttackerStats.currentHp <= 0) {
      addLogMessage(`${attacker.name} is defeated and cannot attack.`);
      if (!checkAndHandleGameOver()) advanceToNextActor();
      return;
    }

    const damage = Math.max(1, currentAttackerStats.atk - target.def);
    addLogMessage(`${currentAttackerStats.name} attacks ${target.name} for ${damage} damage!`);
    updateOrblingHPInParty(target.id, damage, target.isPlayer);

    setIsTargeting(false); setShowActionButtons(false); setSelectedTarget(null);

    if (checkAndHandleGameOver()) return;

    isHandlingActionDelayRef.current = true;
    actionDelayTimeoutRef.current = setTimeout(() => {
      advanceToNextActor();
    }, PLAYER_ACTION_DELAY);

  }, [addLogMessage, updateOrblingHPInParty, advanceToNextActor, checkAndHandleGameOver, getOrblingWithLatestStats]);

  const performEnemyAction = useCallback((enemy: Orbling) => {
    const currentEnemyStats = getOrblingWithLatestStats(enemy);
    if (!currentEnemyStats || currentEnemyStats.currentHp <= 0 ) {
      addLogMessage(`${enemy.name} is defeated or unavailable.`);
      if(!checkAndHandleGameOver()) advanceToNextActor();
      return;
    }

    const livingPlayerOrblings = playerParty.filter(o => o.currentHp > 0);
    if (livingPlayerOrblings.length === 0) {
      if(!checkAndHandleGameOver()) { /* Game over likely already handled */ }
      return;
    }

    const randomTarget = livingPlayerOrblings[Math.floor(Math.random() * livingPlayerOrblings.length)];
    const damage = Math.max(1, currentEnemyStats.atk - randomTarget.def);

    addLogMessage(`${currentEnemyStats.name} attacks ${randomTarget.name} for ${damage} damage!`);
    updateOrblingHPInParty(randomTarget.id, damage, true);

    if (checkAndHandleGameOver()) return;
    
    isHandlingActionDelayRef.current = true;
    actionDelayTimeoutRef.current = setTimeout(() => {
      advanceToNextActor();
    }, ENEMY_ACTION_DELAY);

  }, [playerParty, addLogMessage, updateOrblingHPInParty, advanceToNextActor, checkAndHandleGameOver, getOrblingWithLatestStats]);

  const initiateAutoBattleAction = useCallback((actor: Orbling) => {
    if (gameOver || actor.currentHp <= 0 || !actor.isPlayer) {
        isProcessingTurnRef.current = false; // Release lock if auto-battle cannot proceed
        if(!checkAndHandleGameOver()) advanceToNextActor();
        return;
    }
    
    setShowActionButtons(false); setIsTargeting(false); setSelectedTarget(null);
    addLogMessage(`Auto-Battle: ${actor.name} is taking action...`);

    const livingEnemies = enemyParty.filter(o => o.currentHp > 0);
    if (livingEnemies.length === 0) {
      addLogMessage("Auto-Battle: No living enemies to target.");
      if (!checkAndHandleGameOver()) advanceToNextActor();
      return;
    }
    const randomEnemyTarget = livingEnemies[Math.floor(Math.random() * livingEnemies.length)];

    clearAllTimeouts(); // Clear previous action delays
    autoBattlePreActionTimeoutRef.current = setTimeout(() => {
      const currentActorForAction = getOrblingWithLatestStats(actor); // Re-fetch latest stats
      const currentTargetForAction = getOrblingWithLatestStats(randomEnemyTarget);

      if (currentActorForAction && currentActorForAction.currentHp > 0 &&
          currentTargetForAction && currentTargetForAction.currentHp > 0 &&
          isAutoBattleEnabled // Check again in case it was toggled off during delay
          ) {
          performAttack(currentActorForAction, currentTargetForAction);
      } else {
          addLogMessage(`Auto-battle for ${actor.name} aborted (state changed or auto-battle disabled).`);
          if (!checkAndHandleGameOver()) advanceToNextActor();
      }
    }, AUTO_BATTLE_ACTION_DELAY);

  }, [enemyParty, addLogMessage, checkAndHandleGameOver, advanceToNextActor, performAttack, getOrblingWithLatestStats, gameOver, isAutoBattleEnabled, clearAllTimeouts]);


  // --- Battle Initialization ---
  const mapContextOrblingToBattleOrbling = useCallback((co: ContextPlayerOrbling): Orbling => ({
    id: co.id, name: co.name, role: co.role, level: co.level,
    hp: co.stats.hp, maxHp: co.stats.hp, mp: co.stats.mp, maxMp: co.stats.mp,
    atk: co.stats.atk, def: co.stats.def, matk: co.stats.matk, mdef: co.stats.mdef, spd: co.stats.spd,
    isPlayer: true, currentHp: co.currentHp, currentMp: co.currentMp,
  }), []);

  const initializeBattle = useCallback(() => {
    initialBattleSetupDoneRef.current = false;
    clearAllTimeouts();
    isProcessingTurnRef.current = false;
    isHandlingActionDelayRef.current = false;
    setIsAutoBattleEnabled(false);

    setBattleOutcome(null); setBattleLog([]);

    const healthyActiveContextOrblings = contextPlayerOrblings.filter(co => co.isActivePartyMember && co.currentHp > 0);
    if (healthyActiveContextOrblings.length === 0 && isGameLoaded) {
      addLogMessage("No healthy active Orblings in your party!");
      toast({ title: "No Healthy Party Members", description: "Select healthy Orblings or rest your party.", variant: "destructive"});
      setPlayerParty([]); setEnemyParty([]); setTurnQueue([]); setCurrentTurnIndex(-1);
      setRoundCount(1); setActivePlayerOrbling(null); setSelectedTarget(null);
      setIsTargeting(false); setGameOver("enemy_win"); setShowActionButtons(false);
      currentActorForDisplayRef.current = null;
      initialBattleSetupDoneRef.current = true; // Mark as setup even for failure to prevent loops
      return false;
    }

    const pParty = healthyActiveContextOrblings.slice(0, 3).map(mapContextOrblingToBattleOrbling);
    initialPlayerPartyIdsRef.current = pParty.map(o => o.id);
    setPlayerParty(pParty);

    const eParty: Orbling[] = [];
    const usedEnemyNames: Set<string> = new Set();
    const enemyCount = 3;
    const useL1Enemies = currentAreaWins < 10;

    for (let i = 0; i < enemyCount; i++) {
      let role: string, baseStats: Omit<OrblingStats, 'maxHp' | 'maxMp'>, level: number;
      if (useL1Enemies) {
        role = "Basic Orbling"; baseStats = ENEMY_L1_BASIC_ORBLING_STATS; level = 1;
      } else {
        role = POSSIBLE_ENEMY_ROLES_L3[Math.floor(Math.random() * POSSIBLE_ENEMY_ROLES_L3.length)];
        baseStats = ENEMY_L3_STATS_BY_ROLE[role] || ENEMY_L3_STATS_BY_ROLE["Basic Orbling"]; level = 3;
      }
      let enemyName = `Wild ${role} L${level}`;
      let nameSuffix = 1;
      while(usedEnemyNames.has(enemyName)) { enemyName = `Wild ${role} L${level} #${nameSuffix++}`; }
      usedEnemyNames.add(enemyName);
      eParty.push({
        id: 201 + i, name: enemyName, role: role, level: level, ...baseStats,
        maxHp: baseStats.hp, maxMp: baseStats.mp, currentHp: baseStats.hp, currentMp: baseStats.mp, isPlayer: false,
      });
    }
    setEnemyParty(eParty);

    const allOrblingsForFirstTurn = [...pParty, ...eParty].filter(o => o.currentHp > 0).sort((a, b) => b.spd - a.spd);
    setTurnQueue(allOrblingsForFirstTurn);

    setCurrentTurnIndex(-1); // Will be advanced to 0 by advanceToNextActor
    setActivePlayerOrbling(null); setSelectedTarget(null); setIsTargeting(false);
    setShowActionButtons(false); currentActorForDisplayRef.current = null;
    setGameOver(null); setRoundCount(0); // Will become 1 after first advanceToNextActor
    addLogMessage("Battle started!");
    
    initialBattleSetupDoneRef.current = true;
    isProcessingTurnRef.current = true; // Acquire lock to start first turn processing
    advanceToNextActor(); // This will set the first actor and release the lock for main useEffect
    return true;
  }, [contextPlayerOrblings, mapContextOrblingToBattleOrbling, addLogMessage, toast, isGameLoaded, currentAreaWins, clearAllTimeouts, advanceToNextActor]);


  // --- UI Interaction Callbacks ---
  const onAttackClick = () => {
    if (gameOver || !activePlayerOrbling || activePlayerOrbling.currentHp <= 0 || isTargeting || isProcessingTurnRef.current || isHandlingActionDelayRef.current || isAutoBattleEnabled) return;
    setIsTargeting(true);
    setShowActionButtons(false);
    addLogMessage(`${activePlayerOrbling.name}, select a target to attack.`);
  };

  const onTargetSelect = (target: Orbling) => {
    if (gameOver || !activePlayerOrbling || activePlayerOrbling.currentHp <= 0 || target.currentHp <= 0 || !isTargeting || isAutoBattleEnabled) return;
    if (isProcessingTurnRef.current || isHandlingActionDelayRef.current) {
      addLogMessage("Previous action still processing. Please wait."); return;
    }
    if (target.isPlayer === activePlayerOrbling.isPlayer) {
      addLogMessage("Cannot target your own team members for an attack!"); return;
    }
    isProcessingTurnRef.current = true; // Acquire lock for manual action
    setSelectedTarget(target);
    performAttack(activePlayerOrbling, target);
  };

  const updateOrblingNameInBattle = useCallback((orblingId: number, newName: string) => {
    updateContextOrblingName(orblingId, newName);
    const nameTrimmed = newName.trim() || "Orbling";
    setPlayerParty(prev => prev.map(o => o.id === orblingId ? {...o, name: nameTrimmed} : o));
    setEnemyParty(prev => prev.map(o => o.id === orblingId ? {...o, name: nameTrimmed} : o));
    setTurnQueue(prev => prev.map(o => o.id === orblingId ? {...o, name: nameTrimmed} : o));
    if(currentActorForDisplayRef.current?.id === orblingId) currentActorForDisplayRef.current = {...currentActorForDisplayRef.current, name: nameTrimmed};
    if(activePlayerOrbling?.id === orblingId) setActivePlayerOrbling(prev => prev ? {...prev, name: nameTrimmed} : null);
  }, [updateContextOrblingName, activePlayerOrbling]);

  const toggleAutoBattle = useCallback(() => {
    const newAutoBattleState = !isAutoBattleEnabled;
    setIsAutoBattleEnabled(newAutoBattleState);
    addLogMessage(`Auto-Battle ${newAutoBattleState ? 'Enabled' : 'Disabled'}.`);

    if (newAutoBattleState) {
      // If it's a player's turn, manual input is showing, and no processing is happening
      const currentActor = currentActorForDisplayRef.current;
      if (currentActor && currentActor.isPlayer && currentActor.currentHp > 0 &&
          showActionButtons && !isProcessingTurnRef.current && !isHandlingActionDelayRef.current && !gameOver) {
        isProcessingTurnRef.current = true; // Acquire lock for auto-battle takeover
        initiateAutoBattleAction(currentActor);
      }
    } else { // Turning auto-battle OFF
      if (autoBattlePreActionTimeoutRef.current) { // If an auto-battle pre-action was pending
        clearAllTimeouts(); // Clear the pending auto-battle action
        // isProcessingTurnRef.current might have been true if auto-battle was about to act
        // We need to ensure control is returned to player if it was their turn.
        const currentActor = currentActorForDisplayRef.current;
        if (currentActor && currentActor.isPlayer && currentActor.currentHp > 0 && !gameOver) {
          setShowActionButtons(true);
          setActivePlayerOrbling(currentActor);
          setIsTargeting(false);
          addLogMessage(`${currentActor.name}, select an action.`);
        }
        isProcessingTurnRef.current = false; // Explicitly release lock for manual control
        isHandlingActionDelayRef.current = false;
      }
    }
  }, [isAutoBattleEnabled, showActionButtons, gameOver, initiateAutoBattleAction, addLogMessage, clearAllTimeouts]);


  // --- Main Turn Processing useEffect ---
  useEffect(() => {
    if (gameOver || !isGameLoaded || !initialBattleSetupDoneRef.current || isProcessingTurnRef.current || isHandlingActionDelayRef.current) {
      return; // Wait if game over, not loaded, or an action/turn is actively being processed/delayed
    }

    const actor = currentActorForDisplayRef.current;
    if (!actor || actor.currentHp <= 0) { // If no current actor, or actor is defeated
      isProcessingTurnRef.current = true; // Lock to prevent re-entry while advancing
      advanceToNextActor();
      return;
    }
    
    // We have a valid, living currentActorForDisplay, and no other turn/action is processing.
    isProcessingTurnRef.current = true; // Acquire lock for this actor's turn.
    addLogMessage(`It's ${actor.name}'s turn.`);
    setActivePlayerOrbling(actor.isPlayer ? actor : null); // Update active player for UI

    if (actor.isPlayer) {
      if (isAutoBattleEnabled) {
        initiateAutoBattleAction(actor); // This will handle its own delays and then call advanceToNextActor via performAttack
      } else {
        setShowActionButtons(true);
        setIsTargeting(false);
        isProcessingTurnRef.current = false; // Release lock to allow UI interaction
      }
    } else { // Enemy turn
      setShowActionButtons(false);
      setIsTargeting(false);
      // Delay enemy action slightly
      actionDelayTimeoutRef.current = setTimeout(() => {
         // Re-check enemy status before acting, in case something changed during this small delay
        const stillCurrentEnemy = getOrblingWithLatestStats(actor);
        if (stillCurrentEnemy && stillCurrentEnemy.id === actor.id && stillCurrentEnemy.currentHp > 0 && !stillCurrentEnemy.isPlayer && !gameOver) {
           performEnemyAction(stillCurrentEnemy); // This will handle its own delay and then call advanceToNextActor
        } else if (!gameOver) {
            addLogMessage(`Enemy ${actor?.name || 'N/A'} cannot act. Advancing.`);
            advanceToNextActor(); // Ensure turn advances if enemy became invalid
        }
      }, ENEMY_ACTION_DELAY / 2); // Shorter initial "thinking" delay for enemy
    }
  }, [
    currentActorForDisplayRef.current, // Monitor the ref's current value change indirectly
    gameOver, isGameLoaded, isAutoBattleEnabled, // These direct state values
    advanceToNextActor, performEnemyAction, initiateAutoBattleAction, addLogMessage, getOrblingWithLatestStats // Callbacks
    // Note: isProcessingTurnRef & isHandlingActionDelayRef are intentionally not dependencies to avoid loops; they are guards.
  ]);

  // Effect for battle rewards and persisting state post-battle
  useEffect(() => {
    if (gameOver && initialBattleSetupDoneRef.current && !battleOutcome) {
      if (gameOver === "player_win") {
        incrementCurrentAreaWins();
        const participatingPlayerOrblings = playerParty.filter(p => initialPlayerPartyIdsRef.current.includes(p.id));
        if (participatingPlayerOrblings.length > 0) {
          const rewardsToAward = participatingPlayerOrblings.map(o => ({ orblingId: o.id, xpGained: XP_REWARD_PER_BATTLE, rpGained: RP_REWARD_PER_BATTLE }));
          const results = awardBattleRewards(rewardsToAward);
          setBattleOutcome({ totalXpAwarded: XP_REWARD_PER_BATTLE * participatingPlayerOrblings.length, totalRpAwarded: RP_REWARD_PER_BATTLE * participatingPlayerOrblings.length, individualResults: results });
        } else {
           addLogMessage("Victory, but no original player Orblings were eligible for rewards.");
           setBattleOutcome({ totalXpAwarded: 0, totalRpAwarded: 0, individualResults: [] });
        }
      } else { setBattleOutcome(null); }

      initialPlayerPartyIdsRef.current.forEach(orblingId => {
        const battleVersion = playerParty.find(p => p.id === orblingId);
        const contextOrbling = contextPlayerOrblings.find(co => co.id === orblingId);
        const finalHp = battleVersion?.currentHp ?? contextOrbling?.currentHp ?? 0;
        const finalMp = battleVersion?.currentMp ?? contextOrbling?.currentMp ?? 0;
        updatePlayerOrblingBattleStats(orblingId, finalHp, finalMp);
      });
    }
  }, [gameOver, playerParty, awardBattleRewards, updatePlayerOrblingBattleStats, battleOutcome, contextPlayerOrblings, addLogMessage, incrementCurrentAreaWins]);

  // Synchronize Orbling names if changed in context
  useEffect(() => {
    if (isGameLoaded && initialBattleSetupDoneRef.current) {
      let nameChangedInBattle = false;
      const updatedPlayerParty = playerParty.map(battleOrbling => {
        const contextOrbling = contextPlayerOrblings.find(co => co.id === battleOrbling.id);
        if (contextOrbling && battleOrbling.name !== contextOrbling.name) {
          nameChangedInBattle = true; return { ...battleOrbling, name: contextOrbling.name };
        }
        return battleOrbling;
      });
      if (nameChangedInBattle) setPlayerParty(updatedPlayerParty);

      setTurnQueue(prevQueue => prevQueue.map(qOrbling => {
        if (qOrbling.isPlayer) {
          const contextOrbling = contextPlayerOrblings.find(co => co.id === qOrbling.id);
          return (contextOrbling && qOrbling.name !== contextOrbling.name) ? {...qOrbling, name: contextOrbling.name} : qOrbling;
        }
        return qOrbling;
      }));
      if (currentActorForDisplayRef.current?.isPlayer) {
        const contextMatch = contextPlayerOrblings.find(co => co.id === currentActorForDisplayRef.current?.id);
        if (contextMatch && currentActorForDisplayRef.current.name !== contextMatch.name) {
          currentActorForDisplayRef.current = {...currentActorForDisplayRef.current, name: contextMatch.name};
        }
      }
      if (activePlayerOrbling?.isPlayer) {
        const contextMatch = contextPlayerOrblings.find(co => co.id === activePlayerOrbling.id);
        if (contextMatch && activePlayerOrbling.name !== contextMatch.name) {
          setActivePlayerOrbling(prev => prev ? {...prev, name: contextMatch.name} : null);
        }
      }
    }
  }, [contextPlayerOrblings, isGameLoaded, playerParty, activePlayerOrbling]);

  // Cleanup timeouts on unmount
  useEffect(() => {
    return () => clearAllTimeouts();
  }, [clearAllTimeouts]);

  // Memoized value for the current actor to pass to UI, derived from the ref
   const currentActorForUI = useMemo(() => {
    // This might seem redundant, but it ensures that the UI re-renders when the *content* of the ref effectively changes
    // We need a state or prop that changes to trigger this useMemo.
    // A simple way is to depend on turnQueue and currentTurnIndex as they dictate the current actor.
    return currentActorForDisplayRef.current;
  }, [turnQueue, currentTurnIndex, playerParty, enemyParty]); // Add player/enemy party to update if actor stats change


  return {
    playerParty, enemyParty, battleLog, turnQueue,
    activePlayerOrbling, selectedTarget, isTargeting, gameOver, battleOutcome,
    showActionButtons, roundCount, initializeBattle, onAttackClick, onTargetSelect,
    currentActorForDisplay: currentActorForUI, // Use the memoized value for UI
    updateOrblingName: updateOrblingNameInBattle,
    isBattleReady: isGameLoaded && initialBattleSetupDoneRef.current && (playerParty.length > 0 || enemyParty.length > 0),
    isAutoBattleEnabled, toggleAutoBattle,
    isProcessingTurn: isProcessingTurnRef.current || isHandlingActionDelayRef.current,
  };
}
