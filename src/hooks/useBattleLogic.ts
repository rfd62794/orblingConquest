
"use client";

import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { useGameData, PlayerOrbling as ContextPlayerOrbling } from "@/contexts/GameDataContext";
import { useToast } from "@/hooks/use-toast";

export interface OrblingStats {
  hp: number; // Max HP
  maxHp: number; // Max HP explicit
  mp: number; // Max MP
  maxMp: number; // Max MP explicit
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
}

// Stats for Level 3 enemy Orblings by role
const ENEMY_L3_STATS_BY_ROLE: Record<string, Omit<OrblingStats, 'maxHp' | 'maxMp'>> = {
  "Knight":        { hp: 75, mp: 15, atk: 15, def: 30, matk: 5,  mdef: 15, spd: 8  },
  "Warrior":       { hp: 60, mp: 10, atk: 30, def: 20, matk: 3,  mdef: 8,  spd: 18 },
  "Archer":        { hp: 50, mp: 20, atk: 22, def: 12, matk: 10, mdef: 10, spd: 28 },
  "Mage":          { hp: 45, mp: 40, atk: 8,  def: 10, matk: 28, mdef: 22, spd: 12 },
  "Cleric":        { hp: 55, mp: 35, atk: 10, def: 15, matk: 15, mdef: 25, spd: 10 },
  "Basic Orbling": { hp: 50, mp: 20, atk: 18, def: 18, matk: 18, mdef: 18, spd: 18 },
};

const POSSIBLE_ENEMY_ROLES: string[] = ["Knight", "Warrior", "Archer", "Mage", "Cleric", "Basic Orbling"];


