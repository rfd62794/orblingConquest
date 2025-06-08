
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


const ENEMY_L3_STATS_BY_ROLE: Record<string, Omit<OrblingStats, 'maxHp' | 'maxMp'>> = {
  "Knight":        { hp: 75, mp: 15, atk: 15, def: 30, matk: 5,  mdef: 15, spd: 8  },
  "Warrior":       { hp: 60, mp: 10, atk: 30, def: 20, matk: 3,  mdef: 8,  spd: 18 },
  "Archer":        { hp: 50, mp: 20, atk: 22, def: 12, matk: 10, mdef: 10, spd: 28 },
  "Mage":          { hp: 45, mp: 40, atk: 8,  def: 10, matk: 28, mdef: 22, spd: 12 },
  "Cleric":        { hp: 55, mp: 35, atk: 10, def: 15, matk: 15, mdef: 25, spd: 10 },
  "Basic Orbling": { hp: 50, mp: 20, atk: 18, def: 18, matk: 18, mdef: 18, spd: 18 },
};

const POSSIBLE_ENEMY_ROLES: string[] = ["Knight", "Warrior", "Archer", "Mage", "Cleric", "Basic Orbling"];

const XP_REWARD_PER_BATTLE = 75;
const RP_REWARD_PER_BATTLE = 15;


