
"use client";

import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { useGameData, type PlayerOrbling as ContextPlayerOrbling, type LevelUpResult } from "@/contexts/GameDataContext";
import { useToast } from "@/hooks/use-toast";

export interface OrblingStats {
  hp: number;
  maxHp: number;
  mp: number;
  maxMp: number;
  atk: number;
  def: number;
  matk: number;
  mdef: number;
  spd: number;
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

export interface BattleOutcome {
    totalXpAwarded: number;
    totalRpAwarded: number;
    individualResults: LevelUpResult[];
}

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

const XP_REWARD_PER_BATTLE = 5;
const RP_REWARD_PER_BATTLE = 1;
const ENEMY_ACTION_DELAY = 600;
const PLAYER_ACTION_DELAY = 300; // Delay after player action before next turn
const AUTO_BATTLE_ACTION_DELAY = 500; // Delay for auto-battle "thinking"

export function useBattleLogic() {
  const { gameData, updateOrblingName: updateContextOrblingName, updatePlayerOrblingBattleStats, awardBattleRewards, incrementCurrentAreaWins, isGameLoaded } = useGameData();
  const { playerOrblings: contextPlayerOrblings, currentAreaWins } = gameData;
  const { toast } = useToast();

  const [playerParty, setPlayerParty] = useState<Orbling[]>([]);
  const [enemyParty, setEnemyParty] = useState<Orbling[]>([]);
  const [battleLog, setBattleLog] = useState<string[]>([]);
  const [turnQueue, setTurnQueue] = useState<Orbling[]>([]);
  const [currentTurnIndex, setCurrentTurnIndex] = useState(-1);
  const [activePlayerOrbling, setActivePlayerOrbling] = useState<Orbling | null>(null);
  const [selectedTarget, setSelectedTarget] = useState<Orbling | null>(null);
  const [isTargeting, setIsTargeting] = useState(false);
  const [gameOver, setGameOver] = useState<"player_win" | "enemy_win" | null>(null);
  const [battleOutcome, setBattleOutcome] = useState<BattleOutcome | null>(null);
  const [showActionButtons, setShowActionButtons] = useState(false);
  const [roundCount, setRoundCount] = useState(1);
  const [currentActorForDisplay, setCurrentActorForDisplay] = useState<Orbling | null>(null);
  const [isAutoBattleEnabled, setIsAutoBattleEnabled] = useState(false);

  const isProcessingTurnRef = useRef(false); // Global lock for any turn processing
  const isAutoProcessingCurrentActorRef = useRef(false); // Specific lock for current player actor's auto-battle delay
  const initialBattleSetupDoneRef = useRef(false);
  const initialPlayerPartyIdsRef = useRef<number[]>([]);

  const autoBattleActionTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const enemyActionTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const playerActionTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const clearAllActionTimeouts = useCallback(() => {
    if (autoBattleActionTimeoutRef.current) clearTimeout(autoBattleActionTimeoutRef.current);
    if (enemyActionTimeoutRef.current) clearTimeout(enemyActionTimeoutRef.current);
    if (playerActionTimeoutRef.current) clearTimeout(playerActionTimeoutRef.current);
    autoBattleActionTimeoutRef.current = null;
    enemyActionTimeoutRef.current = null;
    playerActionTimeoutRef.current = null;
  }, []);

  const addLogMessage = useCallback((message: string) => {
    setBattleLog(prev => [message, ...prev.slice(0, 49)]);
  }, []);

  const getOrblingWithLatestStats = useCallback((orblingFromQueue: Orbling | undefined): Orbling | undefined => {
    if (!orblingFromQueue) return undefined;
    const sourceParty = orblingFromQueue.isPlayer ? playerParty : enemyParty;
    const foundOrblingInState = sourceParty.find(o => o.id === orblingFromQueue.id);
    return foundOrblingInState ? { ...foundOrblingInState } : { ...orblingFromQueue };
  }, [playerParty, enemyParty]);

  const updateOrblingHPInParty = useCallback((targetId: number, damage: number, isTargetInPlayerParty: boolean) => {
    const partyUpdater = isTargetInPlayerParty ? setPlayerParty : setEnemyParty;
    partyUpdater(prevParty => prevParty.map(o => {
      if (o.id === targetId) {
        const newHp = Math.max(0, o.currentHp - damage);
        if (newHp === 0 && o.currentHp > 0) {
            addLogMessage(`${o.name} has been defeated!`);
        }
        return { ...o, currentHp: newHp };
      }
      return o;
    }));
  }, [addLogMessage]);

  const checkGameOver = useCallback(() => {
    if (!initialBattleSetupDoneRef.current) return false;

    const livingPlayerOrblings = playerParty.filter(o => o.currentHp > 0);
    const livingEnemyOrblings = enemyParty.filter(o => o.currentHp > 0);
    let newGameOverState: "player_win" | "enemy_win" | null = null;

    if (playerParty.length > 0 && livingPlayerOrblings.length === 0) {
      newGameOverState = "enemy_win";
    } else if (enemyParty.length > 0 && livingEnemyOrblings.length === 0 && playerParty.length > 0 && livingPlayerOrblings.length > 0) {
      newGameOverState = "player_win";
    } else if (playerParty.length === 0 && enemyParty.length > 0 && isGameLoaded && initialBattleSetupDoneRef.current) {
      newGameOverState = "enemy_win"; // Should not happen if active party check is robust
    }


    if (newGameOverState && gameOver !== newGameOverState) {
      setGameOver(newGameOverState);
      addLogMessage(newGameOverState === "player_win" ? "All enemy Orblings defeated! Player wins!" : "All player Orblings defeated! Enemy wins!");
      setShowActionButtons(false);
      setActivePlayerOrbling(null);
      setIsTargeting(false);
      isProcessingTurnRef.current = false; // Release lock on game over
      isAutoProcessingCurrentActorRef.current = false;
      clearAllActionTimeouts();
      return true;
    }
    return newGameOverState !== null && newGameOverState === gameOver;
  }, [playerParty, enemyParty, gameOver, isGameLoaded, addLogMessage, clearAllActionTimeouts]);


  const handleNextTurn = useCallback(() => {
    clearAllActionTimeouts(); // Clear any lingering timeouts before proceeding
    isAutoProcessingCurrentActorRef.current = false; // Reset this flag

    if (checkGameOver()) { // This also releases isProcessingTurnRef if game over
      return;
    }

    setShowActionButtons(false);
    setActivePlayerOrbling(null);
    setIsTargeting(false);

    let currentQueue = [...turnQueue];
    currentQueue = currentQueue.filter(o => {
        const party = o.isPlayer ? playerParty : enemyParty;
        const liveVersion = party.find(pOrb => pOrb.id === o.id);
        return liveVersion && liveVersion.currentHp > 0;
    });

    if (currentQueue.length === 0 || currentQueue.every(o => o.currentHp <= 0)) {
        currentQueue = [...playerParty, ...enemyParty].filter(o => o.currentHp > 0).sort((a, b) => b.spd - a.spd);
        if (currentQueue.length === 0) {
            if (!checkGameOver()) { addLogMessage("No living orblings. Game should be over.");}
            isProcessingTurnRef.current = false; // Release lock
            return;
        }
        setTurnQueue(currentQueue);
        setCurrentTurnIndex(-1); // Reset for new round
        setRoundCount(prev => {
            const newRound = prev + 1;
            addLogMessage(`Round ${newRound} begins!`);
            return newRound;
        });
        // The main useEffect will pick up from here due to currentActorForDisplay change (or lack thereof)
    }

    let potentialNextIndex = currentTurnIndex;
    let actorFound = false;

    for (let i = 0; i < currentQueue.length * 2; i++) { // Iterate enough to cycle through
      potentialNextIndex = (potentialNextIndex + 1) % currentQueue.length;

      // If we've looped and are back at the start of a new round
      if (i > 0 && potentialNextIndex === 0 && i >= currentQueue.length && currentTurnIndex !== -1) {
         // This condition means we've cycled through all actors in the current queue
         // and might need to rebuild the queue if it's the start of a truly new round
         // (e.g., after currentTurnIndex was the last in previous queue)
         // This is now handled by the block above that rebuilds queue if empty.
      }

      const actorInQueue = currentQueue[potentialNextIndex];
      if (!actorInQueue) continue;

      const actorWithLatestStats = getOrblingWithLatestStats(actorInQueue);

      if (actorWithLatestStats && actorWithLatestStats.currentHp > 0) {
        setCurrentTurnIndex(potentialNextIndex);
        setCurrentActorForDisplay(actorWithLatestStats); // This triggers main useEffect
        actorFound = true;
        break;
      }
    }

    if (!actorFound) {
      if (!checkGameOver()) {addLogMessage("No suitable next actor found. Checking game over.");}
    }
    isProcessingTurnRef.current = false; // Release lock: ready for main useEffect to process new actor or game over
  }, [turnQueue, playerParty, enemyParty, currentTurnIndex, checkGameOver, getOrblingWithLatestStats, addLogMessage, clearAllActionTimeouts]);


  const handlePlayerAttack = useCallback((attacker: Orbling, target: Orbling) => {
    isAutoProcessingCurrentActorRef.current = false; // This specific auto-action sequence is done
    clearAllActionTimeouts(); // Clear any other stray timeouts

    const currentAttackerStats = getOrblingWithLatestStats(attacker);
    if (!currentAttackerStats || currentAttackerStats.currentHp <= 0) {
      addLogMessage(`${attacker.name} is defeated and cannot attack.`);
      setIsTargeting(false); setSelectedTarget(null); setShowActionButtons(false);
      // isProcessingTurnRef is still true, handleNextTurn will release it.
      if (!checkGameOver()) handleNextTurn();
      return;
    }

    const damage = Math.max(1, currentAttackerStats.atk - target.def);
    addLogMessage(`${currentAttackerStats.name} attacks ${target.name} for ${damage} damage!`);
    updateOrblingHPInParty(target.id, damage, target.isPlayer);

    setIsTargeting(false);
    setShowActionButtons(false);
    setSelectedTarget(null);

    if (checkGameOver()) { // checkGameOver will release isProcessingTurnRef if game over
      return;
    }
    
    playerActionTimeoutRef.current = setTimeout(() => {
      handleNextTurn();
    }, PLAYER_ACTION_DELAY);
  }, [addLogMessage, updateOrblingHPInParty, handleNextTurn, checkGameOver, getOrblingWithLatestStats, clearAllActionTimeouts]);


  const initiateAutoBattleForActor = useCallback((actor: Orbling) => {
    if (gameOver || actor.currentHp <= 0 || !actor.isPlayer || !isAutoBattleEnabled) {
      isProcessingTurnRef.current = false; // Release lock if cannot auto-battle
      if (!checkGameOver() && actor.isPlayer && actor.currentHp > 0) {
          // If it was supposed to be player's turn and auto-battle failed to start
          // ensure we fallback to manual or next turn.
          setShowActionButtons(true); // Fallback to manual
          setActivePlayerOrbling(actor);
          addLogMessage(`${actor.name}, select an action or enable auto-battle.`);
      } else if (!checkGameOver()) {
          handleNextTurn();
      }
      return;
    }

    // isProcessingTurnRef.current should have been set true by the caller (main useEffect or toggleAutoBattle)
    isAutoProcessingCurrentActorRef.current = true;
    addLogMessage(`Auto-Battle: ${actor.name} is taking action...`);
    setShowActionButtons(false);
    setIsTargeting(false);
    setSelectedTarget(null);

    const livingEnemies = enemyParty.filter(o => o.currentHp > 0);
    if (livingEnemies.length === 0) {
      addLogMessage("Auto-Battle: No living enemies to target.");
      isAutoProcessingCurrentActorRef.current = false;
      // isProcessingTurnRef is still true, handleNextTurn will release it
      if (!checkGameOver()) handleNextTurn();
      return;
    }
    const randomEnemyTarget = livingEnemies[Math.floor(Math.random() * livingEnemies.length)];

    clearAllActionTimeouts();
    autoBattleActionTimeoutRef.current = setTimeout(() => {
      const currentActorForAction = getOrblingWithLatestStats(actor);
      const currentTargetForAction = getOrblingWithLatestStats(randomEnemyTarget);

      if (currentActorForAction && currentActorForAction.currentHp > 0 &&
          currentTargetForAction && currentTargetForAction.currentHp > 0 &&
          isAutoBattleEnabled && isAutoProcessingCurrentActorRef.current // Ensure still relevant
          ) {
          handlePlayerAttack(currentActorForAction, currentTargetForAction);
      } else {
          addLogMessage(`Auto-battle for ${actor.name} aborted or target/actor state changed.`);
          isAutoProcessingCurrentActorRef.current = false;
          // isProcessingTurnRef is still true, handleNextTurn will release it
          if (!checkGameOver()) handleNextTurn();
      }
    }, AUTO_BATTLE_ACTION_DELAY);
  }, [enemyParty, addLogMessage, checkGameOver, handleNextTurn, handlePlayerAttack, getOrblingWithLatestStats, gameOver, isAutoBattleEnabled, clearAllActionTimeouts]);

  const handleEnemyTurn = useCallback((enemy: Orbling) => {
    clearAllActionTimeouts();
    const currentEnemyStats = getOrblingWithLatestStats(enemy);

    if (!currentEnemyStats || currentEnemyStats.currentHp <= 0 ) {
      addLogMessage(`${enemy.name} is defeated or unavailable.`);
      // isProcessingTurnRef is still true, handleNextTurn will release it
      if(!checkGameOver()) handleNextTurn();
      return;
    }

    const livingPlayerOrblings = playerParty.filter(o => o.currentHp > 0);
    if (livingPlayerOrblings.length === 0) {
      // isProcessingTurnRef is still true, checkGameOver will release it if game over
      if(!checkGameOver()) { /* Game over likely already handled */ }
      return;
    }

    const randomTarget = livingPlayerOrblings[Math.floor(Math.random() * livingPlayerOrblings.length)];
    const damage = Math.max(1, currentEnemyStats.atk - randomTarget.def);

    addLogMessage(`${currentEnemyStats.name} attacks ${randomTarget.name} for ${damage} damage!`);
    updateOrblingHPInParty(randomTarget.id, damage, true);

    if (checkGameOver()) { // checkGameOver will release isProcessingTurnRef if game over
        return;
    }
    
    enemyActionTimeoutRef.current = setTimeout(() => {
        handleNextTurn();
    }, ENEMY_ACTION_DELAY);
  }, [playerParty, addLogMessage, updateOrblingHPInParty, handleNextTurn, checkGameOver, getOrblingWithLatestStats, clearAllActionTimeouts]);

  const mapContextOrblingToBattleOrbling = useCallback((co: ContextPlayerOrbling): Orbling => {
    return {
      id: co.id, name: co.name, role: co.role, level: co.level,
      hp: co.stats.hp, maxHp: co.stats.hp, mp: co.stats.mp, maxMp: co.stats.mp,
      atk: co.stats.atk, def: co.stats.def, matk: co.stats.matk, mdef: co.stats.mdef, spd: co.stats.spd,
      isPlayer: true, currentHp: co.currentHp, currentMp: co.currentMp,
    };
  }, []);

  const initializeBattle = useCallback(() => {
    initialBattleSetupDoneRef.current = false;
    clearAllActionTimeouts();
    isProcessingTurnRef.current = false;
    isAutoProcessingCurrentActorRef.current = false;
    setIsAutoBattleEnabled(false); 

    setBattleOutcome(null);
    setBattleLog([]);

    const healthyActiveContextOrblings = contextPlayerOrblings.filter(
      co => co.isActivePartyMember && co.currentHp > 0
    );

    if (healthyActiveContextOrblings.length === 0 && isGameLoaded) {
        addLogMessage("No healthy active Orblings in your party!");
        toast({ title: "No Healthy Party Members", description: "Select healthy Orblings or rest your party.", variant: "destructive"});
        setPlayerParty([]); setEnemyParty([]); setTurnQueue([]); setCurrentTurnIndex(-1);
        setRoundCount(1); setActivePlayerOrbling(null); setSelectedTarget(null);
        setIsTargeting(false); setGameOver("enemy_win"); setShowActionButtons(false);
        setCurrentActorForDisplay(null);
        isProcessingTurnRef.current = false; // Ensure lock is released
        initialBattleSetupDoneRef.current = true;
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
      let role: string;
      let baseStats: Omit<OrblingStats, 'maxHp' | 'maxMp'>;
      let level: number;

      if (useL1Enemies) {
        role = "Basic Orbling";
        baseStats = ENEMY_L1_BASIC_ORBLING_STATS;
        level = 1;
      } else {
        role = POSSIBLE_ENEMY_ROLES_L3[Math.floor(Math.random() * POSSIBLE_ENEMY_ROLES_L3.length)];
        baseStats = ENEMY_L3_STATS_BY_ROLE[role] || ENEMY_L3_STATS_BY_ROLE["Basic Orbling"];
        level = 3;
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

    setCurrentTurnIndex(-1);
    setActivePlayerOrbling(null); setSelectedTarget(null); setIsTargeting(false);
    setShowActionButtons(false); setCurrentActorForDisplay(null);
    setGameOver(null); setRoundCount(1);
    addLogMessage("Battle started! Round 1 begins!");
    initialBattleSetupDoneRef.current = true;
    
    isProcessingTurnRef.current = true; // Acquire lock to start first turn processing
    handleNextTurn(); // This will set the first actor and release the lock
    return true;
  }, [contextPlayerOrblings, mapContextOrblingToBattleOrbling, addLogMessage, toast, isGameLoaded, currentAreaWins, clearAllActionTimeouts, handleNextTurn]);


  const onAttackClick = () => {
    if (gameOver || !activePlayerOrbling || activePlayerOrbling.currentHp <= 0 || isTargeting || isProcessingTurnRef.current || isAutoBattleEnabled) return;
    // isProcessingTurnRef will be acquired by onTargetSelect or if auto-battle takes over
    setIsTargeting(true);
    setShowActionButtons(false);
    addLogMessage(`${activePlayerOrbling.name}, select a target to attack.`);
  };

  const onTargetSelect = (target: Orbling) => {
    if (gameOver || !activePlayerOrbling || activePlayerOrbling.currentHp <= 0 || target.currentHp <= 0 || !isTargeting || isAutoBattleEnabled ) return;
    if (isProcessingTurnRef.current) {
        addLogMessage("Previous action still processing. Please wait.");
        return;
    }
    if (target.isPlayer === activePlayerOrbling.isPlayer) {
        addLogMessage("Cannot target your own team members for an attack!");
        return;
    }
    isProcessingTurnRef.current = true; // Acquire lock for manual action
    setSelectedTarget(target);
    handlePlayerAttack(activePlayerOrbling, target); // handlePlayerAttack will schedule handleNextTurn
  };

  const updateOrblingNameInBattle = useCallback((orblingId: number, newName: string) => {
    updateContextOrblingName(orblingId, newName);
    const nameTrimmed = newName.trim() || (playerParty.find(o=>o.id === orblingId) || enemyParty.find(o=>o.id === orblingId))?.name || "Orbling";

     setPlayerParty(prev => prev.map(o => o.id === orblingId ? {...o, name: nameTrimmed} : o));
     setEnemyParty(prev => prev.map(o => o.id === orblingId ? {...o, name: nameTrimmed} : o));
     setTurnQueue(prev => prev.map(o => o.id === orblingId ? {...o, name: nameTrimmed} : o));
     if(currentActorForDisplay?.id === orblingId) setCurrentActorForDisplay(prev => prev ? {...prev, name: nameTrimmed} : null);
     if(activePlayerOrbling?.id === orblingId) setActivePlayerOrbling(prev => prev ? {...prev, name: nameTrimmed} : null);
  }, [updateContextOrblingName, currentActorForDisplay, activePlayerOrbling, playerParty, enemyParty]);

  const toggleAutoBattle = useCallback(() => {
    setIsAutoBattleEnabled(prevAuto => {
      const newAutoState = !prevAuto;
      addLogMessage(`Auto-Battle ${newAutoState ? 'Enabled' : 'Disabled'}.`);

      if (newAutoState) {
        // If it's a player's turn, manual input is showing, and no processing is happening
        if (currentActorForDisplay && currentActorForDisplay.isPlayer &&
            currentActorForDisplay.currentHp > 0 &&
            showActionButtons && !isProcessingTurnRef.current && !isAutoProcessingCurrentActorRef.current && !gameOver) {
          isProcessingTurnRef.current = true; // Acquire lock
          setShowActionButtons(false); // Hide manual buttons
          initiateAutoBattleForActor(currentActorForDisplay);
        }
      } else { // Turning auto-battle OFF
        if (isAutoProcessingCurrentActorRef.current && autoBattleActionTimeoutRef.current) {
          // If an auto-battle action was in its pre-attack delay for the current player
          clearAllActionTimeouts();
          isAutoProcessingCurrentActorRef.current = false;
          isProcessingTurnRef.current = false; // Release lock
          if (currentActorForDisplay && currentActorForDisplay.isPlayer && currentActorForDisplay.currentHp > 0 && !gameOver) {
            setShowActionButtons(true); // Show manual buttons
            setActivePlayerOrbling(currentActorForDisplay); // Ensure active player is set for UI
            addLogMessage(`${currentActorForDisplay.name}, select an action.`);
          }
        }
      }
      return newAutoState;
    });
  }, [currentActorForDisplay, showActionButtons, gameOver, initiateAutoBattleForActor, addLogMessage, clearAllActionTimeouts]);

  // Main Turn Processing useEffect
  useEffect(() => {
    if (gameOver || !isGameLoaded || !initialBattleSetupDoneRef.current) {
      return;
    }

    if (isProcessingTurnRef.current) { // If a turn is already being processed, wait.
      return;
    }

    if (!currentActorForDisplay || turnQueue.length === 0 || currentActorForDisplay.currentHp <= 0) {
      // If no current actor, or queue is empty, or actor is defeated, try to advance.
      // This can happen if an actor was defeated outside their turn or at initialization.
      isProcessingTurnRef.current = true; // Acquire lock to prevent re-entry while handleNextTurn runs
      handleNextTurn();
      return;
    }
    
    // We have a valid, living currentActorForDisplay, and no other turn is processing.
    isProcessingTurnRef.current = true; // Acquire lock for this actor's turn.
    addLogMessage(`It's ${currentActorForDisplay.name}'s turn.`);

    if (currentActorForDisplay.isPlayer) {
      setActivePlayerOrbling(currentActorForDisplay);
      if (isAutoBattleEnabled) {
        initiateAutoBattleForActor(currentActorForDisplay); // This will handle its own timeouts
      } else {
        setShowActionButtons(true);
        isProcessingTurnRef.current = false; // Release lock to allow UI interaction / auto-battle takeover
      }
    } else { // Enemy turn
      setActivePlayerOrbling(null);
      setShowActionButtons(false);
      clearAllActionTimeouts(); // Clear any previous player timeouts
      enemyActionTimeoutRef.current = setTimeout(() => {
        // Re-fetch enemy from queue in case its stats changed (e.g., defeated by reflect)
        const actorFromQueueForEnemy = turnQueue.find(o => o.id === currentActorForDisplay.id);
        const stillCurrentEnemy = getOrblingWithLatestStats(actorFromQueueForEnemy);

        if (stillCurrentEnemy && stillCurrentEnemy.id === currentActorForDisplay.id && stillCurrentEnemy.currentHp > 0 && !stillCurrentEnemy.isPlayer) {
           handleEnemyTurn(stillCurrentEnemy);
        } else if (!gameOver) {
            addLogMessage(`Enemy ${currentActorForDisplay?.name || 'N/A'} cannot act. Advancing.`);
            // isProcessingTurnRef is still true, handleNextTurn will release it
            handleNextTurn();
        }
      }, ENEMY_ACTION_DELAY);
    }
  // Key dependencies: currentActorForDisplay triggers new turn evaluation.
  // gameOver stops all processing. isGameLoaded ensures data is ready.
  // playerParty & enemyParty changes (e.g. HP updates) are handled internally by functions that then call handleNextTurn.
  // isAutoBattleEnabled is read directly within the effect when it's a player's turn, not a dependency.
  }, [currentActorForDisplay, gameOver, isGameLoaded, playerParty, enemyParty, turnQueue, addLogMessage, handleNextTurn, getOrblingWithLatestStats, handleEnemyTurn, initiateAutoBattleForActor, clearAllActionTimeouts]);


  // Effect for battle rewards and saving state post-battle
  useEffect(() => {
    if (gameOver && initialBattleSetupDoneRef.current && !battleOutcome) {
      if (gameOver === "player_win") {
        incrementCurrentAreaWins();
        const participatingPlayerOrblings = playerParty.filter(p => initialPlayerPartyIdsRef.current.includes(p.id));
        if (participatingPlayerOrblings.length > 0) {
          const xpShare = XP_REWARD_PER_BATTLE;
          const rpShare = RP_REWARD_PER_BATTLE;
          const rewardsToAward = participatingPlayerOrblings.map(o => ({ orblingId: o.id, xpGained: xpShare, rpGained: rpShare }));
          const results = awardBattleRewards(rewardsToAward);
          setBattleOutcome({ totalXpAwarded: xpShare * participatingPlayerOrblings.length, totalRpAwarded: rpShare * participatingPlayerOrblings.length, individualResults: results });
        } else {
           addLogMessage("Victory, but no player Orblings were eligible for rewards.");
           setBattleOutcome({ totalXpAwarded: 0, totalRpAwarded: 0, individualResults: [] });
        }
      } else { setBattleOutcome(null); }

      initialPlayerPartyIdsRef.current.forEach(orblingId => {
        const contextOrbling = contextPlayerOrblings.find(co => co.id === orblingId);
        const battleVersion = playerParty.find(p => p.id === orblingId);

        // Use final HP/MP from battleParty if available, otherwise from context (if orbling wasn't in battleParty due to pre-defeat)
        const finalHp = battleVersion?.currentHp ?? contextOrbling?.currentHp ?? 0;
        const finalMp = battleVersion?.currentMp ?? contextOrbling?.currentMp ?? 0;

        updatePlayerOrblingBattleStats(orblingId, finalHp, finalMp);
      });
    }
  }, [gameOver, playerParty, awardBattleRewards, updatePlayerOrblingBattleStats, battleOutcome, contextPlayerOrblings, addLogMessage, incrementCurrentAreaWins]);

  // Effect to synchronize Orbling names if changed in context (e.g., via Orblings page)
  useEffect(() => {
    if (isGameLoaded && initialBattleSetupDoneRef.current) {
      let nameChangedInBattle = false;
      const updatedPlayerParty = playerParty.map(battleOrbling => {
        const contextOrbling = contextPlayerOrblings.find(co => co.id === battleOrbling.id);
        if (contextOrbling && battleOrbling.name !== contextOrbling.name) {
          nameChangedInBattle = true;
          return { ...battleOrbling, name: contextOrbling.name };
        }
        return battleOrbling;
      });

      if (nameChangedInBattle) {
        setPlayerParty(updatedPlayerParty);
        // Update turnQueue and currentActorForDisplay as well if names changed
        setTurnQueue(prevQueue => prevQueue.map(qOrbling => {
            if (qOrbling.isPlayer) {
                const contextOrbling = contextPlayerOrblings.find(co => co.id === qOrbling.id);
                return (contextOrbling && qOrbling.name !== contextOrbling.name) ? {...qOrbling, name: contextOrbling.name} : qOrbling;
            }
            return qOrbling;
        }));
         if (currentActorForDisplay?.isPlayer) {
            const contextMatch = contextPlayerOrblings.find(co => co.id === currentActorForDisplay.id);
            if (contextMatch && currentActorForDisplay.name !== contextMatch.name) {
                setCurrentActorForDisplay(prev => prev ? {...prev, name: contextMatch.name} : null);
            }
        }
         if (activePlayerOrbling?.isPlayer) { // Should match activePlayerOrbling to currentActorForDisplay ideally
            const contextMatch = contextPlayerOrblings.find(co => co.id === activePlayerOrbling.id);
             if (contextMatch && activePlayerOrbling.name !== contextMatch.name) {
                setActivePlayerOrbling(prev => prev ? {...prev, name: contextMatch.name} : null);
            }
         }
      }
    }
  }, [contextPlayerOrblings, isGameLoaded, playerParty, currentActorForDisplay, activePlayerOrbling]);


  const liveTurnQueueForDisplay = useMemo(() => {
      return turnQueue.map(qOrb => {
          const sourceParty = qOrb.isPlayer ? playerParty : enemyParty;
          const liveStatsOrb = sourceParty.find(o => o.id === qOrb.id);
          return liveStatsOrb ? {...liveStatsOrb} : qOrb; // Return a new object to ensure re-render
      }).filter(Boolean) as Orbling[];
  }, [turnQueue, playerParty, enemyParty]);

  // Cleanup all timeouts when the component unmounts or battle logic hook is re-evaluated.
  useEffect(() => {
    return () => {
      clearAllActionTimeouts();
    };
  }, [clearAllActionTimeouts]);


  return {
    playerParty, enemyParty, battleLog, turnQueue: liveTurnQueueForDisplay,
    activePlayerOrbling, selectedTarget, isTargeting, gameOver, battleOutcome,
    showActionButtons, roundCount, initializeBattle, onAttackClick, onTargetSelect,
    currentActorForDisplay, updateOrblingName: updateOrblingNameInBattle,
    isBattleReady: isGameLoaded && initialBattleSetupDoneRef.current && (playerParty.length > 0 || enemyParty.length > 0),
    isAutoBattleEnabled, toggleAutoBattle,
    isProcessingTurn: isProcessingTurnRef.current,
  };
}

