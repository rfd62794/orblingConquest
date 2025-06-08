
"use client";

import { useState, useEffect, useCallback, useRef, useMemo } from "react";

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

const initialPlayerPartyData: Omit<Orbling, 'isPlayer' | 'currentHp' | 'currentMp'>[] = [
  { id: 1, name: "Valiant", role: "Knight", hp: 120, maxHp: 120, mp: 30, maxMp: 30, atk: 25, def: 45, matk: 10, mdef: 25, spd: 15, imageUrl: "https://placehold.co/80x80.png", imageHint: "knight creature sprite" },
  { id: 2, name: "Fury", role: "Warrior", hp: 100, maxHp: 100, mp: 20, maxMp: 20, atk: 50, def: 30, matk: 5, mdef: 15, spd: 25, imageUrl: "https://placehold.co/80x80.png", imageHint: "warrior beast sprite" },
  { id: 3, name: "Hawkeye", role: "Archer", hp: 80, maxHp: 80, mp: 40, maxMp: 40, atk: 35, def: 20, matk: 20, mdef: 20, spd: 40, imageUrl: "https://placehold.co/80x80.png", imageHint: "archer animal sprite" },
];

const initialEnemyPartyData: Omit<Orbling, 'isPlayer' | 'currentHp' | 'currentMp'>[] = [
  { id: 101, name: "Gruntling", role: "Basic Orbling", hp: 70, maxHp: 70, mp: 10, maxMp: 10, atk: 20, def: 10, matk: 5, mdef: 5, spd: 10, imageUrl: "https://placehold.co/80x80.png", imageHint: "basic monster sprite" },
  { id: 102, name: "Rockhide", role: "Knight Orbling", hp: 150, maxHp: 150, mp: 20, maxMp: 20, atk: 30, def: 50, matk: 5, mdef: 30, spd: 5, imageUrl: "https://placehold.co/80x80.png", imageHint: "rock tank sprite" },
  { id: 103, name: "Shadowfang", role: "Warrior Orbling", hp: 90, maxHp: 90, mp: 15, maxMp: 15, atk: 45, def: 25, matk: 10, mdef: 10, spd: 30, imageUrl: "https://placehold.co/80x80.png", imageHint: "shadow wolf sprite" },
];