export function useBattleLogic() {
  const { gameData, updateOrblingName: updateContextOrblingName, updatePlayerOrblingBattleStats, awardBattleRewards, isGameLoaded } = useGameData();
  const { playerOrblings: contextPlayerOrblings } = gameData;
  const { toast } = useToast();

  // --- State ---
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

  // --- Refs for managing turn processing and battle state ---
  const isProcessingTurnRef = useRef(false);
  const isAutoProcessingCurrentActorRef = useRef(false);
  const initialBattleSetupDoneRef = useRef(false);
  const initialPlayerPartyIdsRef = useRef<number[]>([]);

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
    if (!initialBattleSetupDoneRef.current || (playerParty.length === 0 && enemyParty.length === 0 && turnQueue.length === 0 && !isGameLoaded)) {
        return false;
    }

    const livingPlayerOrblings = playerParty.filter(o => o.currentHp > 0);
    const livingEnemyOrblings = enemyParty.filter(o => o.currentHp > 0);
    let newGameOverState: "player_win" | "enemy_win" | null = null;

    if (playerParty.length > 0 && livingPlayerOrblings.length === 0) {
      if (gameOver !== "enemy_win") addLogMessage("All player Orblings defeated! Enemy wins!");
      newGameOverState = "enemy_win";
    } else if (enemyParty.length > 0 && livingEnemyOrblings.length === 0 && playerParty.length > 0) {
      if (gameOver !== "player_win") addLogMessage("All enemy Orblings defeated! Player wins!");
      newGameOverState = "player_win";
    } else if (playerParty.length === 0 && enemyParty.length > 0 && isGameLoaded && initialBattleSetupDoneRef.current) {
        if (gameOver !== "enemy_win") addLogMessage("No player Orblings available for battle! Enemy wins by default.");
        newGameOverState = "enemy_win";
    }

    if (newGameOverState && gameOver !== newGameOverState) {
      setGameOver(newGameOverState);
      setShowActionButtons(false);
      setActivePlayerOrbling(null);
      setIsTargeting(false);
      isProcessingTurnRef.current = false;
      isAutoProcessingCurrentActorRef.current = false;
      return true;
    }
    return newGameOverState !== null && newGameOverState === gameOver ;
  }, [playerParty, enemyParty, addLogMessage, gameOver, turnQueue.length, isGameLoaded]);

  const handleNextTurn = useCallback(() => {
    if (checkGameOver()) { // checkGameOver now also sets isProcessingTurnRef to false if game ends
        return;
    }

    // Ensure the lock is released if we are stuck or at the end of a sequence
    // This function is the primary releaser of the processing lock.
    isProcessingTurnRef.current = false;
    isAutoProcessingCurrentActorRef.current = false; // Reset this too for the next player actor

    if (turnQueue.length === 0 && (playerParty.length > 0 || enemyParty.length > 0)) {
      addLogMessage("Warning: Turn queue is empty but parties exist. Rebuilding queue.");
      const currentAllOrblings = [...playerParty, ...enemyParty].filter(o => o.currentHp > 0).sort((a, b) => b.spd - a.spd);
      setTurnQueue(currentAllOrblings);
      setCurrentTurnIndex(-1);
    } else if (turnQueue.length === 0) {
        addLogMessage("Battle cannot proceed: Turn queue and parties are empty.");
        if (!gameOver) setGameOver(playerParty.length === 0 && enemyParty.length > 0 ? "enemy_win" : "player_win");
        return;
    }

    let potentialNextIndex = currentTurnIndex;
    let newRoundAdvanced = false;
    let iterations = 0;
    const maxIterations = turnQueue.length * 2 + 5;
    let actorFound = false;

    while (iterations < maxIterations) {
        iterations++;
        potentialNextIndex = (potentialNextIndex + 1);

        if (potentialNextIndex >= turnQueue.length) {
            potentialNextIndex = 0;
            if (!newRoundAdvanced) {
                setRoundCount(prev => {
                    const newRound = prev + 1;
                    addLogMessage(`Round ${newRound} begins!`);
                    return newRound;
                });
                newRoundAdvanced = true;
            }
        }

        const actorInQueue = turnQueue[potentialNextIndex];
        if (!actorInQueue) {
            addLogMessage(`Error: Actor undefined at queue index ${potentialNextIndex}.`);
            continue;
        }

        const actorWithLatestStats = getOrblingWithLatestStats(actorInQueue);

        if (actorWithLatestStats && actorWithLatestStats.currentHp > 0) {
            setCurrentTurnIndex(potentialNextIndex);
            setCurrentActorForDisplay(actorWithLatestStats); // This will trigger the main useEffect
            addLogMessage(`It's ${actorWithLatestStats.name}'s turn.`);
            actorFound = true;
            break;
        }
    }

    if (!actorFound) {
        addLogMessage("No living Orblings found for the next turn after loop. Checking game over.");
        if (!gameOver && !checkGameOver()) {
            const anyPlayerAlive = playerParty.some(p => p.currentHp > 0);
            if (playerParty.length > 0 && !anyPlayerAlive) {
                setGameOver("enemy_win");
            } else if (enemyParty.length > 0 && playerParty.length > 0 && anyPlayerAlive && !enemyParty.some(e => e.currentHp > 0)) {
                setGameOver("player_win");
            } else {
                 addLogMessage("Stalemate or error determining next actor.");
            }
        }
    }
  }, [turnQueue, currentTurnIndex, roundCount, checkGameOver, getOrblingWithLatestStats, addLogMessage, playerParty, enemyParty, gameOver]);


  const handlePlayerAttack = useCallback((attacker: Orbling, target: Orbling) => {
    // isProcessingTurnRef is assumed to be true when this is called
    const currentAttackerStats = getOrblingWithLatestStats(attacker);
    if (!currentAttackerStats || currentAttackerStats.currentHp <= 0) {
      addLogMessage(`${attacker.name} is defeated and cannot attack.`);
      setIsTargeting(false); setSelectedTarget(null); setShowActionButtons(false); setActivePlayerOrbling(null);
      isAutoProcessingCurrentActorRef.current = false; // Reset if action aborted
      if (!checkGameOver()) handleNextTurn(); // checkGameOver will release main lock if game ends
      return;
    }

    const damage = Math.max(1, currentAttackerStats.atk - target.def);
    addLogMessage(`${currentAttackerStats.name} attacks ${target.name} for ${damage} damage!`);
    updateOrblingHPInParty(target.id, damage, target.isPlayer);

    setIsTargeting(false); // Reset targeting state
    setShowActionButtons(false);
    setSelectedTarget(null);

    const gameStillGoing = !checkGameOver();

    if (gameStillGoing) {
        const timeoutId = setTimeout(() => {
            // isAutoProcessingCurrentActorRef is reset *before* next turn for player auto
            // Main lock isProcessingTurnRef released by handleNextTurn
            handleNextTurn();
        }, 1000);
        return () => clearTimeout(timeoutId);
    } else {
        isAutoProcessingCurrentActorRef.current = false; // Ensure reset on game over
        // isProcessingTurnRef is handled by checkGameOver
    }
  }, [addLogMessage, updateOrblingHPInParty, handleNextTurn, checkGameOver, getOrblingWithLatestStats]);

  const handleEnemyTurn = useCallback((enemy: Orbling) => {
    // isProcessingTurnRef is assumed to be true
    const currentEnemyStats = getOrblingWithLatestStats(enemy);
    if (!currentEnemyStats || currentEnemyStats.currentHp <= 0 ) {
      addLogMessage(`${enemy.name} is defeated or unavailable for enemy turn.`);
      if(!checkGameOver()) handleNextTurn();
      return;
    }

    const livingPlayerOrblings = playerParty.filter(o => o.currentHp > 0);
    if (livingPlayerOrblings.length === 0) {
      if(!checkGameOver()) { /* Game over already handled or will be by check */ }
      return;
    }

    const randomTarget = livingPlayerOrblings[Math.floor(Math.random() * livingPlayerOrblings.length)];
    const damage = Math.max(1, currentEnemyStats.atk - randomTarget.def);

    addLogMessage(`${currentEnemyStats.name} attacks ${randomTarget.name} for ${damage} damage!`);
    updateOrblingHPInParty(randomTarget.id, damage, true);

    const gameStillGoing = !checkGameOver();

    if (gameStillGoing) {
        const timeoutId = setTimeout(() => {
            handleNextTurn();
        }, 1200); // Keep enemy delay
        return () => clearTimeout(timeoutId);
    }
    // isProcessingTurnRef handled by checkGameOver
  }, [playerParty, addLogMessage, updateOrblingHPInParty, handleNextTurn, checkGameOver, getOrblingWithLatestStats]);

  const mapContextOrblingToBattleOrbling = useCallback((co: ContextPlayerOrbling): Orbling => {
    return {
      id: co.id,
      name: co.name,
      role: co.role,
      level: co.level,
      hp: co.stats.hp,
      maxHp: co.stats.hp,
      mp: co.stats.mp,
      maxMp: co.stats.mp,
      atk: co.stats.atk,
      def: co.stats.def,
      matk: co.stats.matk,
      mdef: co.stats.mdef,
      spd: co.stats.spd,
      isPlayer: true,
      currentHp: co.currentHp,
      currentMp: co.currentMp,
    };
  }, []);

  const initializeBattle = useCallback(() => {
    initialBattleSetupDoneRef.current = false;
    isProcessingTurnRef.current = false;
    isAutoProcessingCurrentActorRef.current = false;
    setBattleOutcome(null);
    setBattleLog([]);

    const healthyActiveContextOrblings = contextPlayerOrblings.filter(
      co => co.isActivePartyMember && co.currentHp > 0
    );

    if (healthyActiveContextOrblings.length === 0 && isGameLoaded) {
        addLogMessage("No healthy active Orblings in your party!");
        toast({
            title: "No Healthy Party Members",
            description: "Select healthy Orblings or rest your party.",
            variant: "destructive",
        });
        setPlayerParty([]); setEnemyParty([]); setTurnQueue([]); setCurrentTurnIndex(-1);
        setRoundCount(1); setActivePlayerOrbling(null); setSelectedTarget(null);
        setIsTargeting(false); setGameOver(null); setShowActionButtons(false);
        setCurrentActorForDisplay(null);
        initialBattleSetupDoneRef.current = true;
        checkGameOver(); // This will set gameOver if appropriate and release lock
        return false;
    }

    const pPartyCandidates = healthyActiveContextOrblings.slice(0, 3);
    const pParty = pPartyCandidates.map(mapContextOrblingToBattleOrbling);
    initialPlayerPartyIdsRef.current = pParty.map(o => o.id);
    setPlayerParty(pParty);

    const eParty: Orbling[] = [];
    const usedEnemyNames: Set<string> = new Set();
    for (let i = 0; i < 3; i++) {
      const randomRoleIndex = Math.floor(Math.random() * POSSIBLE_ENEMY_ROLES.length);
      const role = POSSIBLE_ENEMY_ROLES[randomRoleIndex];
      const baseStats = ENEMY_L3_STATS_BY_ROLE[role];
      let enemyName = `Wild ${role}`;
      let nameSuffix = 1;
      while(usedEnemyNames.has(enemyName)) {
        enemyName = `Wild ${role} ${nameSuffix++}`;
      }
      usedEnemyNames.add(enemyName);
      eParty.push({
        id: 201 + i, name: enemyName, role: role, level: 3, ...baseStats,
        maxHp: baseStats.hp, maxMp: baseStats.mp, currentHp: baseStats.hp, currentMp: baseStats.mp, isPlayer: false,
      });
    }
    setEnemyParty(eParty);

    const allOrblingsForFirstTurn = [...pParty, ...eParty].filter(o => o.currentHp > 0).sort((a, b) => b.spd - a.spd);
    setTurnQueue(allOrblingsForFirstTurn);

    setCurrentTurnIndex(-1); // Will be advanced by handleNextTurn called below
    setActivePlayerOrbling(null); setSelectedTarget(null);
    setIsTargeting(false); setShowActionButtons(false); setCurrentActorForDisplay(null);
    setGameOver(null); setRoundCount(1);
    addLogMessage("Battle started! Round 1 begins!");
    initialBattleSetupDoneRef.current = true;

    handleNextTurn(); // Start the first turn processing
    return true;
  }, [contextPlayerOrblings, mapContextOrblingToBattleOrbling, addLogMessage, toast, isGameLoaded, checkGameOver, handleNextTurn]);


  const onAttackClick = () => {
    if (gameOver || !activePlayerOrbling || activePlayerOrbling.currentHp <= 0 || isTargeting || isProcessingTurnRef.current || isAutoProcessingCurrentActorRef.current) return;
    // Don't acquire lock here, let player choose target. UI interaction is allowed.
    setIsTargeting(true);
    setShowActionButtons(false);
    addLogMessage(`${activePlayerOrbling.name}, select a target to attack.`);
  };

  const onTargetSelect = (target: Orbling) => {
    if (gameOver || !activePlayerOrbling || activePlayerOrbling.currentHp <= 0 || target.currentHp <= 0 || !isTargeting || isAutoProcessingCurrentActorRef.current ) return;

    if (target.isPlayer === activePlayerOrbling.isPlayer) {
        addLogMessage("Cannot target your own team members for an attack!");
        return;
    }
    if (isProcessingTurnRef.current) { // Check if another action is already mid-flight
        addLogMessage("Battle engine is busy, please wait.");
        return;
    }
    isProcessingTurnRef.current = true; // Acquire lock for this manual action
    isAutoProcessingCurrentActorRef.current = false;
    setSelectedTarget(target);
    handlePlayerAttack(activePlayerOrbling, target);
  };

  const updateOrblingNameInBattle = useCallback((orblingId: number, newName: string) => {
    updateContextOrblingName(orblingId, newName);
     setPlayerParty(prev => prev.map(o => o.id === orblingId ? {...o, name: newName} : o));
     setEnemyParty(prev => prev.map(o => o.id === orblingId ? {...o, name: newName} : o));
     setTurnQueue(prev => prev.map(o => o.id === orblingId ? {...o, name: newName} : o));
     if(currentActorForDisplay?.id === orblingId) setCurrentActorForDisplay(prev => prev ? {...prev, name: newName} : null);
     if(activePlayerOrbling?.id === orblingId) setActivePlayerOrbling(prev => prev ? {...prev, name: newName} : null);
     if(selectedTarget?.id === orblingId) setSelectedTarget(prev => prev ? {...prev, name: newName} : null);
  }, [updateContextOrblingName, currentActorForDisplay, activePlayerOrbling, selectedTarget]);

  const toggleAutoBattle = useCallback(() => {
    setIsAutoBattleEnabled(prev => {
        const newState = !prev;
        addLogMessage(`Auto-Battle ${newState ? 'Enabled' : 'Disabled'}.`);
        if (!newState) {
            isAutoProcessingCurrentActorRef.current = false;
        }
        return newState;
    });
  }, [addLogMessage]);

  // --- Main Turn Processing Effect ---
  useEffect(() => {
    if (gameOver || !initialBattleSetupDoneRef.current || !isGameLoaded) {
      if (gameOver && isProcessingTurnRef.current) isProcessingTurnRef.current = false;
      if (gameOver && isAutoProcessingCurrentActorRef.current) isAutoProcessingCurrentActorRef.current = false;
      return;
    }

    if (isProcessingTurnRef.current) { // If a turn is already being processed, wait.
      return;
    }

    if (!currentActorForDisplay || turnQueue.length === 0) {
      if (initialBattleSetupDoneRef.current && (playerParty.length > 0 || enemyParty.length > 0) && !gameOver) {
         addLogMessage("No current actor or empty queue, attempting to advance turn.");
         handleNextTurn(); // This will try to find next actor and release lock if none found
      } else if (!gameOver) {
        addLogMessage("Battle setup incomplete or parties empty.");
        // isProcessingTurnRef is already false or will be handled by gameOver checks.
      }
      return;
    }

    isProcessingTurnRef.current = true; // Acquire lock: A turn is NOW being processed

    if (currentActorForDisplay.currentHp <= 0) {
      addLogMessage(`${currentActorForDisplay.name} is defeated. Advancing turn.`);
      if (activePlayerOrbling?.id === currentActorForDisplay.id) {
        setActivePlayerOrbling(null); setShowActionButtons(false);
      }
      handleNextTurn(); // This will release the lock
      return;
    }

    // --- Process Current Actor ---
    if (currentActorForDisplay.isPlayer) {
      setActivePlayerOrbling(currentActorForDisplay); // Update who is the active player

      if (isAutoBattleEnabled && !isTargeting) { // Check for auto-battle
        isAutoProcessingCurrentActorRef.current = true;
        addLogMessage(`${currentActorForDisplay.name} is auto-battling...`);
        setShowActionButtons(false);

        const playerActorForAuto = getOrblingWithLatestStats(currentActorForDisplay);
        if (!playerActorForAuto || playerActorForAuto.currentHp <= 0) {
            addLogMessage(`Auto-Battle: ${currentActorForDisplay.name} cannot act.`);
            isAutoProcessingCurrentActorRef.current = false;
            handleNextTurn(); // Release main lock
            return;
        }

        const livingEnemies = enemyParty.filter(o => o.currentHp > 0);
        if (livingEnemies.length === 0) {
          addLogMessage("Auto-Battle: No living enemies to target.");
          isAutoProcessingCurrentActorRef.current = false;
          if (!checkGameOver()) handleNextTurn(); // Release main lock
          return;
        }

        const randomEnemyTarget = livingEnemies[Math.floor(Math.random() * livingEnemies.length)];
        setSelectedTarget(randomEnemyTarget);

        const autoAttackTimeoutId = setTimeout(() => {
           const currentActorForAction = getOrblingWithLatestStats(playerActorForAuto);
           const currentTargetForAction = getOrblingWithLatestStats(randomEnemyTarget);

           isAutoProcessingCurrentActorRef.current = false; // Reset this specific flag *before* attack
           if (currentActorForAction && currentActorForAction.currentHp > 0 &&
               currentTargetForAction && currentTargetForAction.currentHp > 0) {
               handlePlayerAttack(currentActorForAction, currentTargetForAction);
           } else {
               addLogMessage("Auto-battle action aborted: Actor or Target became invalid during delay.");
               setIsTargeting(false); setSelectedTarget(null);
               handleNextTurn(); // Release main lock
           }
        }, 500);
        return () => clearTimeout(autoAttackTimeoutId);

      } else if (!isTargeting) { // Setup for manual player turn
        setShowActionButtons(true);
        isProcessingTurnRef.current = false; // Release lock to allow UI interaction
      } else { // Player is currently targeting (isTargeting === true)
        // Lock is managed by onTargetSelect, UI interaction ongoing
        isProcessingTurnRef.current = false; // Release lock to allow UI interaction
      }
    } else { // Enemy's turn
      setActivePlayerOrbling(null);
      setShowActionButtons(false);
      const enemyActionTimeoutId = setTimeout(() => {
        // Check lock *inside* timeout, as it might have been released if game ended during delay
        if (gameOver || !isProcessingTurnRef.current) {
             if(gameOver && isProcessingTurnRef.current) isProcessingTurnRef.current = false;
             if(gameOver && isAutoProcessingCurrentActorRef.current) isAutoProcessingCurrentActorRef.current = false;
             return;
        }
        // Re-fetch current actor from queue to ensure it's still their turn and valid
        const actorFromQueueForEnemy = turnQueue[currentTurnIndex];
        const stillCurrentEnemy = getOrblingWithLatestStats(actorFromQueueForEnemy);

        if (stillCurrentEnemy && stillCurrentEnemy.id === currentActorForDisplay.id && stillCurrentEnemy.currentHp > 0 && !stillCurrentEnemy.isPlayer) {
           handleEnemyTurn(stillCurrentEnemy);
        } else if (!gameOver) {
            addLogMessage(`Enemy ${currentActorForDisplay?.name || 'N/A'} cannot act (actor changed or defeated). Advancing turn.`);
            handleNextTurn(); // This releases the lock
        }
      }, 1200);
      return () => clearTimeout(enemyActionTimeoutId);
    }
  }, [currentActorForDisplay, gameOver, isGameLoaded, playerParty, enemyParty, turnQueue, currentTurnIndex, isTargeting, activePlayerOrbling, addLogMessage, checkGameOver, getOrblingWithLatestStats, handleEnemyTurn, handleNextTurn, handlePlayerAttack /* Removed isAutoBattleEnabled */ ]);


  // --- Effect for Auto-Battle Takeover ---
  useEffect(() => {
    if (
      isAutoBattleEnabled &&
      currentActorForDisplay &&
      currentActorForDisplay.isPlayer &&
      showActionButtons && // This means player is in manual selection phase
      !isTargeting &&
      !isProcessingTurnRef.current && // No other action is mid-flight
      !isAutoProcessingCurrentActorRef.current
    ) {
      addLogMessage(`Auto-Battle taking over for ${currentActorForDisplay.name}.`);
      isProcessingTurnRef.current = true; // Acquire main lock
      isAutoProcessingCurrentActorRef.current = true; // Set this actor's auto-timer flag
      setShowActionButtons(false); // Hide manual buttons

      const playerActorForAuto = getOrblingWithLatestStats(currentActorForDisplay);
      if (!playerActorForAuto || playerActorForAuto.currentHp <= 0) {
          addLogMessage(`Auto-Battle takeover: ${currentActorForDisplay.name} cannot act.`);
          isAutoProcessingCurrentActorRef.current = false;
          isProcessingTurnRef.current = false; // Release main lock as action aborted
          handleNextTurn(); // Try to advance
          return;
      }

      const livingEnemies = enemyParty.filter(o => o.currentHp > 0);
      if (livingEnemies.length === 0) {
        addLogMessage("Auto-Battle takeover: No living enemies to target.");
        isAutoProcessingCurrentActorRef.current = false;
        isProcessingTurnRef.current = false; // Release main lock
        if (!checkGameOver()) handleNextTurn(); // Try to advance
        return;
      }

      const randomEnemyTarget = livingEnemies[Math.floor(Math.random() * livingEnemies.length)];
      setSelectedTarget(randomEnemyTarget);

      const autoAttackTakeoverTimeoutId = setTimeout(() => {
         const currentActorForAction = getOrblingWithLatestStats(playerActorForAuto);
         const currentTargetForAction = getOrblingWithLatestStats(randomEnemyTarget);
         isAutoProcessingCurrentActorRef.current = false; // Reset *before* attack

         if (currentActorForAction && currentActorForAction.currentHp > 0 &&
             currentTargetForAction && currentTargetForAction.currentHp > 0) {
             handlePlayerAttack(currentActorForAction, currentTargetForAction); // Manages its own locks and next turn
         } else {
             addLogMessage("Auto-battle takeover action aborted: Actor or Target became invalid during delay.");
             setIsTargeting(false); setSelectedTarget(null);
             // isProcessingTurnRef.current should be released by handleNextTurn
             handleNextTurn();
         }
      }, 300);
      // No cleanup for this timeout, it's a one-shot to initiate the action.
      // The action itself (handlePlayerAttack) has its own timeout for post-action delay.
    }
  }, [isAutoBattleEnabled, currentActorForDisplay, showActionButtons, isTargeting, enemyParty, getOrblingWithLatestStats, handlePlayerAttack, addLogMessage, checkGameOver, handleNextTurn]);


  // --- Effect for Game Over ---
  useEffect(() => {
    if (gameOver && initialBattleSetupDoneRef.current && !battleOutcome) {
      if (gameOver === "player_win") {
        const participatingPlayerOrblings = playerParty.filter(p => initialPlayerPartyIdsRef.current.includes(p.id));
        if (participatingPlayerOrblings.length > 0) {
          const xpShare = Math.floor(XP_REWARD_PER_BATTLE / Math.max(1, participatingPlayerOrblings.length));
          const rpShare = Math.floor(RP_REWARD_PER_BATTLE / Math.max(1, participatingPlayerOrblings.length));

          const rewardsToAward = participatingPlayerOrblings.map(o => ({
            orblingId: o.id,
            xpGained: xpShare,
            rpGained: rpShare,
          }));

          const results = awardBattleRewards(rewardsToAward);
          setBattleOutcome({
            totalXpAwarded: XP_REWARD_PER_BATTLE,
            totalRpAwarded: RP_REWARD_PER_BATTLE,
            individualResults: results,
          });
        } else {
           addLogMessage("Victory, but no player Orblings were eligible for rewards.");
           setBattleOutcome({ totalXpAwarded: 0, totalRpAwarded: 0, individualResults: [] });
        }
      } else { // Enemy win
         setBattleOutcome(null);
      }
      // Persist final HP/MP for all original player party members
      initialPlayerPartyIdsRef.current.forEach(orblingId => {
        const battleVersion = playerParty.find(p => p.id === orblingId);
        if (battleVersion) {
          updatePlayerOrblingBattleStats(battleVersion.id, battleVersion.currentHp, battleVersion.currentMp);
        } else {
          // If not in battle party (e.g. defeated before battle started but was in active context party)
          // find from context and persist that (likely 0 HP or original HP if not involved)
          const contextVersion = contextPlayerOrblings.find(co => co.id === orblingId);
          if (contextVersion) {
             updatePlayerOrblingBattleStats(contextVersion.id, contextVersion.currentHp, contextVersion.currentMp);
          }
        }
      });
    }
  }, [gameOver, playerParty, awardBattleRewards, updatePlayerOrblingBattleStats, battleOutcome, contextPlayerOrblings, addLogMessage]);


  // --- Effect for Orbling Name Updates from Context ---
  useEffect(() => {
    if (isGameLoaded && initialBattleSetupDoneRef.current) {
      let nameChangedInBattle = false;
      const battlePlayerOrblingIds = playerParty.map(p => p.id);

      const updatedPlayerParty = playerParty.map(battleOrbling => {
        const contextOrbling = contextPlayerOrblings.find(co => co.id === battleOrbling.id);
        if (contextOrbling && battleOrbling.name !== contextOrbling.name) {
          nameChangedInBattle = true;
          return { ...battleOrbling, name: contextOrbling.name };
        }
        return battleOrbling;
      }).filter(p => battlePlayerOrblingIds.includes(p.id));

      if (nameChangedInBattle) {
        setPlayerParty(updatedPlayerParty);

        setTurnQueue(prevQueue => prevQueue.map(qOrbling => {
            if (qOrbling.isPlayer) {
                const contextOrbling = contextPlayerOrblings.find(co => co.id === qOrbling.id);
                if (contextOrbling && qOrbling.name !== contextOrbling.name) {
                    return {...qOrbling, name: contextOrbling.name};
                }
            }
            return qOrbling;
        }));
         if (currentActorForDisplay && currentActorForDisplay.isPlayer) {
            const contextMatch = contextPlayerOrblings.find(co => co.id === currentActorForDisplay.id);
            if (contextMatch && currentActorForDisplay.name !== contextMatch.name) {
                setCurrentActorForDisplay(prev => prev ? {...prev, name: contextMatch.name} : null);
            }
        }
        if (activePlayerOrbling) {
             const contextMatch = contextPlayerOrblings.find(co => co.id === activePlayerOrbling.id);
            if (contextMatch && activePlayerOrbling.name !== contextMatch.name) {
                setActivePlayerOrbling(prev => prev ? {...prev, name: contextMatch.name} : null);
            }
        }
      }
    }
  }, [contextPlayerOrblings, isGameLoaded, playerParty, activePlayerOrbling, currentActorForDisplay]);


  const liveTurnQueueForDisplay = useMemo(() => {
      return turnQueue.map(qOrb => {
          const sourceParty = qOrb.isPlayer ? playerParty : enemyParty;
          const liveStatsOrb = sourceParty.find(o => o.id === qOrb.id);
          return liveStatsOrb ? {...liveStatsOrb} : qOrb;
      }).filter(Boolean) as Orbling[];
  }, [turnQueue, playerParty, enemyParty]);


  return {
    playerParty,
    enemyParty,
    battleLog,
    turnQueue: liveTurnQueueForDisplay,
    activePlayerOrbling,
    selectedTarget,
    isTargeting,
    gameOver,
    battleOutcome,
    showActionButtons,
    roundCount,
    initializeBattle,
    onAttackClick,
    onTargetSelect,
    currentActorForDisplay,
    updateOrblingName: updateOrblingNameInBattle,
    isBattleReady: isGameLoaded && initialBattleSetupDoneRef.current && (playerParty.length > 0 || enemyParty.length > 0),
    isAutoBattleEnabled,
    toggleAutoBattle,
    isProcessingTurn: isProcessingTurnRef.current,
  };
}

    