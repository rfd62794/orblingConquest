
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
  { id: 102, name: "Rockhide", role: "Knight Orbling", hp: 150, maxHp: 150, mp: 20, maxMp: 20, atk: 30, def: 35, matk: 5, mdef: 30, spd: 5, imageUrl: "https://placehold.co/80x80.png", imageHint: "rock tank sprite" },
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
  
  const isProcessingTurnRef = useRef(false);
  const initialBattleSetupDoneRef = useRef(false);
  const [firstTurnProcessed, setFirstTurnProcessed] = useState(false);

  const addLogMessage = useCallback((message: string) => {
    setBattleLog(prev => [message, ...prev.slice(0, 49)]); 
  }, []);

  const getOrblingWithLatestStats = useCallback((orblingFromQueue: Orbling | undefined): Orbling | undefined => {
    if (!orblingFromQueue) return undefined;
    const sourceParty = orblingFromQueue.isPlayer ? playerParty : enemyParty;
    const foundOrbling = sourceParty.find(o => o.id === orblingFromQueue.id);
    return foundOrbling ? { ...foundOrbling } : undefined; // Return a copy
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
  }, [addLogMessage]);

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
    setShowActionButtons(false);
    setActivePlayerOrbling(null);
    
    let nextIndexToTry = currentTurnIndex;
    let nextActorFound: Orbling | undefined = undefined;
    let nextValidTurnIndex = -1;
    let loopedSafety = 0; // To prevent infinite loops if all are defeated and gameOver isn't caught
    let newRoundStarted = false;
  
    if (turnQueue.length === 0) {
      addLogMessage("Battle cannot proceed: Turn queue is empty.");
      isProcessingTurnRef.current = false;
      return;
    }

    do {
      nextIndexToTry = (nextIndexToTry + 1);
      if (nextIndexToTry >= turnQueue.length) {
        nextIndexToTry = 0;
        const newRound = roundCount + 1;
        setRoundCount(newRound);
        addLogMessage(`Round ${newRound} begins!`);
        newRoundStarted = true; 
      }
      
      const potentialActorInQueue = turnQueue[nextIndexToTry];
      const actorWithLatestStats = getOrblingWithLatestStats(potentialActorInQueue);
  
      if (actorWithLatestStats && actorWithLatestStats.currentHp > 0) {
        nextActorFound = actorWithLatestStats;
        nextValidTurnIndex = nextIndexToTry;
        break; 
      }
      loopedSafety++;
      // If we've looped through the entire queue more than once and haven't found anyone, something is wrong.
      // This is a safeguard, checkGameOver should ideally catch this state.
      if (loopedSafety > turnQueue.length * 2) { 
        addLogMessage("Error: Could not find a living Orbling for the next turn after extensive search.");
        if (!checkGameOver()) setGameOver("enemy_win"); // Force game over if not already set
        isProcessingTurnRef.current = false;
        return;
      }
    } while (true); // Loop until a living actor is found or safety break
  
    if (nextActorFound && nextValidTurnIndex !== -1) {
      setCurrentTurnIndex(nextValidTurnIndex);
      // The main useEffect will pick up currentTurnIndex change and process the turn
    } else { 
      // This block should ideally not be reached if the loop and checkGameOver work.
      addLogMessage("Battle cannot proceed: No living Orblings found for the next turn.");
      if(!checkGameOver()) setGameOver("enemy_win"); 
    }
    isProcessingTurnRef.current = false;
  }, [turnQueue, currentTurnIndex, roundCount, gameOver, addLogMessage, checkGameOver, getOrblingWithLatestStats]);


  const initializeBattle = useCallback(() => {
    isProcessingTurnRef.current = false; // Ensure it's reset
    initialBattleSetupDoneRef.current = true;
    setFirstTurnProcessed(false); // Reset for new battles

    const pParty = initialPlayerPartyData.map(o => ({ ...o, currentHp: o.hp, currentMp: o.mp, isPlayer: true }));
    const eParty = initialEnemyPartyData.map(o => ({ ...o, currentHp: o.hp, currentMp: o.mp, isPlayer: false }));
    
    setPlayerParty(pParty);
    setEnemyParty(eParty);
    
    const allOrblingsInitial = [...pParty, ...eParty].sort((a, b) => b.spd - a.spd);
    setTurnQueue(allOrblingsInitial);
    
    setCurrentTurnIndex(-1); // Signifies battle hasn't started processing turns yet
    setRoundCount(1);
    setBattleLog(["Battle started! Round 1 begins!"]);
    setActivePlayerOrbling(null);
    setSelectedTarget(null);
    setIsTargeting(false);
    setGameOver(null);
    setShowActionButtons(false);
    setCurrentActorForDisplay(null);
  }, [addLogMessage /* other setters are stable */]); 

  // Effect to run initializeBattle only once on mount, or when explicitly called (e.g. restart)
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
      
      // Ensure not already processing from another source
      if (!isProcessingTurnRef.current) {
          // Delay slightly to ensure all state updates from initializeBattle have propagated
          const timeoutId = setTimeout(() => {
            if (!isProcessingTurnRef.current && !gameOver && currentTurnIndex === -1) { // Double check conditions before proceeding
                handleNextTurn();
                setFirstTurnProcessed(true);
            }
          }, 100); 
          return () => clearTimeout(timeoutId);
      }
    }
  }, [initialBattleSetupDoneRef.current, firstTurnProcessed, playerParty, enemyParty, turnQueue, gameOver, currentTurnIndex, handleNextTurn]);


  // Main turn processing logic: reacts to currentTurnIndex changes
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
            handleNextTurn(); // Attempt to find a valid next turn
        }
        return; 
    }

    isProcessingTurnRef.current = true; // Mark as processing this turn

    const actorInQueue = turnQueue[currentTurnIndex];
    const currentActor = getOrblingWithLatestStats(actorInQueue);

    if (!currentActor || currentActor.currentHp <= 0) {
      // Actor is defeated or doesn't exist, move to next.
      // This check is crucial if an Orbling was defeated by a previous action but their turn slot is still up.
      isProcessingTurnRef.current = false; 
      handleNextTurn(); 
      return;
    }
    
    setCurrentActorForDisplay(currentActor);

    if (currentActor.isPlayer) {
      if (!isTargeting) { // Only show actions if not already targeting
        setActivePlayerOrbling(currentActor);
        setShowActionButtons(true);
        addLogMessage(`Your Turn: ${currentActor.name}. Select an action.`);
      }
      // Player's turn is now set up, wait for player input. Processing for this turn step is done.
      isProcessingTurnRef.current = false; 
    } else { // Enemy's turn
      setActivePlayerOrbling(null);
      setShowActionButtons(false);
      addLogMessage(`Enemy Turn: ${currentActor.name} is thinking...`);
      
      const enemyActionTimeout = setTimeout(() => {
        // Check if game ended or another process took over during the "thinking" delay
        if (gameOver || !isProcessingTurnRef.current) { 
             if(isProcessingTurnRef.current) isProcessingTurnRef.current = false; // reset if it was still true
             return;
        }
        // Ensure the actor whose turn it *still should be* is this enemy and they are alive
        const freshActorCheck = getOrblingWithLatestStats(turnQueue[currentTurnIndex]);
        if (freshActorCheck && freshActorCheck.id === currentActor.id && freshActorCheck.currentHp > 0 && !freshActorCheck.isPlayer) {
           handleEnemyTurn(freshActorCheck); 
           // handleEnemyTurn will eventually call handleNextTurn after its action, or set isProcessingTurnRef false
        } else if (!gameOver) {
            // Actor state changed (e.g. defeated by reflect), or turn advanced by other means
            isProcessingTurnRef.current = false;
            handleNextTurn(); 
        } else {
            // Game over, just ensure processing flag is false
            isProcessingTurnRef.current = false;
        }
      }, 1500); // Enemy "thinking" time

      // Note: isProcessingTurnRef.current is typically set to false inside handleEnemyTurn (after its action is complete and before calling handleNextTurn)
      // or if the timeout logic determines it shouldn't proceed.
      return () => clearTimeout(enemyActionTimeout); // Cleanup timeout if effect re-runs or component unmounts
    }
  }, [currentTurnIndex, turnQueue, playerParty, enemyParty, gameOver, isTargeting, addLogMessage, getOrblingWithLatestStats, handleNextTurn, firstTurnProcessed /*deps for setters not needed*/]);
  

  const handlePlayerAttack = useCallback((attacker: Orbling, target: Orbling) => {
    if (!attacker || !target || gameOver || attacker.currentHp <= 0 || target.currentHp <= 0 || isProcessingTurnRef.current) {
       if(isProcessingTurnRef.current && !gameOver) { /* allow processing to potentially end if it was a race */ } else {isProcessingTurnRef.current = false;}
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
        // Delay slightly to allow UI to update from HP change before next turn starts
        setTimeout(() => {
            isProcessingTurnRef.current = false; 
            handleNextTurn();
        }, 1000); 
    } else {
        isProcessingTurnRef.current = false; 
    }
  }, [gameOver, addLogMessage, updateOrblingHP, handleNextTurn, checkGameOver]);
  

  const handleEnemyTurn = useCallback((enemy: Orbling) => {
    // No need for isProcessingTurnRef.current = true here, as the caller (useEffect or another handler) manages it.
    // This function completes one enemy action and then triggers the next turn.
    if (gameOver || enemy.currentHp <= 0 ) {
      isProcessingTurnRef.current = false; // Ensure flag is cleared if we bail early
      if(!gameOver) handleNextTurn(); // Try to advance if game isn't over
      return;
    }

    const livingPlayerOrblings = playerParty.filter(o => o.currentHp > 0);
    if (livingPlayerOrblings.length === 0) {
      if(!checkGameOver()) { /* This should have been caught by checkGameOver earlier */ }
      isProcessingTurnRef.current = false; // Ensure flag is cleared
      return;
    }

    // Basic AI: attack a random living player orbling
    const randomTarget = livingPlayerOrblings[Math.floor(Math.random() * livingPlayerOrblings.length)];
    const damage = Math.max(1, enemy.atk - randomTarget.def); 
    
    addLogMessage(`${enemy.name} attacks ${randomTarget.name} for ${damage} damage!`);
    updateOrblingHP(randomTarget.id, damage, randomTarget.isPlayer);

    if (!checkGameOver()) {
        // Delay slightly for readability before next turn
        setTimeout(() => {
            isProcessingTurnRef.current = false; // Action complete, ready for next turn processing
            handleNextTurn();
        }, 1200); 
    } else {
         isProcessingTurnRef.current = false; // Game over, clear flag
    }
  }, [gameOver, playerParty, addLogMessage, updateOrblingHP, handleNextTurn, checkGameOver]);


  const onAttackClick = () => {
    if (!activePlayerOrbling || gameOver || isTargeting || activePlayerOrbling.currentHp <= 0 || isProcessingTurnRef.current) return;
    
    // No need to set isProcessingTurnRef.current here; this is part of an ongoing player turn.
    // The main useEffect manages isProcessingTurnRef for turn transitions.
    
    setIsTargeting(true);
    setShowActionButtons(false); // Hide action buttons, show targeting UI
    addLogMessage(`${activePlayerOrbling.name}, select a target to attack.`);
  };

  const onTargetSelect = (target: Orbling) => {
    if (!activePlayerOrbling || !isTargeting || target.currentHp <= 0 || gameOver || activePlayerOrbling.currentHp <= 0 || isProcessingTurnRef.current) return;
    
    if (target.isPlayer === activePlayerOrbling.isPlayer) {
        addLogMessage("Cannot target your own team members for an attack!");
        // Optionally, re-enable action buttons or reset targeting if needed, though typically player re-selects
        // setIsTargeting(false); // Or let them pick another target
        // setShowActionButtons(true); 
        return;
    }
    
    setSelectedTarget(target); 
    // Call handlePlayerAttack, which will then manage isProcessingTurnRef and call handleNextTurn.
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
    // currentTurnIndex, // Not directly exposed if UI doesn't need it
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

