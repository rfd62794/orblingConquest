
"use client";

import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { useGameData, PlayerOrbling as ContextPlayerOrbling } from "@/contexts/GameDataContext";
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
  imageUrl: string;
  imageHint: string;
  isPlayer: boolean;
  currentHp: number;
  currentMp: number;
}

const initialEnemyPartyData: Omit<Orbling, 'isPlayer' | 'currentHp' | 'currentMp'>[] = [
  { id: 101, name: "Gruntling", role: "Basic Orbling", hp: 70, maxHp: 70, mp: 10, maxMp: 10, atk: 20, def: 10, matk: 5, mdef: 5, spd: 10, imageUrl: "https://placehold.co/80x80.png", imageHint: "basic monster sprite" },
  { id: 102, name: "Rockhide", role: "Knight Orbling", hp: 150, maxHp: 150, mp: 20, maxMp: 20, atk: 30, def: 35, matk: 5, mdef: 30, spd: 5, imageUrl: "https://placehold.co/80x80.png", imageHint: "rock tank sprite" },
  { id: 103, name: "Shadowfang", role: "Warrior Orbling", hp: 90, maxHp: 90, mp: 15, maxMp: 15, atk: 45, def: 25, matk: 10, mdef: 10, spd: 30, imageUrl: "https://placehold.co/80x80.png", imageHint: "shadow wolf sprite" },
];