export function useBattleLogic() {
  const { gameData, updateOrblingName: updateContextOrblingName, updatePlayerOrblingBattleStats, isGameLoaded } = useGameData();
  const { playerOrblings: contextPlayerOrblings } = gameData;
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
  const [showActionButtons, setShowActionButtons] = useState(false);
  const [roundCount, setRoundCount] = useState(1);
  const [currentActorForDisplay, setCurrentActorForDisplay] = useState<Orbling | null>(null);

  const isProcessingTurnRef = useRef(false);
  const initialBattleSetupDoneRef = useRef(false);
  const [firstTurnProcessed, setFirstTurnProcessed] = useState(false);

  const addLogMessage = useCallback((message: string) => {
    setBattleLog(prev => [message, ...prev.slice(0, 49)]);
  }, []);

  const mapContextOrblingToBattleOrbling = useCallback((co: ContextPlayerOrbling): Orbling => {
    return {
      id: co.id,
      name: co.name,
      role: co.role,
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

  const getOrblingWithLatestStats = useCallback((orblingFromQueue: Orbling | undefined): Orbling | undefined => {
    if (!orblingFromQueue) return undefined;
    const sourceParty = orblingFromQueue.isPlayer ? playerParty : enemyParty;
    const foundOrbling = sourceParty.find(o => o.id === orblingFromQueue.id);
    return foundOrbling ? { ...foundOrbling } : undefined;
  }, [playerParty, enemyParty]);

  const checkGameOver = useCallback(() => {
    if (!initialBattleSetupDoneRef.current || (playerParty.length === 0 && enemyParty.length === 0)) {
        return false;
    }

    const livingPlayerOrblings = playerParty.filter(o => o.currentHp > 0);
    const livingEnemyOrblings = enemyParty.filter(o => o.currentHp > 0);

    let newGameOverState: "player_win" | "enemy_win" | null = null;

    if (playerParty.length > 0 && livingPlayerOrblings.length === 0) {
      if (gameOver !== "enemy_win") addLogMessage("All player Orblings defeated! Enemy wins!");
      newGameOverState = "enemy_win";
    } else if (enemyParty.length > 0 && livingEnemyOrblings.length === 0) {
      if (gameOver !== "player_win") addLogMessage("All enemy Orblings defeated! Player wins!");
      newGameOverState = "player_win";
    }

    if (newGameOverState) {
      setGameOver(current => current || newGameOverState);
      setShowActionButtons(false);
      setActivePlayerOrbling(null);
      setIsTargeting(false);
      if(isProcessingTurnRef.current) isProcessingTurnRef.current = false;
      return true;
    }
    return false;
  }, [playerParty, enemyParty, addLogMessage, gameOver]);


  useEffect(() => {
    if (gameOver && initialBattleSetupDoneRef.current) {
      playerParty.forEach(pOrbling => {
        if (pOrbling.isPlayer) {
          updatePlayerOrblingBattleStats(pOrbling.id, pOrbling.currentHp, pOrbling.currentMp);
        }
      });
    }
  }, [gameOver, playerParty, updatePlayerOrblingBattleStats]);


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

  const handleNextTurn = useCallback(() => {
    if (isProcessingTurnRef.current) return;
    if (checkGameOver()) {
        isProcessingTurnRef.current = false;
        return;
    }
    isProcessingTurnRef.current = true;

    if (turnQueue.length === 0 && (playerParty.length > 0 || enemyParty.length > 0)) {
      addLogMessage("Battle cannot proceed: Turn queue is empty but parties exist. Rebuilding queue.");
      const allOrblingsRebuild = [...playerParty, ...enemyParty].sort((a, b) => b.spd - a.spd);
      setTurnQueue(allOrblingsRebuild);
      setCurrentTurnIndex(-1); // Reset index as queue is new
    } else if (turnQueue.length === 0) {
        addLogMessage("Battle cannot proceed: Turn queue and parties are empty. (handleNextTurn)");
        if (!gameOver && !checkGameOver()) setGameOver("enemy_win");
        isProcessingTurnRef.current = false;
        return;
    }

    let potentialNextIndex = currentTurnIndex;
    let newRoundAdvanced = false;
    let iterations = 0;
    const maxIterations = turnQueue.length * 2 + 2; // Safety break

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
        if (!actorInQueue) continue; // Should not happen with valid queue

        const actorWithLatestStats = getOrblingWithLatestStats(actorInQueue);

        if (actorWithLatestStats && actorWithLatestStats.currentHp > 0) {
            setCurrentTurnIndex(potentialNextIndex);
            setCurrentActorForDisplay(actorWithLatestStats);
            isProcessingTurnRef.current = false;
            return; // Found next actor
        }
    }

    // If loop completes, means no living actor found after many attempts
    addLogMessage("No living Orblings found for the next turn after extensive search. Checking game over again.");
    if (!gameOver && !checkGameOver()) {
        // Fallback: if gameOver isn't set, determine based on remaining living orbs
        const anyPlayerAlive = playerParty.some(p => p.currentHp > 0);
        if (playerParty.length > 0 && !anyPlayerAlive) {
            setGameOver("enemy_win");
        } else if (enemyParty.length > 0 && playerParty.length > 0 && anyPlayerAlive && !enemyParty.some(e => e.currentHp > 0)) {
            setGameOver("player_win");
        } else {
            addLogMessage("Could not determine next actor, battle state unclear.");
            if(playerParty.length === 0 || !anyPlayerAlive) setGameOver("enemy_win"); // Default to enemy win if player party is gone
        }
    }
    isProcessingTurnRef.current = false;

  }, [turnQueue, currentTurnIndex, roundCount, checkGameOver, getOrblingWithLatestStats, addLogMessage, playerParty, enemyParty, gameOver]);

  const handleEnemyTurn = useCallback((enemy: Orbling) => {
    if (gameOver) {
      if(isProcessingTurnRef.current) isProcessingTurnRef.current = false;
      return;
    }
    // Ensure this enemy is actually the current actor
    if (isProcessingTurnRef.current && enemy.id !== (currentActorForDisplay ? currentActorForDisplay.id : -1) ) {
        return; // Not this enemy's turn to process, or already processing
    }
    isProcessingTurnRef.current = true;

    const currentEnemyStats = getOrblingWithLatestStats(enemy);
    if (!currentEnemyStats || currentEnemyStats.currentHp <= 0 ) {
      addLogMessage(`${enemy.name} is already defeated or unavailable.`);
      isProcessingTurnRef.current = false;
      if(!gameOver && initialBattleSetupDoneRef.current && firstTurnProcessed) handleNextTurn(); // Try to move to next turn if this one failed
      return;
    }

    const livingPlayerOrblings = playerParty.filter(o => o.currentHp > 0);
    if (livingPlayerOrblings.length === 0) {
      if(!checkGameOver()) { // Check and set game over if not already
         setGameOver("enemy_win");
      }
      isProcessingTurnRef.current = false;
      return;
    }

    const randomTarget = livingPlayerOrblings[Math.floor(Math.random() * livingPlayerOrblings.length)];
    const damage = Math.max(1, currentEnemyStats.atk - randomTarget.def); // Basic attack

    addLogMessage(`${currentEnemyStats.name} attacks ${randomTarget.name} for ${damage} damage!`);
    updateOrblingHPInParty(randomTarget.id, damage, true);

    const gameStillGoing = !checkGameOver(); // Check if game ended after this action

    if (gameStillGoing) {
        const timeoutId = setTimeout(() => {
            isProcessingTurnRef.current = false;
            handleNextTurn();
        }, 1200); // Delay before next turn
        return () => clearTimeout(timeoutId);
    } else {
         isProcessingTurnRef.current = false; // Game ended
    }
  }, [gameOver, playerParty, addLogMessage, updateOrblingHPInParty, handleNextTurn, checkGameOver, firstTurnProcessed, currentActorForDisplay, getOrblingWithLatestStats]);


  const initializeBattle = useCallback(() => {
    initialBattleSetupDoneRef.current = false;
    isProcessingTurnRef.current = false;

    const activeContextOrblingsRaw = contextPlayerOrblings.filter(co => co.isActivePartyMember && co.currentHp > 0);

    if (activeContextOrblingsRaw.length === 0 && isGameLoaded) {
        addLogMessage("No healthy active Orblings in your party! Please rest them or select healthy ones.");
        toast({
            title: "No Healthy Party Members",
            description: "Select healthy Orblings or rest your party in the Sanctuary.",
            variant: "destructive",
        });
        setPlayerParty([]);
        setEnemyParty([]); // Also clear enemy party if player party is invalid for battle
        setTurnQueue([]);
        setCurrentTurnIndex(-1);
        setRoundCount(1);
        setBattleLog(prev => ["Battle setup: No healthy player Orblings.", ...prev.slice(0,48)]);
        setActivePlayerOrbling(null);
        setSelectedTarget(null);
        setIsTargeting(false);
        setGameOver(null);
        setShowActionButtons(false);
        setCurrentActorForDisplay(null);
        setFirstTurnProcessed(false);
        initialBattleSetupDoneRef.current = true;
        return false; // Indicate battle could not be initialized properly
    }

    const activeContextOrblings = activeContextOrblingsRaw.slice(0, 3);

    const pParty = activeContextOrblings.map(mapContextOrblingToBattleOrbling);

    // Generate random enemy party
    const eParty: Orbling[] = [];
    const usedEnemyNames: Set<string> = new Set(); // To avoid duplicate names if roles repeat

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
        id: 201 + i, // Simple unique ID for enemies
        name: enemyName,
        role: role,
        level: 3,
        ...baseStats,
        maxHp: baseStats.hp,
        maxMp: baseStats.mp,
        currentHp: baseStats.hp,
        currentMp: baseStats.mp,
        isPlayer: false,
      });
    }

    setPlayerParty(pParty);
    setEnemyParty(eParty);

    const allOrblingsInitial = [...pParty, ...eParty].sort((a, b) => b.spd - a.spd);
    setTurnQueue(allOrblingsInitial);
    setCurrentTurnIndex(-1); // Will be advanced by useEffect or handleNextTurn
    setRoundCount(1);
    setBattleLog(["Battle started! Round 1 begins!"]);
    setActivePlayerOrbling(null);
    setSelectedTarget(null);
    setIsTargeting(false);
    setShowActionButtons(false);
    setCurrentActorForDisplay(null);
    setGameOver(null);
    setFirstTurnProcessed(false); // This will be set by the first turn useEffect

    initialBattleSetupDoneRef.current = true;
    return true; // Indicate battle initialized successfully
  }, [contextPlayerOrblings, mapContextOrblingToBattleOrbling, addLogMessage, toast, isGameLoaded]);


  // Effect to start the first turn after initialization
  useEffect(() => {
    if (initialBattleSetupDoneRef.current && !firstTurnProcessed && currentTurnIndex === -1 &&
        (playerParty.length > 0 || enemyParty.length > 0) && // Ensure parties are populated
        turnQueue.length > 0 && // Ensure turn queue is populated
        !gameOver) { // And game is not already over
      if (!isProcessingTurnRef.current) {
        handleNextTurn();
        setFirstTurnProcessed(true);
      }
    }
  }, [initialBattleSetupDoneRef.current, firstTurnProcessed, playerParty, enemyParty, turnQueue, gameOver, currentTurnIndex, handleNextTurn]);


  // Main turn processing effect
  useEffect(() => {
    if (!initialBattleSetupDoneRef.current || !firstTurnProcessed || turnQueue.length === 0) {
      return; // Don't process if not initialized, first turn not done, or queue empty
    }
     if (gameOver) {
        if(isProcessingTurnRef.current) isProcessingTurnRef.current = false; // Clear processing flag if game ends
        setShowActionButtons(false);
        setActivePlayerOrbling(null);
        setIsTargeting(false);
        return;
    }

    // If already processing a turn (e.g., player attack animation or enemy thinking), don't start new logic.
    if (isProcessingTurnRef.current && currentActorForDisplay?.isPlayer) {
      // If player is targeting, fine, player controls flow.
      // If player just acted, processing ref should be cleared by player action handler.
      if (!isTargeting) return; // If player is not targeting, means action is being processed or buttons shown.
    } else if (isProcessingTurnRef.current) {
        // If an enemy turn is being processed (due to setTimeout for AI), let it finish.
        return;
    }

    if (currentTurnIndex < 0 || currentTurnIndex >= turnQueue.length) {
        // Invalid index, try to get next turn if not already processing
        if (!gameOver && !isProcessingTurnRef.current) {
            handleNextTurn();
        }
        return;
    }

    const actorInQueue = turnQueue[currentTurnIndex];
    if (!actorInQueue) {
        // Should not happen if queue is valid
        if (!gameOver && !isProcessingTurnRef.current) { handleNextTurn(); }
        return;
    }

    // Get the most up-to-date stats for the actor from playerParty or enemyParty
    let actorToProcess = getOrblingWithLatestStats(actorInQueue);

    // If currentActorForDisplay is already set and matches the actor from queue, use it.
    // Otherwise, update currentActorForDisplay if needed.
    if (!actorToProcess || (currentActorForDisplay && actorToProcess.id !== currentActorForDisplay.id) ||
        (actorToProcess && currentActorForDisplay && (actorToProcess.currentHp !== currentActorForDisplay.currentHp || actorToProcess.name !== currentActorForDisplay.name)) ) {
        // If actor from queue is different or stats changed, update currentActorForDisplay and re-evaluate
        setCurrentActorForDisplay(actorToProcess);
        return; // Let the effect re-run with the updated currentActorForDisplay
    }

    // At this point, actorToProcess should be the same as currentActorForDisplay.
    // If currentActorForDisplay is null here, something is wrong.
    if (!currentActorForDisplay) {
      addLogMessage(`${actorInQueue.name} (from queue) not found or vanished. Skipping.`);
      if (!gameOver && !isProcessingTurnRef.current) {
        handleNextTurn();
      }
      return;
    }

    // If current actor is defeated, move to next turn
    if (currentActorForDisplay.currentHp <= 0) {
      addLogMessage(`${currentActorForDisplay.name} is defeated and cannot act.`);
      if (activePlayerOrbling?.id === currentActorForDisplay.id) {
        setActivePlayerOrbling(null); // Clear active player if it was this defeated one
        setShowActionButtons(false);
      }
      if (!gameOver && !isProcessingTurnRef.current) { // Ensure not already processing to avoid race condition
        handleNextTurn();
      }
      return;
    }

    // --- Actor is alive, proceed with turn logic ---

    if (currentActorForDisplay.isPlayer) {
      if (!isTargeting) { // Only set active player and show buttons if not already in targeting phase
        setActivePlayerOrbling(currentActorForDisplay);
        setShowActionButtons(true);
        addLogMessage(`Your Turn: ${currentActorForDisplay.name}. Select an action.`);
        if(isProcessingTurnRef.current) isProcessingTurnRef.current = false; // Player's turn, release processing lock
      } else {
         // Player is targeting, processing lock handled by attack/target select
         if(isProcessingTurnRef.current) isProcessingTurnRef.current = false;
      }
    } else { // Enemy's turn
      setActivePlayerOrbling(null); // Not player's turn
      setShowActionButtons(false);
      addLogMessage(`Enemy Turn: ${currentActorForDisplay.name} is thinking...`);

      // Ensure enemy turn logic only runs once for the current enemy
      const enemyActionTimeout = setTimeout(() => {
        if (gameOver || isProcessingTurnRef.current ) { // Check if game ended or another process started
             if(isProcessingTurnRef.current && gameOver) isProcessingTurnRef.current = false;
             return;
        }

        // Re-fetch the current actor to ensure it's still their turn and they are alive
        const stillCurrentActor = getOrblingWithLatestStats(turnQueue[currentTurnIndex]);
        if (stillCurrentActor && stillCurrentActor.id === currentActorForDisplay.id && stillCurrentActor.currentHp > 0 && !stillCurrentActor.isPlayer) {
           handleEnemyTurn(stillCurrentActor);
        } else if (!gameOver && !isProcessingTurnRef.current) {
            // If actor changed or defeated while "thinking", just move to next turn
            handleNextTurn();
        }
      }, 1200); // Enemy "thinking" time
      return () => clearTimeout(enemyActionTimeout); // Cleanup timeout if component unmounts or effect re-runs
    }
  }, [currentTurnIndex, turnQueue, gameOver, isTargeting, addLogMessage, handleNextTurn, firstTurnProcessed, currentActorForDisplay, activePlayerOrbling, getOrblingWithLatestStats, handleEnemyTurn, playerParty, enemyParty]);


  const handlePlayerAttack = useCallback((attacker: Orbling, target: Orbling) => {
    if (gameOver) {
        if(isProcessingTurnRef.current) isProcessingTurnRef.current = false;
        return;
    }
    const currentAttackerStats = getOrblingWithLatestStats(attacker); // Get latest stats for attacker
    if (!currentAttackerStats || currentAttackerStats.currentHp <= 0) {
      addLogMessage(`${attacker.name} is defeated and cannot attack.`);
      setIsTargeting(false);
      setSelectedTarget(null);
      setShowActionButtons(false); // Hide buttons as action failed or actor invalid
      setActivePlayerOrbling(null); // No active player if attacker is invalid
      if (!isProcessingTurnRef.current && !gameOver) { // If not already processing, try to advance turn
          handleNextTurn();
      } else if (isProcessingTurnRef.current && !gameOver) {
          // Processing will be cleared by handleNextTurn or game end
      }
      return;
    }

    if (isProcessingTurnRef.current) return; // Don't allow multiple attack processes simultaneously
    isProcessingTurnRef.current = true;

    const damage = Math.max(1, currentAttackerStats.atk - target.def); // Basic physical attack
    addLogMessage(`${currentAttackerStats.name} attacks ${target.name} for ${damage} damage!`);
    updateOrblingHPInParty(target.id, damage, target.isPlayer);

    setIsTargeting(false); // Reset targeting state
    setShowActionButtons(false); // Hide action buttons after action
    setActivePlayerOrbling(null); // Clear active player orbling
    setSelectedTarget(null); // Clear selected target

    const gameStillGoing = !checkGameOver(); // Check if game ended after this action

    if (gameStillGoing) {
        const timeoutId = setTimeout(() => {
            isProcessingTurnRef.current = false;
            handleNextTurn();
        }, 1000); // Short delay then move to next turn
        return () => clearTimeout(timeoutId);
    } else {
        // Game has ended
        if(isProcessingTurnRef.current) isProcessingTurnRef.current = false;
    }
  }, [gameOver, addLogMessage, updateOrblingHPInParty, handleNextTurn, checkGameOver, getOrblingWithLatestStats]);


  const onAttackClick = () => {
    if (gameOver || !activePlayerOrbling || activePlayerOrbling.currentHp <= 0 || isTargeting || isProcessingTurnRef.current) return;

    setIsTargeting(true);
    setShowActionButtons(false); // Hide main action buttons, show targeting UI
    addLogMessage(`${activePlayerOrbling.name}, select a target to attack.`);
  };

  const onTargetSelect = (target: Orbling) => {
    if (gameOver || !activePlayerOrbling || activePlayerOrbling.currentHp <= 0 || target.currentHp <= 0 || !isTargeting || isProcessingTurnRef.current ) return;

    if (target.isPlayer === activePlayerOrbling.isPlayer) {
        // Prevent targeting own team for attack
        addLogMessage("Cannot target your own team members for an attack!");
        return;
    }

    setSelectedTarget(target);
    handlePlayerAttack(activePlayerOrbling, target);
  };

  // Update Orbling names if changed in GameDataContext
  const updateOrblingNameInBattle = useCallback((orblingId: number, newName: string) => {
    // This is primarily for player orblings. Enemy names are fixed per battle.
    updateContextOrblingName(orblingId, newName);
    // The useEffect below will catch changes from context and update battle state.
  }, [updateContextOrblingName]);

  // Effect to sync names from context to battle state
  useEffect(() => {
    if (isGameLoaded && playerParty.length > 0 && contextPlayerOrblings.length > 0 && initialBattleSetupDoneRef.current) {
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
        // Also update names in turnQueue if present
        setTurnQueue(prevQueue => prevQueue.map(qOrbling => {
            const contextOrbling = contextPlayerOrblings.find(co => co.id === qOrbling.id);
            if (contextOrbling && qOrbling.isPlayer && qOrbling.name !== contextOrbling.name) {
                return {...qOrbling, name: contextOrbling.name};
            }
            return qOrbling;
        }));
        // Update currentActorForDisplay and activePlayerOrbling if their names changed
         if (currentActorForDisplay && currentActorForDisplay.isPlayer) {
            const contextMatch = contextPlayerOrblings.find(co => co.id === currentActorForDisplay.id);
            if (contextMatch && currentActorForDisplay.name !== contextMatch.name) {
                setCurrentActorForDisplay(prev => prev ? {...prev, name: contextMatch.name} : null);
            }
        }
        if (activePlayerOrbling) { // activePlayerOrbling is always a player orbling
             const contextMatch = contextPlayerOrblings.find(co => co.id === activePlayerOrbling.id);
            if (contextMatch && activePlayerOrbling.name !== contextMatch.name) {
                setActivePlayerOrbling(prev => prev ? {...prev, name: contextMatch.name} : null);
            }
        }
      }
    }
  }, [contextPlayerOrblings, playerParty, activePlayerOrbling, currentActorForDisplay, isGameLoaded]); // Dependencies for name sync

  // Memoized turn queue for display to prevent unnecessary re-renders if only order changes but content is same
  const liveTurnQueueForDisplay = useMemo(() => {
      return turnQueue.map(qOrb => {
          const liveStatsOrb = getOrblingWithLatestStats(qOrb);
          return liveStatsOrb ? {...liveStatsOrb} : null; // Return a new object to ensure reactivity if underlying stats change
      }).filter(Boolean) as Orbling[]; // Filter out nulls if any orbling vanishes (shouldn't happen in normal flow)
  }, [turnQueue, getOrblingWithLatestStats]); // Recompute only when turnQueue or underlying stats change


  return {
    playerParty,
    enemyParty,
    battleLog,
    turnQueue: liveTurnQueueForDisplay,
    activePlayerOrbling,
    selectedTarget,
    isTargeting,
    gameOver,
    showActionButtons,
    roundCount,
    initializeBattle,
    onAttackClick,
    onTargetSelect,
    currentActorForDisplay,
    updateOrblingName: updateOrblingNameInBattle,
    isBattleReady: isGameLoaded && initialBattleSetupDoneRef.current && (playerParty.length > 0 || enemyParty.length > 0)
  };
}

    