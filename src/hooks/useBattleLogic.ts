
"use client";

import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { useOrblings, PlayerOrbling as ContextPlayerOrbling } from "@/contexts/OrblingsContext"; // Import context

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

// This is the Orbling type specific to battle logic
export interface Orbling extends OrblingStats {
  id: number; // Must match ID from ContextPlayerOrbling
  name: string;
  role: string;
  imageUrl: string;
  imageHint: string;
  isPlayer: boolean;
  currentHp: number;
  currentMp: number;
}

// Enemy data remains local to battle logic for now
const initialEnemyPartyData: Omit<Orbling, 'isPlayer' | 'currentHp' | 'currentMp'>[] = [
  { id: 101, name: "Gruntling", role: "Basic Orbling", hp: 70, maxHp: 70, mp: 10, maxMp: 10, atk: 20, def: 10, matk: 5, mdef: 5, spd: 10, imageUrl: "https://placehold.co/80x80.png", imageHint: "basic monster sprite" },
  { id: 102, name: "Rockhide", role: "Knight Orbling", hp: 150, maxHp: 150, mp: 20, maxMp: 20, atk: 30, def: 35, matk: 5, mdef: 30, spd: 5, imageUrl: "https://placehold.co/80x80.png", imageHint: "rock tank sprite" },
  { id: 103, name: "Shadowfang", role: "Warrior Orbling", hp: 90, maxHp: 90, mp: 15, maxMp: 15, atk: 45, def: 25, matk: 10, mdef: 10, spd: 30, imageUrl: "https://placehold.co/80x80.png", imageHint: "shadow wolf sprite" },
];