export function useBattleLogic() {
  const { gameData, updateOrblingName: updateContextOrblingName, isGameLoaded } = useGameData();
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
      imageUrl: co.imageUrl,
      imageHint: co.imageHint,
      isPlayer: true,
      currentHp: co.stats.hp,
      currentMp: co.stats.mp,
    };
  }, []);

  const getOrblingWithLatestStats = useCallback((orblingFromQueue: Orbling | undefined): Orbling | undefined => {
    if (!orblingFromQueue) return undefined;
    const sourceParty = orblingFromQueue.isPlayer ? playerParty : enemyParty;
    const foundOrbling = sourceParty.find(o => o.id === orblingFromQueue.id);
    return foundOrbling ? { ...foundOrbling } : undefined;
  }, [playerParty, enemyParty]);


  const checkGameOver = useCallback(() => {
    if (gameOver) return true;

    if (!initialBattleSetupDoneRef.current || (playerParty.length === 0 && enemyParty.length === 0 && contextPlayerOrblings.filter(co => co.isActivePartyMember).length > 0) ) {
        return false;
    }

    const livingPlayerOrblings = playerParty.filter(o => o.currentHp > 0);
    const livingEnemyOrblings = enemyParty.filter(o => o.currentHp > 0);

    if (playerParty.length > 0 && livingPlayerOrblings.length === 0) {
      addLogMessage("All player Orblings defeated! Enemy wins!");
      setGameOver("enemy_win");
      setShowActionButtons(false);
      setActivePlayerOrbling(null);
      isProcessingTurnRef.current = false;
      return true;
    }
    if (enemyParty.length > 0 && livingEnemyOrblings.length === 0) {
      addLogMessage("All enemy Orblings defeated! Player wins!");
      setGameOver("player_win");
      setShowActionButtons(false);
      setActivePlayerOrbling(null);
      isProcessingTurnRef.current = false;
      return true;
    }
    return false;
  }, [playerParty, enemyParty, gameOver, addLogMessage, contextPlayerOrblings]);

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
    isProcessingTurnRef.current = true;

    if (checkGameOver()) {
      isProcessingTurnRef.current = false;
      return;
    }

    if (turnQueue.length === 0 && (playerParty.length > 0 || enemyParty.length > 0)) {
      addLogMessage("Battle cannot proceed: Turn queue is empty but parties exist. Rebuilding queue.");
      const allOrblingsRebuild = [...playerParty, ...enemyParty].sort((a, b) => b.spd - a.spd);
      setTurnQueue(allOrblingsRebuild);
      // If turnQueue was indeed empty, currentTurnIndex might be invalid. Resetting:
      setCurrentTurnIndex(-1); // Will cause the loop below to start from 0 or advance round
      // No immediate return, let the loop below try to find the next actor with the rebuilt queue.
    } else if (turnQueue.length === 0) {
        addLogMessage("Battle cannot proceed: Turn queue and parties are empty. (handleNextTurn)");
        isProcessingTurnRef.current = false;
        if (!checkGameOver()) setGameOver("enemy_win"); // Or some draw state if applicable
        return;
    }

    let potentialNextIndex = currentTurnIndex;
    let newRoundAdvanced = false;
    let iterations = 0;

    while (iterations < turnQueue.length * 2 + 2) { // Increased iteration cap slightly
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
    if (!checkGameOver()) {
        setGameOver(playerParty.some(p => p.currentHp > 0) ? "enemy_win" : "player_win"); // Guess based on remaining player health
    }
    isProcessingTurnRef.current = false;

  }, [turnQueue, currentTurnIndex, roundCount, checkGameOver, getOrblingWithLatestStats, addLogMessage, playerParty, enemyParty]);


  const initializeBattle = useCallback(() => {
    isProcessingTurnRef.current = true;

    const activeContextOrblings = contextPlayerOrblings
        .filter(co => co.isActivePartyMember)
        .slice(0, 3);

    if (activeContextOrblings.length === 0) {
        addLogMessage("No active Orblings in your party! Please select up to 3 Orblings for battle.");
        toast({
            title: "No Active Party",
            description: "Please select up to 3 Orblings in the 'Collection' tab to start a battle.",
            variant: "destructive",
        });
        setPlayerParty([]);
        const ePartySetup = initialEnemyPartyData.map(o => ({ ...o, currentHp: o.hp, currentMp: o.mp, isPlayer: false }));
        setEnemyParty(ePartySetup);
        setTurnQueue(ePartySetup.length > 0 ? ePartySetup.sort((a, b) => b.spd - a.spd) : []);

        setCurrentTurnIndex(-1);
        setRoundCount(1);
        setBattleLog(prev => ["Battle setup: No player Orblings. Waiting for enemy actions or party update.", ...prev.slice(0,48)]);
        setActivePlayerOrbling(null);
        setSelectedTarget(null);
        setIsTargeting(false);
        setGameOver(null); // Not game over yet, just no player side
        setShowActionButtons(false);
        setCurrentActorForDisplay(null);
        setFirstTurnProcessed(false);
        initialBattleSetupDoneRef.current = true;
        isProcessingTurnRef.current = false;
        return;
    }

    const pParty = activeContextOrblings.map(mapContextOrblingToBattleOrbling);
    const eParty = initialEnemyPartyData.map(o => ({ ...o, currentHp: o.hp, currentMp: o.mp, isPlayer: false }));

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
    setGameOver(null);
    setShowActionButtons(false);
    setCurrentActorForDisplay(null);
    setFirstTurnProcessed(false);

    initialBattleSetupDoneRef.current = true;
    isProcessingTurnRef.current = false;
  }, [contextPlayerOrblings, mapContextOrblingToBattleOrbling, addLogMessage, toast]);

  useEffect(() => {
    if (isGameLoaded && !initialBattleSetupDoneRef.current) {
      initializeBattle();
    }
  }, [isGameLoaded, initializeBattle]);

  useEffect(() => {
    if (initialBattleSetupDoneRef.current && !firstTurnProcessed &&
        (playerParty.length > 0 || enemyParty.length > 0) &&
        turnQueue.length > 0 &&
        !gameOver && currentTurnIndex === -1) {

      if (!isProcessingTurnRef.current) {
        isProcessingTurnRef.current = true;
        handleNextTurn();
        setFirstTurnProcessed(true);
      }
    }
  }, [initialBattleSetupDoneRef.current, firstTurnProcessed, playerParty, enemyParty, turnQueue, gameOver, currentTurnIndex, handleNextTurn]);


  useEffect(() => {
    if (!initialBattleSetupDoneRef.current || !firstTurnProcessed || gameOver || turnQueue.length === 0 || isProcessingTurnRef.current) {
      if (gameOver && isProcessingTurnRef.current) isProcessingTurnRef.current = false;
      return;
    }

    if (currentTurnIndex < 0 || currentTurnIndex >= turnQueue.length) {
        if (!gameOver) {
            isProcessingTurnRef.current = true;
            handleNextTurn();
        }
        return;
    }

    const actorToProcess = currentActorForDisplay;

    if (!actorToProcess) {
      if (!gameOver) {
        isProcessingTurnRef.current = true;
        handleNextTurn();
      }
      return;
    }

    if (actorToProcess.currentHp <= 0) {
      addLogMessage(`${actorToProcess.name} is defeated.`);
      if (activePlayerOrbling?.id === actorToProcess.id) {
        setActivePlayerOrbling(null);
        setShowActionButtons(false);
      }
      if (!gameOver) {
        isProcessingTurnRef.current = true;
        handleNextTurn();
      }
      return;
    }

    isProcessingTurnRef.current = true;

    if (actorToProcess.isPlayer) {
      if (!isTargeting) {
        setActivePlayerOrbling(actorToProcess);
        setShowActionButtons(true);
        addLogMessage(`Your Turn: ${actorToProcess.name}. Select an action.`);
        isProcessingTurnRef.current = false;
      } else {
        isProcessingTurnRef.current = false;
      }
    } else {
      setActivePlayerOrbling(null);
      setShowActionButtons(false);
      addLogMessage(`Enemy Turn: ${actorToProcess.name} is thinking...`);

      const enemyActionTimeout = setTimeout(() => {
        if (gameOver || !isProcessingTurnRef.current) {
             if(isProcessingTurnRef.current) isProcessingTurnRef.current = false;
             return;
        }

        const stillCurrentActor = getOrblingWithLatestStats(turnQueue[currentTurnIndex]);
        if (stillCurrentActor && stillCurrentActor.id === actorToProcess.id && stillCurrentActor.currentHp > 0 && !stillCurrentActor.isPlayer) {
           handleEnemyTurn(stillCurrentActor);
        } else if (!gameOver) {
            isProcessingTurnRef.current = false;
            handleNextTurn();
        } else {
            isProcessingTurnRef.current = false;
        }
      }, 1200);
      return () => clearTimeout(enemyActionTimeout);
    }
  }, [currentTurnIndex, turnQueue, playerParty, enemyParty, gameOver, isTargeting, addLogMessage, handleNextTurn, firstTurnProcessed, currentActorForDisplay, activePlayerOrbling, getOrblingWithLatestStats, handleEnemyTurn]); // Added handleEnemyTurn


  const handlePlayerAttack = useCallback((attacker: Orbling, target: Orbling) => {
    const currentAttackerStats = getOrblingWithLatestStats(attacker);
    if (!currentAttackerStats || currentAttackerStats.currentHp <= 0) {
      addLogMessage(`${attacker.name} is defeated and cannot attack.`);
      setIsTargeting(false);
      setSelectedTarget(null);
      setShowActionButtons(false);
      setActivePlayerOrbling(null);
      if (!isProcessingTurnRef.current && !gameOver) {
          isProcessingTurnRef.current = true; // Lock before next turn
          handleNextTurn(); // Let handleNextTurn manage the processing ref
      } else if (isProcessingTurnRef.current && !gameOver) {
          // If already processing, let current process finish or handleNextTurn might clear it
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
        isProcessingTurnRef.current = false;
    }
  }, [addLogMessage, updateOrblingHPInParty, handleNextTurn, checkGameOver, getOrblingWithLatestStats, gameOver]);


  const handleEnemyTurn = useCallback((enemy: Orbling) => {
    if (isProcessingTurnRef.current && enemy.id !== currentActorForDisplay?.id) {
        return;
    }
    isProcessingTurnRef.current = true;

    if (gameOver || enemy.currentHp <= 0 ) {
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
    const damage = Math.max(1, enemy.atk - randomTarget.def);

    addLogMessage(`${enemy.name} attacks ${randomTarget.name} for ${damage} damage!`);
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
  }, [gameOver, playerParty, addLogMessage, updateOrblingHPInParty, handleNextTurn, checkGameOver, firstTurnProcessed, currentActorForDisplay]);


  const onAttackClick = () => {
    if (!activePlayerOrbling || activePlayerOrbling.currentHp <= 0 || gameOver || isTargeting || isProcessingTurnRef.current) return;

    setIsTargeting(true);
    setShowActionButtons(false);
    addLogMessage(`${activePlayerOrbling.name}, select a target to attack.`);
  };

  const onTargetSelect = (target: Orbling) => {
    if (!activePlayerOrbling || activePlayerOrbling.currentHp <= 0 || target.currentHp <= 0 || gameOver || isTargeting || isProcessingTurnRef.current ) return;

    if (target.isPlayer === activePlayerOrbling.isPlayer) {
        addLogMessage("Cannot target your own team members for an attack!");
        return;
    }

    setSelectedTarget(target);
    handlePlayerAttack(activePlayerOrbling, target);
  };

  const updateOrblingNameInBattle = useCallback((orblingId: number, newName: string) => {
    updateContextOrblingName(orblingId, newName); // This updates GameDataContext

    // Battle state will update via the useEffect below that listens to contextPlayerOrblings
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
      return turnQueue.map(qOrb => getOrblingWithLatestStats(qOrb)).filter(Boolean) as Orbling[];
  }, [turnQueue, getOrblingWithLatestStats]);


  const restartBattle = useCallback(() => {
    initialBattleSetupDoneRef.current = false; // Allow re-initialization
    setGameOver(null);
    setFirstTurnProcessed(false);
    setCurrentTurnIndex(-1);
    // initializeBattle will be called by the useEffect watching isGameLoaded and initialBattleSetupDoneRef
    // Or call it directly if isGameLoaded is already true.
    if (isGameLoaded) {
        initializeBattle();
    }
  }, [isGameLoaded, initializeBattle]);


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
    initializeBattle: restartBattle, // Expose a way to restart
    onAttackClick,
    onTargetSelect,
    currentActorForDisplay,
    updateOrblingName: updateOrblingNameInBattle,
    isBattleReady: isGameLoaded && initialBattleSetupDoneRef.current && (playerParty.length > 0 || enemyParty.length > 0)
  };
}