export function useBattleLogic() {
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
  const [firstTurnProcessed, setFirstTurnProcessed] = useState(false);
  
  const isProcessingTurnRef = useRef(false);
  const initialBattleSetupDoneRef = useRef(false);

  const addLogMessage = useCallback((message: string) => {
    setBattleLog(prev => [message, ...prev.slice(0, 49)]); 
  }, []);

  const getOrblingWithLatestStats = useCallback((orblingFromQueue: Orbling | undefined): Orbling | undefined => {
    if (!orblingFromQueue) return undefined;
    const sourceParty = orblingFromQueue.isPlayer ? playerParty : enemyParty;
    return sourceParty.find(o => o.id === orblingFromQueue.id);
  }, [playerParty, enemyParty]);

  const checkGameOver = useCallback(() => {
    if (gameOver) return true; 

    const livingPlayerOrblings = playerParty.filter(o => o.currentHp > 0);
    const livingEnemyOrblings = enemyParty.filter(o => o.currentHp > 0);

    if (playerParty.length > 0 && livingPlayerOrblings.length === 0) { 
      addLogMessage("All player Orblings defeated! Enemy wins!");
      setGameOver("enemy_win");
      return true;
    }
    if (enemyParty.length > 0 && livingEnemyOrblings.length === 0) { 
      addLogMessage("All enemy Orblings defeated! Player wins!");
      setGameOver("player_win");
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
    // checkGameOver will be called by the turn progression logic
  }, [addLogMessage, setPlayerParty, setEnemyParty]);


  const handleNextTurn = useCallback(() => {
    if (isProcessingTurnRef.current || gameOver) {
      if (gameOver) isProcessingTurnRef.current = false; // Ensure reset if game over blocked processing
      return;
    }
    isProcessingTurnRef.current = true;
  
    if (checkGameOver()) { 
      isProcessingTurnRef.current = false;
      return;
    }
  
    setSelectedTarget(null);
    setIsTargeting(false);
    setShowActionButtons(false);
    setActivePlayerOrbling(null);
    
    let nextIndexToTry = currentTurnIndex;
    let nextActorFound: Orbling | undefined = undefined;
    let nextValidTurnIndex = -1;
    let loopedSafety = 0;
  
    if (turnQueue.length === 0) {
      addLogMessage("Battle cannot proceed: Turn queue is empty.");
      isProcessingTurnRef.current = false;
      // setGameOver("enemy_win"); // Or some other terminal state
      return;
    }

    do {
      nextIndexToTry = (nextIndexToTry + 1) % turnQueue.length;
      if (loopedSafety === 0 && nextIndexToTry <= currentTurnIndex && currentTurnIndex !== -1 && turnQueue.length > 1) { // Wrapped around
        const newRound = roundCount + 1;
        setRoundCount(newRound);
        addLogMessage(`Round ${newRound} begins!`);
      }
      
      const potentialActorInQueue = turnQueue[nextIndexToTry];
      const actorWithLatestStats = getOrblingWithLatestStats(potentialActorInQueue);
  
      if (actorWithLatestStats && actorWithLatestStats.currentHp > 0) {
        nextActorFound = actorWithLatestStats;
        nextValidTurnIndex = nextIndexToTry;
        break; 
      }
      loopedSafety++;
    } while (!nextActorFound && loopedSafety < turnQueue.length * 2); 
  
    if (nextActorFound && nextValidTurnIndex !== -1) {
      setCurrentTurnIndex(nextValidTurnIndex);
      // The main useEffect will pick up currentTurnIndex change and process the turn
    } else { 
      addLogMessage("Battle cannot proceed: No living Orblings found for the next turn.");
      if(!checkGameOver()) { // If checkGameOver didn't catch it, force it
          setGameOver("enemy_win"); 
      }
    }
    isProcessingTurnRef.current = false;
  }, [turnQueue, currentTurnIndex, roundCount, gameOver, addLogMessage, checkGameOver, getOrblingWithLatestStats, /* set states are stable */ ]);


  const initializeBattle = useCallback(() => {
    isProcessingTurnRef.current = false;
    initialBattleSetupDoneRef.current = true;
    setFirstTurnProcessed(false);

    const pParty = initialPlayerPartyData.map(o => ({ ...o, currentHp: o.hp, currentMp: o.mp, isPlayer: true }));
    const eParty = initialEnemyPartyData.map(o => ({ ...o, currentHp: o.hp, currentMp: o.mp, isPlayer: false }));
    
    setPlayerParty(pParty);
    setEnemyParty(eParty);
    
    const allOrblingsInitial = [...pParty, ...eParty].sort((a, b) => b.spd - a.spd);
    setTurnQueue(allOrblingsInitial);
    
    setCurrentTurnIndex(-1); 
    setRoundCount(1);
    setBattleLog(prev => ["Battle started! Round 1 begins!"]); // Prepend to existing or start new
    setActivePlayerOrbling(null);
    setSelectedTarget(null);
    setIsTargeting(false);
    setGameOver(null);
    setShowActionButtons(false);
    setCurrentActorForDisplay(null);
  }, [/* All setters are stable, addLogMessage if it were called directly */]); 

  useEffect(() => {
    if (!initialBattleSetupDoneRef.current) {
      initializeBattle();
    }
  }, [initializeBattle]); 

  // Effect to kick off the first turn AFTER initialization is complete and parties are set
  useEffect(() => {
    if (initialBattleSetupDoneRef.current && !firstTurnProcessed && 
        playerParty.length > 0 && enemyParty.length > 0 && turnQueue.length > 0 && 
        !gameOver && currentTurnIndex === -1) {
      
      if (!isProcessingTurnRef.current) { // Ensure not already processing
          handleNextTurn();
          setFirstTurnProcessed(true);
      }
    }
  }, [initialBattleSetupDoneRef.current, firstTurnProcessed, playerParty, enemyParty, turnQueue, gameOver, currentTurnIndex, handleNextTurn]);


  // Main turn processing logic
  useEffect(() => {
    if (gameOver || !initialBattleSetupDoneRef.current || !firstTurnProcessed || turnQueue.length === 0 || isProcessingTurnRef.current) {
      if (gameOver || turnQueue.length === 0 && !isProcessingTurnRef.current && initialBattleSetupDoneRef.current) {
           // If game over or queue empty (and not already processing something that might repopulate it), ensure processing is false
           isProcessingTurnRef.current = false;
      }
      return;
    }
    
    if (currentTurnIndex < 0 || currentTurnIndex >= turnQueue.length) {
        // This state implies an issue, like turnQueue shrinking or an invalid index.
        // handleNextTurn is responsible for finding a valid next index.
        // If we are here with an invalid index and not processing, try to recover.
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
      handleNextTurn(); // Actor is defeated or doesn't exist, move to next.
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
        if (gameOver || !isProcessingTurnRef.current) { // Re-check if game ended or another process took over
             if(isProcessingTurnRef.current) isProcessingTurnRef.current = false;
             return;
        }
        // Ensure the actor whose turn it *still should be* is this enemy
        const freshActorCheck = getOrblingWithLatestStats(turnQueue[currentTurnIndex]);
        if (freshActorCheck && freshActorCheck.id === currentActor.id && freshActorCheck.currentHp > 0 && !freshActorCheck.isPlayer) {
           handleEnemyTurn(freshActorCheck); 
        } else if (!gameOver) {
            isProcessingTurnRef.current = false;
            handleNextTurn(); // Actor state changed (e.g. defeated by reflect), or turn advanced by other means
        } else {
            isProcessingTurnRef.current = false;
        }
      }, 1500);
      // Note: isProcessingTurnRef.current is set to false *inside* handleEnemyTurn or if timeout is cleared/aborted
      return () => clearTimeout(enemyActionTimeout); 
    }
  }, [currentTurnIndex, turnQueue, playerParty, enemyParty, gameOver, isTargeting, addLogMessage, getOrblingWithLatestStats, handleNextTurn, firstTurnProcessed /*deps for setters not needed*/]);
  

  const handlePlayerAttack = useCallback((attacker: Orbling, target: Orbling) => {
    if (!attacker || !target || gameOver || attacker.currentHp <= 0 || target.currentHp <= 0 || isProcessingTurnRef.current) {
       if(isProcessingTurnRef.current && !gameOver) { /* allow processing to end */ } else {isProcessingTurnRef.current = false;}
      return;
    }

    isProcessingTurnRef.current = true; 
    const damage = Math.max(1, attacker.atk - target.def); // Basic damage calculation
    addLogMessage(`${attacker.name} attacks ${target.name} for ${damage} damage!`);
    updateOrblingHP(target.id, damage, target.isPlayer);
    
    setIsTargeting(false);
    setShowActionButtons(false); 
    setActivePlayerOrbling(null); 
    
    // Check game over *after* HP update, *before* scheduling next turn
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
      if(!checkGameOver()) { /* should already be game over */ }
      isProcessingTurnRef.current = false;
      return;
    }

    const randomTarget = livingPlayerOrblings[Math.floor(Math.random() * livingPlayerOrblings.length)];
    const damage = Math.max(1, enemy.atk - randomTarget.def); // Basic damage
    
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
    // isProcessingTurnRef.current = true; // No, this click is part of an ongoing turn
    setIsTargeting(true);
    setShowActionButtons(false); 
    addLogMessage(`${activePlayerOrbling.name}, select a target to attack.`);
    // isProcessingTurnRef.current = false; // Let main effect control if it needs to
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
      // This ensures that the Orbling objects in the display queue have the latest HP/MP from the party states
      return turnQueue.map(orblingInOriginalQueue => getOrblingWithLatestStats(orblingInOriginalQueue)).filter(Boolean) as Orbling[];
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
