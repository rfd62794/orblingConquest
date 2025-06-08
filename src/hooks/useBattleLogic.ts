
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

  const isProcessingTurnRef = useRef(false);
  const initialBattleSetupDoneRef = useRef(false);
  const [firstTurnProcessed, setFirstTurnProcessed] = useState(false); // Still useful to gate main useEffect
  const initialPlayerPartyIdsRef = useRef<number[]>([]);

  const addLogMessage = useCallback((message: string) => {
    setBattleLog(prev => [message, ...prev.slice(0, 49)]);
  }, []);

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
  
  const getOrblingWithLatestStats = useCallback((orblingFromQueue: Orbling | undefined): Orbling | undefined => {
    if (!orblingFromQueue) return undefined;
    // Prioritize checking current state first, then fallback to queue object if not found (though it should be)
    const sourceParty = orblingFromQueue.isPlayer ? playerParty : enemyParty;
    const foundOrblingInState = sourceParty.find(o => o.id === orblingFromQueue.id);
    return foundOrblingInState ? { ...foundOrblingInState } : { ...orblingFromQueue }; // Fallback to queue object if not in live state (should be rare)
  }, [playerParty, enemyParty]);


  const checkGameOver = useCallback(() => {
    if (!initialBattleSetupDoneRef.current || (playerParty.length === 0 && enemyParty.length === 0 && turnQueue.length === 0)) {
        return false;
    }

    const livingPlayerOrblings = playerParty.filter(o => o.currentHp > 0);
    const livingEnemyOrblings = enemyParty.filter(o => o.currentHp > 0);

    let newGameOverState: "player_win" | "enemy_win" | null = null;

    if (playerParty.length > 0 && livingPlayerOrblings.length === 0) {
      if (gameOver !== "enemy_win") addLogMessage("All player Orblings defeated! Enemy wins!");
      newGameOverState = "enemy_win";
    } else if (enemyParty.length > 0 && livingEnemyOrblings.length === 0 && playerParty.length > 0) { // ensure player party wasn't wiped first
      if (gameOver !== "player_win") addLogMessage("All enemy Orblings defeated! Player wins!");
      newGameOverState = "player_win";
    }

    if (newGameOverState && gameOver !== newGameOverState) {
      setGameOver(newGameOverState);
      setShowActionButtons(false);
      setActivePlayerOrbling(null);
      setIsTargeting(false);
      if(isProcessingTurnRef.current) isProcessingTurnRef.current = false;
      return true;
    }
    return newGameOverState !== null && newGameOverState === gameOver ;
  }, [playerParty, enemyParty, addLogMessage, gameOver, turnQueue.length]);


  useEffect(() => {
    if (gameOver && initialBattleSetupDoneRef.current && !battleOutcome) {
      if (gameOver === "player_win") {
        const participatingPlayerOrblings = playerParty.filter(p => initialPlayerPartyIdsRef.current.includes(p.id) && p.currentHp > 0); // Only reward living participants
        if (participatingPlayerOrblings.length > 0) {
          const xpShare = Math.floor(XP_REWARD_PER_BATTLE / participatingPlayerOrblings.length);
          const rpShare = Math.floor(RP_REWARD_PER_BATTLE / participatingPlayerOrblings.length);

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
           addLogMessage("Victory, but no player Orblings survived to receive rewards.");
           setBattleOutcome({ totalXpAwarded: 0, totalRpAwarded: 0, individualResults: [] });
        }
      } else {
         setBattleOutcome(null); // No rewards on loss
      }
      // Persist final HP/MP for all player orblings, win or lose
      const allPlayerOrblingsAtBattleStart = contextPlayerOrblings.filter(co => initialPlayerPartyIdsRef.current.includes(co.id));
      allPlayerOrblingsAtBattleStart.forEach(co => {
        const battleVersion = playerParty.find(p => p.id === co.id);
        if (battleVersion) {
          updatePlayerOrblingBattleStats(battleVersion.id, battleVersion.currentHp, battleVersion.currentMp);
        } else {
          // If orbling wasn't in final playerParty (e.g. somehow removed), update with its last known context state
          updatePlayerOrblingBattleStats(co.id, co.currentHp, co.currentMp);
        }
      });
    }
  }, [gameOver, playerParty, awardBattleRewards, updatePlayerOrblingBattleStats, battleOutcome, contextPlayerOrblings, addLogMessage]);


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
      addLogMessage("Warning: Turn queue is empty but parties exist. Rebuilding queue from current party states.");
      const currentAllOrblings = [...playerParty, ...enemyParty].sort((a, b) => b.spd - a.spd);
      setTurnQueue(currentAllOrblings);
      // This case implies something went wrong, reset turn index to re-evaluate from start of new queue
      setCurrentTurnIndex(-1); // This will re-trigger logic to find the very next based on new queue
      // It's crucial to not get into an infinite loop here.
      // The next iteration will pick up from index 0 of the rebuilt queue.
    } else if (turnQueue.length === 0) {
        addLogMessage("Battle cannot proceed: Turn queue and parties are empty. (handleNextTurn)");
        if (!gameOver) setGameOver("enemy_win"); // Default to enemy win if unclear
        isProcessingTurnRef.current = false;
        return;
    }

    let potentialNextIndex = currentTurnIndex;
    let newRoundAdvanced = false;
    let iterations = 0;
    const maxIterations = turnQueue.length * 2 + 5; // Increased margin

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
        if (!actorInQueue) { // Should not happen if turnQueue.length > 0
            addLogMessage(`Error: Actor undefined at queue index ${potentialNextIndex}. Queue length: ${turnQueue.length}`);
            continue; // Try next iteration
        }

        const actorWithLatestStats = getOrblingWithLatestStats(actorInQueue);

        if (actorWithLatestStats && actorWithLatestStats.currentHp > 0) {
            setCurrentTurnIndex(potentialNextIndex);
            setCurrentActorForDisplay(actorWithLatestStats);
            isProcessingTurnRef.current = false;
            return;
        }
    }

    addLogMessage("No living Orblings found for the next turn after extensive search. Checking game over again.");
    if (!gameOver && !checkGameOver()) {
        const anyPlayerAlive = playerParty.some(p => p.currentHp > 0);
        if (playerParty.length > 0 && !anyPlayerAlive) {
            setGameOver("enemy_win");
        } else if (enemyParty.length > 0 && playerParty.length > 0 && anyPlayerAlive && !enemyParty.some(e => e.currentHp > 0)) {
            setGameOver("player_win");
        } else if (playerParty.length === 0 && enemyParty.length > 0) {
            setGameOver("enemy_win"); // Player party wiped somehow before battle truly ended.
        }
         else {
            addLogMessage("Could not determine next actor, battle state unclear. Stalemate or error.");
            // Consider a draw or forcing an end if this state persists
             if(playerParty.length === 0 || !anyPlayerAlive) setGameOver("enemy_win");
        }
    }
    isProcessingTurnRef.current = false;
  }, [turnQueue, currentTurnIndex, roundCount, checkGameOver, getOrblingWithLatestStats, addLogMessage, playerParty, enemyParty, gameOver]);


  const handleEnemyTurn = useCallback((enemy: Orbling) => {
    if (gameOver || isProcessingTurnRef.current) {
      if(isProcessingTurnRef.current && gameOver) isProcessingTurnRef.current = false;
      return;
    }
    isProcessingTurnRef.current = true;

    const currentEnemyStats = getOrblingWithLatestStats(enemy); // Get fresh stats
    if (!currentEnemyStats || currentEnemyStats.currentHp <= 0 ) {
      addLogMessage(`${enemy.name} is already defeated or unavailable for enemy turn.`);
      isProcessingTurnRef.current = false;
      if(!gameOver) handleNextTurn();
      return;
    }

    const livingPlayerOrblings = playerParty.filter(o => o.currentHp > 0);
    if (livingPlayerOrblings.length === 0) {
      if(!checkGameOver()) {
         setGameOver("enemy_win");
      }
      isProcessingTurnRef.current = false;
      return;
    }

    const randomTarget = livingPlayerOrblings[Math.floor(Math.random() * livingPlayerOrblings.length)];
    const damage = Math.max(1, currentEnemyStats.atk - randomTarget.def);

    addLogMessage(`${currentEnemyStats.name} attacks ${randomTarget.name} for ${damage} damage!`);
    updateOrblingHPInParty(randomTarget.id, damage, true);

    const gameStillGoing = !checkGameOver();

    if (gameStillGoing) {
        const timeoutId = setTimeout(() => {
            isProcessingTurnRef.current = false;
            handleNextTurn();
        }, 1200);
        return () => clearTimeout(timeoutId);
    } else {
         isProcessingTurnRef.current = false;
    }
  }, [gameOver, playerParty, addLogMessage, updateOrblingHPInParty, handleNextTurn, checkGameOver, getOrblingWithLatestStats]);


  const initializeBattle = useCallback(() => {
    initialBattleSetupDoneRef.current = false;
    isProcessingTurnRef.current = false;
    setBattleOutcome(null);

    const activeContextOrblingsRaw = contextPlayerOrblings.filter(co => co.isActivePartyMember && co.currentHp > 0);

    if (activeContextOrblingsRaw.length === 0 && isGameLoaded) {
        addLogMessage("No healthy active Orblings in your party! Please rest them or select healthy ones.");
        toast({
            title: "No Healthy Party Members",
            description: "Select healthy Orblings or rest your party in the Sanctuary.",
            variant: "destructive",
        });
        setPlayerParty([]);
        setEnemyParty([]);
        setTurnQueue([]);
        setCurrentTurnIndex(-1);
        setRoundCount(1);
        setBattleLog(["Battle setup: No healthy player Orblings."]);
        setActivePlayerOrbling(null);
        setSelectedTarget(null);
        setIsTargeting(false);
        setGameOver(null);
        setShowActionButtons(false);
        setCurrentActorForDisplay(null);
        setFirstTurnProcessed(false); // Ensure this is reset
        initialBattleSetupDoneRef.current = true; // Mark setup as done even if failed for player
        return false; // Indicate failure to initialize properly
    }

    const activeContextOrblings = activeContextOrblingsRaw.slice(0, 3);
    const pParty = activeContextOrblings.map(mapContextOrblingToBattleOrbling);
    initialPlayerPartyIdsRef.current = pParty.map(o => o.id);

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

    setPlayerParty(pParty);
    setEnemyParty(eParty);
    
    const allOrblingsForFirstTurn = [...pParty, ...eParty].sort((a, b) => b.spd - a.spd);
    setTurnQueue(allOrblingsForFirstTurn);

    // Reset states before determining first actor
    setCurrentTurnIndex(-1);
    setActivePlayerOrbling(null);
    setSelectedTarget(null);
    setIsTargeting(false);
    setShowActionButtons(false);
    setCurrentActorForDisplay(null);
    setGameOver(null);
    setRoundCount(1); // Set round count before first actor message

    // Determine first actor directly
    let firstActor: Orbling | undefined = undefined;
    let firstActorIndex = -1;
    for (let i = 0; i < allOrblingsForFirstTurn.length; i++) {
        if (allOrblingsForFirstTurn[i].currentHp > 0) {
            firstActor = allOrblingsForFirstTurn[i];
            firstActorIndex = i;
            break;
        }
    }

    if (firstActor) {
        setCurrentTurnIndex(firstActorIndex);
        setCurrentActorForDisplay(firstActor);
        setBattleLog([`Battle started! Round 1 begins! It's ${firstActor.name}'s turn.`]);
        setFirstTurnProcessed(true); // Signal that first actor determination is done
    } else {
        addLogMessage("Error: No living actors found at the start of battle. All participants are defeated.");
        setBattleLog([`Battle started! Round 1 begins! ...but no one can act.`]);
        setGameOver(pParty.length > 0 ? "enemy_win" : "player_win"); // If player party existed, they lost. If not, they won by default (edge case).
        setFirstTurnProcessed(true); // Still mark as processed to avoid loops
    }
    
    initialBattleSetupDoneRef.current = true;
    return true;
  }, [contextPlayerOrblings, mapContextOrblingToBattleOrbling, addLogMessage, toast, isGameLoaded]);


  // Main effect for handling actor turns. This runs when currentActorForDisplay changes, or other dependencies.
  useEffect(() => {
    if (!initialBattleSetupDoneRef.current || !firstTurnProcessed || turnQueue.length === 0) {
      if (gameOver && isProcessingTurnRef.current) isProcessingTurnRef.current = false;
      return;
    }

     if (gameOver) {
        if(isProcessingTurnRef.current) isProcessingTurnRef.current = false;
        setShowActionButtons(false);
        setActivePlayerOrbling(null);
        setIsTargeting(false);
        return;
    }

    // If already processing something (like an enemy's delayed turn or player's attack animation)
    // and it's a player's turn but they are not yet targeting, let existing process complete.
    if (isProcessingTurnRef.current && currentActorForDisplay?.isPlayer && !isTargeting) {
      return;
    } else if (isProcessingTurnRef.current) { // General processing lock
        return;
    }
    
    if (!currentActorForDisplay) {
      // This can happen if handleNextTurn couldn't find anyone *after* the first turn was processed.
      addLogMessage(`Current actor is null, but first turn was processed. Advancing turn.`);
      if (!isProcessingTurnRef.current && !gameOver) {
        handleNextTurn();
      }
      return;
    }

    if (currentActorForDisplay.currentHp <= 0) {
      addLogMessage(`${currentActorForDisplay.name} is defeated and cannot act. Advancing turn.`);
      if (activePlayerOrbling?.id === currentActorForDisplay.id) {
        setActivePlayerOrbling(null);
        setShowActionButtons(false);
      }
      if (!isProcessingTurnRef.current && !gameOver) {
        handleNextTurn();
      }
      return;
    }

    // At this point, currentActorForDisplay is valid and alive.
    if (currentActorForDisplay.isPlayer) {
      if (!isTargeting) { // Not targeting, so it's player's action phase
        setActivePlayerOrbling(currentActorForDisplay);
        setShowActionButtons(true);
        // addLogMessage is now part of initializeBattle or handleNextTurn for whose turn it is.
        // No need to log it again here unless it's a specific action prompt.
        if(isProcessingTurnRef.current) isProcessingTurnRef.current = false;
      } else {
         if(isProcessingTurnRef.current) isProcessingTurnRef.current = false;
      }
    } else { // Enemy's turn
      setActivePlayerOrbling(null);
      setShowActionButtons(false);
      // addLogMessage already handled by handleNextTurn or initializeBattle for whose turn.
      // addLogMessage(`Enemy Turn: ${currentActorForDisplay.name} is thinking...`); // Redundant if logged by handleNextTurn

      const enemyActionTimeout = setTimeout(() => {
        if (gameOver || isProcessingTurnRef.current ) {
             if(isProcessingTurnRef.current && gameOver) isProcessingTurnRef.current = false;
             return;
        }
        // Re-fetch current actor stats using its presence in the turn queue at currentTurnIndex
        const actorFromQueueForEnemy = turnQueue[currentTurnIndex];
        const stillCurrentActor = getOrblingWithLatestStats(actorFromQueueForEnemy);

        if (stillCurrentActor && stillCurrentActor.id === currentActorForDisplay.id && stillCurrentActor.currentHp > 0 && !stillCurrentActor.isPlayer) {
           handleEnemyTurn(stillCurrentActor);
        } else if (!gameOver && !isProcessingTurnRef.current) {
            addLogMessage(`Enemy ${currentActorForDisplay.name} cannot act or changed. Advancing turn.`);
            handleNextTurn();
        }
      }, 1200);
      return () => clearTimeout(enemyActionTimeout);
    }
  }, [currentTurnIndex, turnQueue, gameOver, isTargeting, addLogMessage, handleNextTurn, firstTurnProcessed, currentActorForDisplay, activePlayerOrbling, getOrblingWithLatestStats, handleEnemyTurn]);


  const handlePlayerAttack = useCallback((attacker: Orbling, target: Orbling) => {
    if (gameOver) {
        if(isProcessingTurnRef.current) isProcessingTurnRef.current = false;
        return;
    }
    const currentAttackerStats = getOrblingWithLatestStats(attacker);
    if (!currentAttackerStats || currentAttackerStats.currentHp <= 0) {
      addLogMessage(`${attacker.name} is defeated and cannot attack.`);
      setIsTargeting(false);
      setSelectedTarget(null);
      setShowActionButtons(false); // Ensure buttons are hidden if attacker is suddenly defeated
      setActivePlayerOrbling(null); // Clear active player
      if (!isProcessingTurnRef.current && !gameOver) {
          handleNextTurn(); // Move to next turn
      }
      return;
    }

    if (isProcessingTurnRef.current) return; // Don't allow multiple attacks simultaneously
    isProcessingTurnRef.current = true;

    const damage = Math.max(1, currentAttackerStats.atk - target.def);
    addLogMessage(`${currentAttackerStats.name} attacks ${target.name} for ${damage} damage!`);
    updateOrblingHPInParty(target.id, damage, target.isPlayer);

    setIsTargeting(false);
    setShowActionButtons(false); // Hide actions after attack resolution
    // setActivePlayerOrbling(null); // Active player becomes null after their turn.
    setSelectedTarget(null);

    const gameStillGoing = !checkGameOver();

    if (gameStillGoing) {
        const timeoutId = setTimeout(() => {
            isProcessingTurnRef.current = false; // Release lock before next turn
            handleNextTurn();
        }, 1000); // Delay before next turn starts
        return () => clearTimeout(timeoutId);
    } else {
        isProcessingTurnRef.current = false; // Release lock if game over
    }
  }, [gameOver, addLogMessage, updateOrblingHPInParty, handleNextTurn, checkGameOver, getOrblingWithLatestStats]);


  const onAttackClick = () => {
    if (gameOver || !activePlayerOrbling || activePlayerOrbling.currentHp <= 0 || isTargeting || isProcessingTurnRef.current) return;
    setIsTargeting(true);
    setShowActionButtons(false); // Hide action buttons while targeting
    addLogMessage(`${activePlayerOrbling.name}, select a target to attack.`);
  };

  const onTargetSelect = (target: Orbling) => {
    if (gameOver || !activePlayerOrbling || activePlayerOrbling.currentHp <= 0 || target.currentHp <= 0 || !isTargeting || isProcessingTurnRef.current ) return;

    if (target.isPlayer === activePlayerOrbling.isPlayer) {
        addLogMessage("Cannot target your own team members for an attack!");
        return;
    }
    setSelectedTarget(target); // Show selection briefly
    handlePlayerAttack(activePlayerOrbling, target);
    // ActivePlayerOrbling will be cleared by handlePlayerAttack/handleNextTurn indirectly
  };

  const updateOrblingNameInBattle = useCallback((orblingId: number, newName: string) => {
    updateContextOrblingName(orblingId, newName);
    // No need to update playerParty/turnQueue here directly for name, GameDataContext handles source
    // However, currentActorForDisplay and activePlayerOrbling might need refresh if they are the one renamed.
    // This is handled by useEffect reacting to contextPlayerOrblings changing.
     setPlayerParty(prev => prev.map(o => o.id === orblingId ? {...o, name: newName} : o));
     setEnemyParty(prev => prev.map(o => o.id === orblingId ? {...o, name: newName} : o)); // if enemies could be renamed
     setTurnQueue(prev => prev.map(o => o.id === orblingId ? {...o, name: newName} : o));
     if(currentActorForDisplay?.id === orblingId) setCurrentActorForDisplay(prev => prev ? {...prev, name: newName} : null);
     if(activePlayerOrbling?.id === orblingId) setActivePlayerOrbling(prev => prev ? {...prev, name: newName} : null);

  }, [updateContextOrblingName, currentActorForDisplay, activePlayerOrbling]);


  useEffect(() => {
    if (isGameLoaded && initialBattleSetupDoneRef.current) { // Only run if battle setup is done
      let nameChangedInBattle = false;
      const battlePlayerOrblingIds = playerParty.map(p => p.id);

      const updatedPlayerParty = playerParty.map(battleOrbling => {
        const contextOrbling = contextPlayerOrblings.find(co => co.id === battleOrbling.id);
        if (contextOrbling && battleOrbling.name !== contextOrbling.name) {
          nameChangedInBattle = true;
          return { ...battleOrbling, name: contextOrbling.name };
        }
        return battleOrbling;
      }).filter(p => battlePlayerOrblingIds.includes(p.id)); // Ensure only existing orblings are updated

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
  }, [contextPlayerOrblings, isGameLoaded]); // Removed playerParty from deps to avoid loop, context is source of truth for names

  const liveTurnQueueForDisplay = useMemo(() => {
      return turnQueue.map(qOrb => {
          const liveStatsOrb = getOrblingWithLatestStats(qOrb);
          return liveStatsOrb ? {...liveStatsOrb} : qOrb; // Fallback to qOrb if somehow not found
      }).filter(Boolean) as Orbling[];
  }, [turnQueue, getOrblingWithLatestStats]);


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
    isBattleReady: isGameLoaded && initialBattleSetupDoneRef.current && (playerParty.length > 0 || enemyParty.length > 0)
  };
}

