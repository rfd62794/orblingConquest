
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
const RP_REWARD_PER_BATTLE = 1;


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
  const [isAutoBattleEnabled, setIsAutoBattleEnabled] = useState(false);

  // Refs for managing processing states and timeouts
  const isProcessingTurnRef = useRef(false); // Primary lock: true if ANY turn action is processing
  const isAutoProcessingCurrentActorRef = useRef(false); // Specific lock for the current player actor's auto-battle delay
  const initialBattleSetupDoneRef = useRef(false);
  const initialPlayerPartyIdsRef = useRef<number[]>([]);
  
  const autoBattleActionTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const enemyActionTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const playerActionTimeoutRef = useRef<NodeJS.Timeout | null>(null);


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
    if (!initialBattleSetupDoneRef.current || (!playerParty.length && !enemyParty.length && !turnQueue.length && !isGameLoaded)) {
      return false;
    }

    const livingPlayerOrblings = playerParty.filter(o => o.currentHp > 0);
    const livingEnemyOrblings = enemyParty.filter(o => o.currentHp > 0);
    let newGameOverState: "player_win" | "enemy_win" | null = null;

    if (playerParty.length > 0 && livingPlayerOrblings.length === 0) {
      newGameOverState = "enemy_win";
    } else if (enemyParty.length > 0 && livingEnemyOrblings.length === 0 && playerParty.length > 0 && livingPlayerOrblings.length > 0) {
      newGameOverState = "player_win";
    } else if (playerParty.length === 0 && enemyParty.length > 0 && isGameLoaded && initialBattleSetupDoneRef.current) {
      newGameOverState = "enemy_win";
    }
    
    if (newGameOverState && gameOver !== newGameOverState) {
      setGameOver(newGameOverState);
      addLogMessage(newGameOverState === "player_win" ? "All enemy Orblings defeated! Player wins!" : "All player Orblings defeated! Enemy wins!");
      setShowActionButtons(false);
      setActivePlayerOrbling(null);
      setIsTargeting(false);
      isProcessingTurnRef.current = false;
      isAutoProcessingCurrentActorRef.current = false;
      if(autoBattleActionTimeoutRef.current) clearTimeout(autoBattleActionTimeoutRef.current);
      if(enemyActionTimeoutRef.current) clearTimeout(enemyActionTimeoutRef.current);
      if(playerActionTimeoutRef.current) clearTimeout(playerActionTimeoutRef.current);
      return true;
    }
    return newGameOverState !== null && newGameOverState === gameOver;
  }, [playerParty, enemyParty, gameOver, turnQueue.length, addLogMessage, isGameLoaded]);


  const handleNextTurn = useCallback(() => {
    if (checkGameOver()) {
      isProcessingTurnRef.current = false;
      return;
    }

    isAutoProcessingCurrentActorRef.current = false; 
    setShowActionButtons(false);
    setActivePlayerOrbling(null);
    setIsTargeting(false);

    let currentQueue = [...turnQueue];
    if (currentQueue.length === 0 || currentQueue.every(o => o.currentHp <= 0)) {
        addLogMessage("Turn queue empty or all defeated. Rebuilding for next round or checking game over.");
        currentQueue = [...playerParty, ...enemyParty].filter(o => o.currentHp > 0).sort((a, b) => b.spd - a.spd);
        setTurnQueue(currentQueue);
        if (currentQueue.length === 0) {
            if (!checkGameOver()) { // Double check if this was missed
                 const anyPlayerAlive = playerParty.some(p => p.currentHp > 0);
                 const anyEnemyAlive = enemyParty.some(e => e.currentHp > 0);
                 if (playerParty.length > 0 && !anyPlayerAlive && anyEnemyAlive) setGameOver("enemy_win");
                 else if (enemyParty.length > 0 && !anyEnemyAlive && anyPlayerAlive) setGameOver("player_win");
                 else if (!anyPlayerAlive && !anyEnemyAlive && (playerParty.length > 0 || enemyParty.length > 0)) {
                    addLogMessage("Stalemate or both parties defeated simultaneously.");
                    setGameOver(playerParty.length > 0 ? "enemy_win" : "player_win"); // Default to player loss if ambiguous
                 } else {
                    addLogMessage("No living Orblings found for the next turn. End of battle.");
                 }
            }
            isProcessingTurnRef.current = false;
            return;
        }
        setCurrentTurnIndex(-1); // Reset index for rebuilt queue
        setRoundCount(prev => {
            const newRound = prev + 1;
            addLogMessage(`Round ${newRound} begins!`);
            return newRound;
        });
    }
    
    let potentialNextIndex = currentTurnIndex;
    let actorFound = false;
    const maxIterations = currentQueue.length * 2 + 2; // Iterate at most twice through the queue
    
    for (let i = 0; i < maxIterations; i++) {
      potentialNextIndex = (potentialNextIndex + 1) % currentQueue.length;

      if (i > 0 && potentialNextIndex === 0 && i >= currentQueue.length) { // Completed a full loop
        setRoundCount(prev => {
            const newRound = prev + 1;
            addLogMessage(`Round ${newRound} begins!`);
            return newRound;
        });
        // Re-filter turn queue to ensure only living orblings are considered for the new round
        const livingOrblingsInQueue = currentQueue.filter(o => {
            const party = o.isPlayer ? playerParty : enemyParty;
            const liveVersion = party.find(pOrb => pOrb.id === o.id);
            return liveVersion && liveVersion.currentHp > 0;
        }).sort((a, b) => b.spd - a.spd);

        if (livingOrblingsInQueue.length === 0) {
            if (!checkGameOver()) addLogMessage("No living orblings for new round.");
            isProcessingTurnRef.current = false;
            return;
        }
        setTurnQueue(livingOrblingsInQueue);
        currentQueue = livingOrblingsInQueue; // Update local copy for this loop
        potentialNextIndex = 0; // Start from the beginning of the new queue
      }

      const actorInQueue = currentQueue[potentialNextIndex];
      if (!actorInQueue) continue;

      const actorWithLatestStats = getOrblingWithLatestStats(actorInQueue);

      if (actorWithLatestStats && actorWithLatestStats.currentHp > 0) {
        setCurrentTurnIndex(potentialNextIndex);
        setCurrentActorForDisplay(actorWithLatestStats);
        actorFound = true;
        break;
      }
    }
    
    if (!actorFound) {
      addLogMessage("No living actor found for the next turn. Checking game over.");
      if (!checkGameOver()) {
        const anyPlayerAlive = playerParty.some(p => p.currentHp > 0);
        if (playerParty.length > 0 && !anyPlayerAlive) setGameOver("enemy_win");
        else if (enemyParty.length > 0 && playerParty.length > 0 && anyPlayerAlive && !enemyParty.some(e => e.currentHp > 0)) setGameOver("player_win");
        else addLogMessage("Could not determine next actor. Battle may be stuck or over.");
      }
    }
    isProcessingTurnRef.current = false;
  }, [turnQueue, currentTurnIndex, checkGameOver, getOrblingWithLatestStats, addLogMessage, playerParty, enemyParty, gameOver]);


  const mapContextOrblingToBattleOrbling = useCallback((co: ContextPlayerOrbling): Orbling => {
    return {
      id: co.id, name: co.name, role: co.role, level: co.level,
      hp: co.stats.hp, maxHp: co.stats.hp, mp: co.stats.mp, maxMp: co.stats.mp,
      atk: co.stats.atk, def: co.stats.def, matk: co.stats.matk, mdef: co.stats.mdef, spd: co.stats.spd,
      isPlayer: true, currentHp: co.currentHp, currentMp: co.currentMp,
    };
  }, []);

  const handlePlayerAttack = useCallback((attacker: Orbling, target: Orbling) => {
    if (autoBattleActionTimeoutRef.current) clearTimeout(autoBattleActionTimeoutRef.current);
    isAutoProcessingCurrentActorRef.current = false; // Player action (auto or manual) is now committed

    const currentAttackerStats = getOrblingWithLatestStats(attacker);
    if (!currentAttackerStats || currentAttackerStats.currentHp <= 0) {
      addLogMessage(`${attacker.name} is defeated and cannot attack.`);
      setIsTargeting(false); setSelectedTarget(null);
      if(playerActionTimeoutRef.current) clearTimeout(playerActionTimeoutRef.current);
      if (!checkGameOver()) handleNextTurn();
      else isProcessingTurnRef.current = false; 
      return;
    }

    const damage = Math.max(1, currentAttackerStats.atk - target.def);
    addLogMessage(`${currentAttackerStats.name} attacks ${target.name} for ${damage} damage!`);
    updateOrblingHPInParty(target.id, damage, target.isPlayer);

    setIsTargeting(false);
    setShowActionButtons(false); 
    setSelectedTarget(null);

    if (checkGameOver()) {
        isProcessingTurnRef.current = false; 
        return;
    }

    if(playerActionTimeoutRef.current) clearTimeout(playerActionTimeoutRef.current);
    playerActionTimeoutRef.current = setTimeout(() => {
      handleNextTurn();
    }, 700); // Reduced delay
  }, [addLogMessage, updateOrblingHPInParty, handleNextTurn, checkGameOver, getOrblingWithLatestStats]);

  const initiateAutoBattleForActor = useCallback((actor: Orbling) => {
    if (gameOver || actor.currentHp <= 0 || !actor.isPlayer) return;

    addLogMessage(`${actor.name} is auto-battling...`);
    setShowActionButtons(false);
    setIsTargeting(false);
    setSelectedTarget(null);
    
    isProcessingTurnRef.current = true; 
    isAutoProcessingCurrentActorRef.current = true;

    const livingEnemies = enemyParty.filter(o => o.currentHp > 0);
    if (livingEnemies.length === 0) {
      addLogMessage("Auto-Battle: No living enemies to target.");
      isAutoProcessingCurrentActorRef.current = false;
      if (!checkGameOver()) handleNextTurn();
      else isProcessingTurnRef.current = false;
      return;
    }
    const randomEnemyTarget = livingEnemies[Math.floor(Math.random() * livingEnemies.length)];

    if(autoBattleActionTimeoutRef.current) clearTimeout(autoBattleActionTimeoutRef.current);
    autoBattleActionTimeoutRef.current = setTimeout(() => {
      const currentActorForAction = getOrblingWithLatestStats(actor);
      const currentTargetForAction = getOrblingWithLatestStats(randomEnemyTarget);

      if (currentActorForAction && currentActorForAction.currentHp > 0 &&
          currentTargetForAction && currentTargetForAction.currentHp > 0 &&
          isAutoBattleEnabled && isAutoProcessingCurrentActorRef.current) { 
          handlePlayerAttack(currentActorForAction, currentTargetForAction);
      } else {
          addLogMessage(`Auto-battle for ${actor.name} aborted (actor/target state changed or auto-battle disabled mid-delay).`);
          isAutoProcessingCurrentActorRef.current = false;
          if (!checkGameOver()) handleNextTurn(); // Ensure turn advances if action was aborted
          else isProcessingTurnRef.current = false;
      }
    }, 500);
  }, [enemyParty, addLogMessage, checkGameOver, handleNextTurn, handlePlayerAttack, getOrblingWithLatestStats, gameOver, isAutoBattleEnabled]);


  const handleEnemyTurn = useCallback((enemy: Orbling) => {
    if (enemyActionTimeoutRef.current) clearTimeout(enemyActionTimeoutRef.current);
    const currentEnemyStats = getOrblingWithLatestStats(enemy);

    if (!currentEnemyStats || currentEnemyStats.currentHp <= 0 ) {
      addLogMessage(`${enemy.name} is defeated or unavailable.`);
      if(!checkGameOver()) handleNextTurn();
      else isProcessingTurnRef.current = false; 
      return;
    }

    const livingPlayerOrblings = playerParty.filter(o => o.currentHp > 0);
    if (livingPlayerOrblings.length === 0) {
      if(!checkGameOver()) { /* Game over already handled */ }
      else isProcessingTurnRef.current = false;
      return;
    }

    const randomTarget = livingPlayerOrblings[Math.floor(Math.random() * livingPlayerOrblings.length)];
    const damage = Math.max(1, currentEnemyStats.atk - randomTarget.def);

    addLogMessage(`${currentEnemyStats.name} attacks ${randomTarget.name} for ${damage} damage!`);
    updateOrblingHPInParty(randomTarget.id, damage, true);

    if (checkGameOver()) {
        isProcessingTurnRef.current = false; 
        return;
    }
    
    if(enemyActionTimeoutRef.current) clearTimeout(enemyActionTimeoutRef.current);
    enemyActionTimeoutRef.current = setTimeout(() => {
        handleNextTurn();
    }, 500); // Reduced for snappier feel
  }, [playerParty, addLogMessage, updateOrblingHPInParty, handleNextTurn, checkGameOver, getOrblingWithLatestStats]);
  
  const initializeBattle = useCallback(() => {
    initialBattleSetupDoneRef.current = false;
    isProcessingTurnRef.current = false;
    isAutoProcessingCurrentActorRef.current = false;
    setIsAutoBattleEnabled(false); // Default auto-battle to OFF for new battles
    
    if(autoBattleActionTimeoutRef.current) clearTimeout(autoBattleActionTimeoutRef.current);
    if(enemyActionTimeoutRef.current) clearTimeout(enemyActionTimeoutRef.current);
    if(playerActionTimeoutRef.current) clearTimeout(playerActionTimeoutRef.current);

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
        initialBattleSetupDoneRef.current = true; 
        return false;
    }

    const pParty = healthyActiveContextOrblings.slice(0, 3).map(mapContextOrblingToBattleOrbling);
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
      while(usedEnemyNames.has(enemyName)) { enemyName = `Wild ${role} ${nameSuffix++}`; }
      usedEnemyNames.add(enemyName);
      eParty.push({
        id: 201 + i, name: enemyName, role: role, level: 3, ...baseStats,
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

    if (allOrblingsForFirstTurn.length > 0) {
      handleNextTurn();
    } else {
      addLogMessage("No participants to start the battle. Check initialization.");
      setGameOver("player_win"); 
    }
    return true;
  }, [contextPlayerOrblings, mapContextOrblingToBattleOrbling, addLogMessage, toast, isGameLoaded, handleNextTurn]);


  const onAttackClick = () => {
    if (gameOver || !activePlayerOrbling || activePlayerOrbling.currentHp <= 0 || isTargeting || isProcessingTurnRef.current || isAutoBattleEnabled) return;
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
    isProcessingTurnRef.current = true; 
    setSelectedTarget(target);
    handlePlayerAttack(activePlayerOrbling, target);
  };

  const updateOrblingNameInBattle = useCallback((orblingId: number, newName: string) => {
    updateContextOrblingName(orblingId, newName); 
    const nameTrimmed = newName.trim() || (playerParty.find(o=>o.id === orblingId) || enemyParty.find(o=>o.id === orblingId))?.name || "Orbling";

     setPlayerParty(prev => prev.map(o => o.id === orblingId ? {...o, name: nameTrimmed} : o));
     setEnemyParty(prev => prev.map(o => o.id === orblingId ? {...o, name: nameTrimmed} : o));
     setTurnQueue(prev => prev.map(o => o.id === orblingId ? {...o, name: nameTrimmed} : o));
     if(currentActorForDisplay?.id === orblingId) setCurrentActorForDisplay(prev => prev ? {...prev, name: nameTrimmed} : null);
     if(activePlayerOrbling?.id === orblingId) setActivePlayerOrbling(prev => prev ? {...prev, name: nameTrimmed} : null);
  }, [updateContextOrblingName, currentActorForDisplay, activePlayerOrbling]);


  const toggleAutoBattle = useCallback(() => {
    setIsAutoBattleEnabled(prevAuto => {
      const newAutoState = !prevAuto;
      addLogMessage(`Auto-Battle ${newAutoState ? 'Enabled' : 'Disabled'}.`);

      if (newAutoState) { 
        if (currentActorForDisplay && currentActorForDisplay.isPlayer &&
            showActionButtons && // Player is currently in manual selection phase
            !isProcessingTurnRef.current && !isAutoProcessingCurrentActorRef.current) {
          initiateAutoBattleForActor(currentActorForDisplay);
        }
      } else { // Turning auto-battle OFF
        if (isAutoProcessingCurrentActorRef.current) { 
          if (autoBattleActionTimeoutRef.current) {
            clearTimeout(autoBattleActionTimeoutRef.current);
            autoBattleActionTimeoutRef.current = null;
          }
          isAutoProcessingCurrentActorRef.current = false;
          // If an auto-action was pending for the current player, return to manual control
          if (currentActorForDisplay && currentActorForDisplay.isPlayer && currentActorForDisplay.currentHp > 0 && !gameOver) {
            setShowActionButtons(true);
            setActivePlayerOrbling(currentActorForDisplay); // Ensure active player is set for UI
            isProcessingTurnRef.current = false; // Allow UI interaction
          }
        }
      }
      return newAutoState;
    });
  }, [currentActorForDisplay, showActionButtons, initiateAutoBattleForActor, gameOver, addLogMessage]);


  // Main Turn Processing Effect: Decides who acts next and what they do.
  useEffect(() => {
    if (gameOver || !initialBattleSetupDoneRef.current || !isGameLoaded) return;
    if (isProcessingTurnRef.current) return; // Already processing a turn's action

    if (!currentActorForDisplay || turnQueue.length === 0) {
      if (initialBattleSetupDoneRef.current && (playerParty.length > 0 || enemyParty.length > 0) && !gameOver) {
        isProcessingTurnRef.current = true; // Acquire lock before calling handleNextTurn
        handleNextTurn();
      }
      return;
    }

    isProcessingTurnRef.current = true; // Acquire lock for the current actor's turn processing

    if (currentActorForDisplay.currentHp <= 0) {
      addLogMessage(`${currentActorForDisplay.name} is defeated. Advancing turn.`);
      if (activePlayerOrbling?.id === currentActorForDisplay.id) setActivePlayerOrbling(null);
      handleNextTurn();
      return;
    }

    addLogMessage(`It's ${currentActorForDisplay.name}'s turn.`);

    if (currentActorForDisplay.isPlayer) {
      setActivePlayerOrbling(currentActorForDisplay);
      if (isAutoBattleEnabled) {
        initiateAutoBattleForActor(currentActorForDisplay);
      } else {
        setShowActionButtons(true);
        isProcessingTurnRef.current = false; // Release lock to allow player interaction or auto-battle toggle
      }
    } else { // Enemy's turn
      setActivePlayerOrbling(null);
      setShowActionButtons(false);
      if(enemyActionTimeoutRef.current) clearTimeout(enemyActionTimeoutRef.current);
      enemyActionTimeoutRef.current = setTimeout(() => {
        const actorFromQueueForEnemy = turnQueue.find(o => o.id === currentActorForDisplay.id);
        const stillCurrentEnemy = getOrblingWithLatestStats(actorFromQueueForEnemy);

        if (stillCurrentEnemy && stillCurrentEnemy.id === currentActorForDisplay.id && stillCurrentEnemy.currentHp > 0 && !stillCurrentEnemy.isPlayer) {
           handleEnemyTurn(stillCurrentEnemy);
        } else if (!gameOver) {
            addLogMessage(`Enemy ${currentActorForDisplay?.name || 'N/A'} cannot act (state changed). Advancing.`);
            handleNextTurn(); // Make sure to call handleNextTurn here to release the lock eventually
        } else {
            isProcessingTurnRef.current = false; 
        }
      }, 100); // Short delay before enemy action
    }
  // Key dependencies for deciding current actor's action.
  // playerParty, enemyParty, turnQueue are state: their change means re-eval is needed.
  // Callbacks like addLogMessage, handleNextTurn etc. should be stable.
  }, [currentActorForDisplay, gameOver, isGameLoaded, turnQueue, playerParty, enemyParty, currentTurnIndex, // Added currentTurnIndex for full context
      addLogMessage, handleNextTurn, getOrblingWithLatestStats, handleEnemyTurn, initiateAutoBattleForActor, isAutoBattleEnabled, activePlayerOrbling]);


  // Cleanup timeouts on component unmount or full battle reset
  useEffect(() => {
    return () => {
      if(autoBattleActionTimeoutRef.current) clearTimeout(autoBattleActionTimeoutRef.current);
      if(enemyActionTimeoutRef.current) clearTimeout(enemyActionTimeoutRef.current);
      if(playerActionTimeoutRef.current) clearTimeout(playerActionTimeoutRef.current);
    };
  }, []);


  useEffect(() => {
    if (gameOver && initialBattleSetupDoneRef.current && !battleOutcome) {
      if (gameOver === "player_win") {
        const participatingPlayerOrblings = playerParty.filter(p => initialPlayerPartyIdsRef.current.includes(p.id) && p.currentHp > 0);
        if (participatingPlayerOrblings.length > 0) {
          const xpShare = Math.floor(XP_REWARD_PER_BATTLE / Math.max(1, participatingPlayerOrblings.length));
          const rpShare = Math.floor(RP_REWARD_PER_BATTLE / Math.max(1, participatingPlayerOrblings.length));
          const rewardsToAward = participatingPlayerOrblings.map(o => ({ orblingId: o.id, xpGained: xpShare, rpGained: rpShare }));
          const results = awardBattleRewards(rewardsToAward);
          setBattleOutcome({ totalXpAwarded: XP_REWARD_PER_BATTLE, totalRpAwarded: RP_REWARD_PER_BATTLE, individualResults: results });
        } else {
           addLogMessage("Victory, but no player Orblings were eligible for rewards.");
           setBattleOutcome({ totalXpAwarded: 0, totalRpAwarded: 0, individualResults: [] });
        }
      } else { setBattleOutcome(null); }

      initialPlayerPartyIdsRef.current.forEach(orblingId => {
        const battleVersion = playerParty.find(p => p.id === orblingId) || contextPlayerOrblings.find(co => co.id === orblingId && co.isActivePartyMember);
        if (battleVersion) {
            const finalHp = playerParty.find(p => p.id === orblingId)?.currentHp ?? (contextPlayerOrblings.find(co => co.id === orblingId)?.currentHp ?? 0);
            const finalMp = playerParty.find(p => p.id === orblingId)?.currentMp ?? (contextPlayerOrblings.find(co => co.id === orblingId)?.currentMp ?? 0);
            updatePlayerOrblingBattleStats(orblingId, finalHp, finalMp);
        }
      });
    }
  }, [gameOver, playerParty, awardBattleRewards, updatePlayerOrblingBattleStats, battleOutcome, contextPlayerOrblings, addLogMessage]);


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
         if (activePlayerOrbling?.isPlayer) {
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
          return liveStatsOrb ? {...liveStatsOrb} : qOrb; 
      }).filter(Boolean) as Orbling[];
  }, [turnQueue, playerParty, enemyParty]);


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