export function useBattleLogic() {
  const { playerOrblings: contextPlayerOrblings } = useOrblings(); // Get Orblings from context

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

  // Helper to map context orbling to battle orbling
  const mapContextOrblingToBattleOrbling = useCallback((co: ContextPlayerOrbling): Orbling => {
    return {
      id: co.id,
      name: co.name,
      role: co.role,
      hp: co.stats.hp, // This is maxHp for battle
      maxHp: co.stats.hp,
      mp: co.stats.mp, // This is maxMp for battle
      maxMp: co.stats.mp,
      atk: co.stats.atk,
      def: co.stats.def,
      matk: co.stats.matk,
      mdef: co.stats.mdef,
      spd: co.stats.spd,
      imageUrl: co.imageUrl,
      imageHint: co.imageHint,
      isPlayer: true,
      currentHp: co.stats.hp, // Initialize currentHp to maxHp
      currentMp: co.stats.mp, // Initialize currentMp to maxMp
    };
  }, []);

  // Effect to update playerParty names if they change in context during a battle
  useEffect(() => {
    if (playerParty.length > 0 && contextPlayerOrblings.length > 0) {
      setPlayerParty(prevPlayerParty =>
        prevPlayerParty.map(battleOrbling => {
          const contextOrbling = contextPlayerOrblings.find(co => co.id === battleOrbling.id);
          if (contextOrbling && battleOrbling.name !== contextOrbling.name) {
            return { ...battleOrbling, name: contextOrbling.name };
          }
          return battleOrbling;
        })
      );
    }
  }, [contextPlayerOrblings, playerParty.length]); // Rerun if context orblings change

  const getOrblingWithLatestStats = useCallback((orblingFromQueue: Orbling | undefined): Orbling | undefined => {
    if (!orblingFromQueue) return undefined;
    const sourceParty = orblingFromQueue.isPlayer ? playerParty : enemyParty;
    const foundOrbling = sourceParty.find(o => o.id === orblingFromQueue.id);
    return foundOrbling ? { ...foundOrbling } : undefined; 
  }, [playerParty, enemyParty]);

  const checkGameOver = useCallback(() => {
    if (gameOver) return true; 

    const livingPlayerOrblings = playerParty.filter(o => o.currentHp > 0);
    const livingEnemyOrblings = enemyParty.filter(o => o.currentHp > 0);

    if (playerParty.length > 0 && livingPlayerOrblings.length === 0) { 
      addLogMessage("All player Orblings defeated! Enemy wins!");
      setGameOver("enemy_win");
      setShowActionButtons(false);
      setActivePlayerOrbling(null);
      return true;
    }
    if (enemyParty.length > 0 && livingEnemyOrblings.length === 0) { 
      addLogMessage("All enemy Orblings defeated! Player wins!");
      setGameOver("player_win");
      setShowActionButtons(false);
      setActivePlayerOrbling(null);
      return true;
    }
    return false;
  }, [playerParty, enemyParty, gameOver, addLogMessage]);


  const updateOrblingHP = useCallback((targetId: number, damage: number, isTargetInPlayerParty: boolean) => {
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
    checkGameOver(); // Check game over after HP update
  }, [addLogMessage, checkGameOver]);

  const handleNextTurn = useCallback(() => {
    if (isProcessingTurnRef.current || gameOver) {
      if (gameOver) isProcessingTurnRef.current = false;
      return;
    }
    isProcessingTurnRef.current = true;
  
    if (checkGameOver()) { 
      isProcessingTurnRef.current = false;
      return;
    }
  
    setSelectedTarget(null);
    setIsTargeting(false);
    // setShowActionButtons(false); // This will be set by the main useEffect
    // setActivePlayerOrbling(null); // This will be set by the main useEffect
    
    let nextIndexToTry = currentTurnIndex;
    let nextActorFound: Orbling | undefined = undefined;
    let nextValidTurnIndex = -1;
    let loopedSafety = 0; 
  
    if (turnQueue.length === 0) {
      addLogMessage("Battle cannot proceed: Turn queue is empty.");
      isProcessingTurnRef.current = false;
      return;
    }

    do {
      nextIndexToTry = (nextIndexToTry + 1);
      if (nextIndexToTry >= turnQueue.length) {
        nextIndexToTry = 0;
        setRoundCount(prev => {
          const newRound = prev + 1;
          addLogMessage(`Round ${newRound} begins!`);
          return newRound;
        });
      }
      
      const potentialActorInQueue = turnQueue[nextIndexToTry];
      const actorWithLatestStats = getOrblingWithLatestStats(potentialActorInQueue);
  
      if (actorWithLatestStats && actorWithLatestStats.currentHp > 0) {
        nextActorFound = actorWithLatestStats;
        nextValidTurnIndex = nextIndexToTry;
        break; 
      }
      loopedSafety++;
      if (loopedSafety > turnQueue.length * 2) { 
        addLogMessage("Error: Could not find a living Orbling for the next turn after extensive search.");
        if (!checkGameOver()) setGameOver("enemy_win"); 
        isProcessingTurnRef.current = false;
        return;
      }
    } while (true); 
  
    if (nextActorFound && nextValidTurnIndex !== -1) {
      setCurrentTurnIndex(nextValidTurnIndex);
    } else { 
      addLogMessage("Battle cannot proceed: No living Orblings found for the next turn.");
      if(!checkGameOver()) setGameOver("enemy_win"); 
    }
    isProcessingTurnRef.current = false;
  }, [turnQueue, currentTurnIndex, gameOver, addLogMessage, checkGameOver, getOrblingWithLatestStats, setRoundCount]);


  const initializeBattle = useCallback(() => {
    isProcessingTurnRef.current = false; 
    initialBattleSetupDoneRef.current = true;
    setFirstTurnProcessed(false);

    const pParty = contextPlayerOrblings.map(mapContextOrblingToBattleOrbling);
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
  }, [addLogMessage, contextPlayerOrblings, mapContextOrblingToBattleOrbling]); 

  useEffect(() => {
    if (!initialBattleSetupDoneRef.current) {
      initializeBattle();
    }
  }, [initializeBattle]); 

  useEffect(() => {
    if (initialBattleSetupDoneRef.current && !firstTurnProcessed && 
        playerParty.length > 0 && enemyParty.length > 0 && turnQueue.length > 0 && 
        !gameOver && currentTurnIndex === -1) {
      
      if (!isProcessingTurnRef.current) {
          const timeoutId = setTimeout(() => {
            if (!isProcessingTurnRef.current && !gameOver && currentTurnIndex === -1) { 
                handleNextTurn();
                setFirstTurnProcessed(true);
            }
          }, 100); 
          return () => clearTimeout(timeoutId);
      }
    }
  }, [initialBattleSetupDoneRef.current, firstTurnProcessed, playerParty, enemyParty, turnQueue, gameOver, currentTurnIndex, handleNextTurn]);


  useEffect(() => {
    if (gameOver || !initialBattleSetupDoneRef.current || !firstTurnProcessed || turnQueue.length === 0 || isProcessingTurnRef.current) {
      if (gameOver || (turnQueue.length === 0 && !isProcessingTurnRef.current && initialBattleSetupDoneRef.current)) {
           isProcessingTurnRef.current = false;
      }
      return;
    }
    
    if (currentTurnIndex < 0 || currentTurnIndex >= turnQueue.length) {
        if (!isProcessingTurnRef.current) {
            console.warn(`Main useEffect: currentTurnIndex ${currentTurnIndex} is out of bounds for turnQueue length ${turnQueue.length}. Attempting recovery.`);
            handleNextTurn(); 
        }
        return; 
    }

    isProcessingTurnRef.current = true; 

    const actorInQueue = turnQueue[currentTurnIndex];
    const currentActor = getOrblingWithLatestStats(actorInQueue);

    if (!currentActor || currentActor.currentHp <= 0) {
      isProcessingTurnRef.current = false; 
      handleNextTurn(); 
      return;
    }
    
    setCurrentActorForDisplay(currentActor);

    if (currentActor.isPlayer) {
      if (!isTargeting) { 
        setActivePlayerOrbling(currentActor);
        setShowActionButtons(true);
        addLogMessage(`Your Turn: ${currentActor.name}. Select an action.`);
      }
      isProcessingTurnRef.current = false; 
    } else { 
      setActivePlayerOrbling(null);
      setShowActionButtons(false);
      addLogMessage(`Enemy Turn: ${currentActor.name} is thinking...`);
      
      const enemyActionTimeout = setTimeout(() => {
        if (gameOver || !isProcessingTurnRef.current) { 
             if(isProcessingTurnRef.current) isProcessingTurnRef.current = false;
             return;
        }
        const freshActorCheck = getOrblingWithLatestStats(turnQueue[currentTurnIndex]);
        if (freshActorCheck && freshActorCheck.id === currentActor.id && freshActorCheck.currentHp > 0 && !freshActorCheck.isPlayer) {
           handleEnemyTurn(freshActorCheck); 
        } else if (!gameOver) {
            isProcessingTurnRef.current = false;
            handleNextTurn(); 
        } else {
            isProcessingTurnRef.current = false;
        }
      }, 1500); 
      return () => clearTimeout(enemyActionTimeout); 
    }
  }, [currentTurnIndex, turnQueue, playerParty, enemyParty, gameOver, isTargeting, addLogMessage, getOrblingWithLatestStats, handleNextTurn, firstTurnProcessed]);
  

  const handlePlayerAttack = useCallback((attacker: Orbling, target: Orbling) => {
    if (!attacker || !target || gameOver || attacker.currentHp <= 0 || target.currentHp <= 0 || isProcessingTurnRef.current) {
       if(isProcessingTurnRef.current && !gameOver) {  } else {isProcessingTurnRef.current = false;}
      return;
    }

    isProcessingTurnRef.current = true; 
    const damage = Math.max(1, attacker.atk - target.def); 
    addLogMessage(`${attacker.name} attacks ${target.name} for ${damage} damage!`);
    updateOrblingHP(target.id, damage, target.isPlayer);
    
    setIsTargeting(false);
    setShowActionButtons(false); 
    setActivePlayerOrbling(null); 
    
    if (!checkGameOver()) {
        setTimeout(() => {
            isProcessingTurnRef.current = false; 
            handleNextTurn();
        }, 1000); 
    } else {
        isProcessingTurnRef.current = false; 
    }
  }, [gameOver, addLogMessage, updateOrblingHP, handleNextTurn, checkGameOver]);
  

  const handleEnemyTurn = useCallback((enemy: Orbling) => {
    if (gameOver || enemy.currentHp <= 0 ) {
      isProcessingTurnRef.current = false; 
      if(!gameOver) handleNextTurn(); 
      return;
    }

    const livingPlayerOrblings = playerParty.filter(o => o.currentHp > 0);
    if (livingPlayerOrblings.length === 0) {
      if(!checkGameOver()) {  }
      isProcessingTurnRef.current = false; 
      return;
    }

    const randomTarget = livingPlayerOrblings[Math.floor(Math.random() * livingPlayerOrblings.length)];
    const damage = Math.max(1, enemy.atk - randomTarget.def); 
    
    addLogMessage(`${enemy.name} attacks ${randomTarget.name} for ${damage} damage!`);
    updateOrblingHP(randomTarget.id, damage, randomTarget.isPlayer);

    if (!checkGameOver()) {
        setTimeout(() => {
            isProcessingTurnRef.current = false; 
            handleNextTurn();
        }, 1200); 
    } else {
         isProcessingTurnRef.current = false; 
    }
  }, [gameOver, playerParty, addLogMessage, updateOrblingHP, handleNextTurn, checkGameOver]);


  const onAttackClick = () => {
    if (!activePlayerOrbling || gameOver || isTargeting || activePlayerOrbling.currentHp <= 0 || isProcessingTurnRef.current) return;
    
    setIsTargeting(true);
    setShowActionButtons(false); 
    addLogMessage(`${activePlayerOrbling.name}, select a target to attack.`);
  };

  const onTargetSelect = (target: Orbling) => {
    if (!activePlayerOrbling || !isTargeting || target.currentHp <= 0 || gameOver || activePlayerOrbling.currentHp <= 0 || isProcessingTurnRef.current) return;
    
    if (target.isPlayer === activePlayerOrbling.isPlayer) {
        addLogMessage("Cannot target your own team members for an attack!");
        return;
    }
    
    setSelectedTarget(target); 
    handlePlayerAttack(activePlayerOrbling, target);
  };
  
  const liveTurnQueueForDisplay = useMemo(() => {
      return turnQueue.map(getOrblingWithLatestStats).filter(Boolean) as Orbling[];
  }, [turnQueue, playerParty, enemyParty, getOrblingWithLatestStats]);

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
  };
}
