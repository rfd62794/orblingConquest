
"use client";

import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { useGameData, PlayerOrbling as ContextPlayerOrbling, LevelUpResult } from "@/contexts/GameDataContext";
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
  level: number; // Added for consistency if needed by battle logic directly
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
  const [firstTurnProcessed, setFirstTurnProcessed] = useState(false);
  const initialPlayerPartyIdsRef = useRef<number[]>([]); // To store IDs of player orblings at battle start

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

    if (newGameOverState && gameOver !== newGameOverState) { // Only set if state changes
      setGameOver(newGameOverState); // Changed to allow setting if different
      setShowActionButtons(false);
      setActivePlayerOrbling(null);
      setIsTargeting(false);
      if(isProcessingTurnRef.current) isProcessingTurnRef.current = false;
      return true;
    }
    return newGameOverState === gameOver; // Returns true if game is over (either newly or already)
  }, [playerParty, enemyParty, addLogMessage, gameOver]);


  useEffect(() => {
    if (gameOver && initialBattleSetupDoneRef.current && !battleOutcome) { // Process outcome only once
      if (gameOver === "player_win") {
        const participatingPlayerOrblings = playerParty.filter(p => initialPlayerPartyIdsRef.current.includes(p.id));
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
        }
      }
      // Persist final HP/MP for all player orblings, win or lose
      playerParty.forEach(pOrbling => {
        if (pOrbling.isPlayer) {
          updatePlayerOrblingBattleStats(pOrbling.id, pOrbling.currentHp, pOrbling.currentMp);
        }
      });
    }
  }, [gameOver, playerParty, awardBattleRewards, updatePlayerOrblingBattleStats, battleOutcome]);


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
      setCurrentTurnIndex(-1);
    } else if (turnQueue.length === 0) {
        addLogMessage("Battle cannot proceed: Turn queue and parties are empty. (handleNextTurn)");
        if (!gameOver && !checkGameOver()) setGameOver("enemy_win");
        isProcessingTurnRef.current = false;
        return;
    }

    let potentialNextIndex = currentTurnIndex;
    let newRoundAdvanced = false;
    let iterations = 0;
    const maxIterations = turnQueue.length * 2 + 2;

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
        if (!actorInQueue) continue;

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
        } else {
            addLogMessage("Could not determine next actor, battle state unclear.");
            if(playerParty.length === 0 || !anyPlayerAlive) setGameOver("enemy_win");
        }
    }
    isProcessingTurnRef.current = false;

  }, [turnQueue, currentTurnIndex, roundCount, checkGameOver, getOrblingWithLatestStats, addLogMessage, playerParty, enemyParty, gameOver]);

  const handleEnemyTurn = useCallback((enemy: Orbling) => {
    if (gameOver) {
      if(isProcessingTurnRef.current) isProcessingTurnRef.current = false;
      return;
    }
    if (isProcessingTurnRef.current && enemy.id !== (currentActorForDisplay ? currentActorForDisplay.id : -1) ) {
        return;
    }
    isProcessingTurnRef.current = true;

    const currentEnemyStats = getOrblingWithLatestStats(enemy);
    if (!currentEnemyStats || currentEnemyStats.currentHp <= 0 ) {
      addLogMessage(`${enemy.name} is already defeated or unavailable.`);
      isProcessingTurnRef.current = false;
      if(!gameOver && initialBattleSetupDoneRef.current && firstTurnProcessed) handleNextTurn();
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
  }, [gameOver, playerParty, addLogMessage, updateOrblingHPInParty, handleNextTurn, checkGameOver, firstTurnProcessed, currentActorForDisplay, getOrblingWithLatestStats]);


  const initializeBattle = useCallback(() => {
    initialBattleSetupDoneRef.current = false;
    isProcessingTurnRef.current = false;
    setBattleOutcome(null); // Reset battle outcome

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
        setBattleLog(prev => ["Battle setup: No healthy player Orblings.", ...prev.slice(0,48)]);
        setActivePlayerOrbling(null);
        setSelectedTarget(null);
        setIsTargeting(false);
        setGameOver(null);
        setShowActionButtons(false);
        setCurrentActorForDisplay(null);
        setFirstTurnProcessed(false);
        initialBattleSetupDoneRef.current = true;
        return false;
    }

    const activeContextOrblings = activeContextOrblingsRaw.slice(0, 3);
    const pParty = activeContextOrblings.map(mapContextOrblingToBattleOrbling);
    initialPlayerPartyIdsRef.current = pParty.map(o => o.id); // Store initial player IDs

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
        id: 201 + i,
        name: enemyName,
        role: role,
        level: 3, // Enemy level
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
    setCurrentTurnIndex(-1);
    setRoundCount(1);
    setBattleLog(["Battle started! Round 1 begins!"]);
    setActivePlayerOrbling(null);
    setSelectedTarget(null);
    setIsTargeting(false);
    setShowActionButtons(false);
    setCurrentActorForDisplay(null);
    setGameOver(null);
    setFirstTurnProcessed(false);

    initialBattleSetupDoneRef.current = true;
    return true;
  }, [contextPlayerOrblings, mapContextOrblingToBattleOrbling, addLogMessage, toast, isGameLoaded]);


  useEffect(() => {
    if (initialBattleSetupDoneRef.current && !firstTurnProcessed && currentTurnIndex === -1 &&
        (playerParty.length > 0 || enemyParty.length > 0) &&
        turnQueue.length > 0 &&
        !gameOver) {
      if (!isProcessingTurnRef.current) {
        handleNextTurn();
        setFirstTurnProcessed(true);
      }
    }
  }, [initialBattleSetupDoneRef.current, firstTurnProcessed, playerParty, enemyParty, turnQueue, gameOver, currentTurnIndex, handleNextTurn]);


  useEffect(() => {
    if (!initialBattleSetupDoneRef.current || !firstTurnProcessed || turnQueue.length === 0) {
      return;
    }
     if (gameOver) {
        if(isProcessingTurnRef.current) isProcessingTurnRef.current = false;
        setShowActionButtons(false);
        setActivePlayerOrbling(null);
        setIsTargeting(false);
        return;
    }

    if (isProcessingTurnRef.current && currentActorForDisplay?.isPlayer) {
      if (!isTargeting) return;
    } else if (isProcessingTurnRef.current) {
        return;
    }

    if (currentTurnIndex < 0 || currentTurnIndex >= turnQueue.length) {
        if (!gameOver && !isProcessingTurnRef.current) {
            handleNextTurn();
        }
        return;
    }

    const actorInQueue = turnQueue[currentTurnIndex];
    if (!actorInQueue) {
        if (!gameOver && !isProcessingTurnRef.current) { handleNextTurn(); }
        return;
    }

    let actorToProcess = getOrblingWithLatestStats(actorInQueue);

    if (!actorToProcess || (currentActorForDisplay && actorToProcess.id !== currentActorForDisplay.id) ||
        (actorToProcess && currentActorForDisplay && (actorToProcess.currentHp !== currentActorForDisplay.currentHp || actorToProcess.name !== currentActorForDisplay.name)) ) {
        setCurrentActorForDisplay(actorToProcess);
        return;
    }

    if (!currentActorForDisplay) {
      addLogMessage(`${actorInQueue.name} (from queue) not found or vanished. Skipping.`);
      if (!gameOver && !isProcessingTurnRef.current) {
        handleNextTurn();
      }
      return;
    }

    if (currentActorForDisplay.currentHp <= 0) {
      addLogMessage(`${currentActorForDisplay.name} is defeated and cannot act.`);
      if (activePlayerOrbling?.id === currentActorForDisplay.id) {
        setActivePlayerOrbling(null);
        setShowActionButtons(false);
      }
      if (!gameOver && !isProcessingTurnRef.current) {
        handleNextTurn();
      }
      return;
    }

    if (currentActorForDisplay.isPlayer) {
      if (!isTargeting) {
        setActivePlayerOrbling(currentActorForDisplay);
        setShowActionButtons(true);
        addLogMessage(`Your Turn: ${currentActorForDisplay.name}. Select an action.`);
        if(isProcessingTurnRef.current) isProcessingTurnRef.current = false;
      } else {
         if(isProcessingTurnRef.current) isProcessingTurnRef.current = false;
      }
    } else {
      setActivePlayerOrbling(null);
      setShowActionButtons(false);
      addLogMessage(`Enemy Turn: ${currentActorForDisplay.name} is thinking...`);

      const enemyActionTimeout = setTimeout(() => {
        if (gameOver || isProcessingTurnRef.current ) {
             if(isProcessingTurnRef.current && gameOver) isProcessingTurnRef.current = false;
             return;
        }

        const stillCurrentActor = getOrblingWithLatestStats(turnQueue[currentTurnIndex]);
        if (stillCurrentActor && stillCurrentActor.id === currentActorForDisplay.id && stillCurrentActor.currentHp > 0 && !stillCurrentActor.isPlayer) {
           handleEnemyTurn(stillCurrentActor);
        } else if (!gameOver && !isProcessingTurnRef.current) {
            handleNextTurn();
        }
      }, 1200);
      return () => clearTimeout(enemyActionTimeout);
    }
  }, [currentTurnIndex, turnQueue, gameOver, isTargeting, addLogMessage, handleNextTurn, firstTurnProcessed, currentActorForDisplay, activePlayerOrbling, getOrblingWithLatestStats, handleEnemyTurn, playerParty, enemyParty]);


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
      setShowActionButtons(false);
      setActivePlayerOrbling(null);
      if (!isProcessingTurnRef.current && !gameOver) {
          handleNextTurn();
      } else if (isProcessingTurnRef.current && !gameOver) {
      }
      return;
    }

    if (isProcessingTurnRef.current) return;
    isProcessingTurnRef.current = true;

    const damage = Math.max(1, currentAttackerStats.atk - target.def);
    addLogMessage(`${currentAttackerStats.name} attacks ${target.name} for ${damage} damage!`);
    updateOrblingHPInParty(target.id, damage, target.isPlayer);

    setIsTargeting(false);
    setShowActionButtons(false);
    setActivePlayerOrbling(null);
    setSelectedTarget(null);

    const gameStillGoing = !checkGameOver();

    if (gameStillGoing) {
        const timeoutId = setTimeout(() => {
            isProcessingTurnRef.current = false;
            handleNextTurn();
        }, 1000);
        return () => clearTimeout(timeoutId);
    } else {
        if(isProcessingTurnRef.current) isProcessingTurnRef.current = false;
    }
  }, [gameOver, addLogMessage, updateOrblingHPInParty, handleNextTurn, checkGameOver, getOrblingWithLatestStats]);


  const onAttackClick = () => {
    if (gameOver || !activePlayerOrbling || activePlayerOrbling.currentHp <= 0 || isTargeting || isProcessingTurnRef.current) return;
    setIsTargeting(true);
    setShowActionButtons(false);
    addLogMessage(`${activePlayerOrbling.name}, select a target to attack.`);
  };

  const onTargetSelect = (target: Orbling) => {
    if (gameOver || !activePlayerOrbling || activePlayerOrbling.currentHp <= 0 || target.currentHp <= 0 || !isTargeting || isProcessingTurnRef.current ) return;

    if (target.isPlayer === activePlayerOrbling.isPlayer) {
        addLogMessage("Cannot target your own team members for an attack!");
        return;
    }
    setSelectedTarget(target);
    handlePlayerAttack(activePlayerOrbling, target);
  };

  const updateOrblingNameInBattle = useCallback((orblingId: number, newName: string) => {
    updateContextOrblingName(orblingId, newName);
  }, [updateContextOrblingName]);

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
        setTurnQueue(prevQueue => prevQueue.map(qOrbling => {
            const contextOrbling = contextPlayerOrblings.find(co => co.id === qOrbling.id);
            if (contextOrbling && qOrbling.isPlayer && qOrbling.name !== contextOrbling.name) {
                return {...qOrbling, name: contextOrbling.name};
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
  }, [contextPlayerOrblings, playerParty, activePlayerOrbling, currentActorForDisplay, isGameLoaded]);

  const liveTurnQueueForDisplay = useMemo(() => {
      return turnQueue.map(qOrb => {
          const liveStatsOrb = getOrblingWithLatestStats(qOrb);
          return liveStatsOrb ? {...liveStatsOrb} : null;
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
    battleOutcome, // Expose battle outcome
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
