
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
  const [turnQueue, setTurnQueue] = useState<Orbling[]>([]); // Static queue, sorted once
  const [currentTurnIndex, setCurrentTurnIndex] = useState(-1); // Start before the first turn
  const [activePlayerOrbling, setActivePlayerOrbling] = useState<Orbling | null>(null);
  const [selectedTarget, setSelectedTarget] = useState<Orbling | null>(null);
  const [isTargeting, setIsTargeting] = useState(false);
  const [gameOver, setGameOver] = useState<"player_win" | "enemy_win" | null>(null);
  const [showActionButtons, setShowActionButtons] = useState(false);
  const [roundCount, setRoundCount] = useState(1);
  const [currentActorForDisplay, setCurrentActorForDisplay] = useState<Orbling | null>(null);
  
  const isProcessingTurnRef = useRef(false);
  const initialBattleSetupDoneRef = useRef(false);


  const addLogMessage = useCallback((message: string) => {
    setBattleLog(prev => [message, ...prev.slice(0, 29)]); // Keep ~30 messages
  }, []);

  const getOrblingWithLatestStats = useCallback((orblingFromQueue: Orbling | undefined): Orbling | undefined => {
    if (!orblingFromQueue) return undefined;
    const sourceParty = orblingFromQueue.isPlayer ? playerParty : enemyParty;
    return sourceParty.find(o => o.id === orblingFromQueue.id);
  }, [playerParty, enemyParty]);

  const checkGameOver = useCallback(() => {
    if (gameOver) return true; // Already over

    const livingPlayerOrblings = playerParty.filter(o => o.currentHp > 0);
    const livingEnemyOrblings = enemyParty.filter(o => o.currentHp > 0);

    if (playerParty.length > 0 && livingPlayerOrblings.length === 0) { 
      addLogMessage("All player Orblings defeated! Enemy wins!");
      setGameOver("enemy_win");
      isProcessingTurnRef.current = false;
      return true;
    }
    if (enemyParty.length > 0 && livingEnemyOrblings.length === 0) { 
      addLogMessage("All enemy Orblings defeated! Player wins!");
      setGameOver("player_win");
      isProcessingTurnRef.current = false;
      return true;
    }
    return false;
  }, [playerParty, enemyParty, gameOver, addLogMessage]);


  const updateOrblingHP = useCallback((targetId: number, damage: number, isTargetInPlayerParty: boolean) => {
    const partyUpdater = isTargetInPlayerParty ? setPlayerParty : setEnemyParty;
    partyUpdater(prevParty => prevParty.map(o => {
      if (o.id === targetId) {
        const newHp = Math.max(0, o.currentHp - damage);
        if (newHp === 0 && o.currentHp > 0) { // Only log defeat once
            addLogMessage(`${o.name} has been defeated!`);
        }
        return { ...o, currentHp: newHp };
      }
      return o;
    }));
    // checkGameOver will be called by the next turn logic or the effect watching parties
  }, [addLogMessage]);

  const handleNextTurn = useCallback(() => {
    if (isProcessingTurnRef.current || gameOver) {
      isProcessingTurnRef.current = false; 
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
    
    let nextIndexAttempt = currentTurnIndex;
    let nextActorFound: Orbling | undefined = undefined;
    let loopedThroughQueue = 0; // Safety to prevent infinite loops if all are dead
  
    do {
      nextIndexAttempt = (nextIndexAttempt + 1) % turnQueue.length;
      if (loopedThroughQueue === 0 && nextIndexAttempt < currentTurnIndex && currentTurnIndex !== -1) { // Wrapped around for a new round
          if (nextIndexAttempt === 0 || turnQueue.length === 1) {
            setRoundCount(prev => {
              const newRound = prev + 1;
              addLogMessage(`Round ${newRound} begins!`);
              return newRound;
            });
          }
      }
      
      const potentialActorInQueue = turnQueue[nextIndexAttempt];
      const actorWithLatestStats = getOrblingWithLatestStats(potentialActorInQueue);
  
      if (actorWithLatestStats && actorWithLatestStats.currentHp > 0) {
        nextActorFound = actorWithLatestStats;
        break; 
      }
      loopedThroughQueue++;
    } while (nextActorFound === undefined && loopedThroughQueue < turnQueue.length * 2); // *2 for safety margin
  
    if (nextActorFound) {
      setCurrentTurnIndex(nextIndexAttempt);
      // The main useEffect will pick up currentTurnIndex change and process the turn
    } else if (turnQueue.length > 0) { // No living actor found after looping
      if (!checkGameOver()) { // If somehow missed
          addLogMessage("No living Orblings found for the next turn. Stalemate or error.");
          setGameOver("enemy_win"); // Default to enemy win for now
      }
    } else if (turnQueue.length === 0) {
        addLogMessage("Battle cannot proceed: Turn queue is empty.");
    }
    
    isProcessingTurnRef.current = false;
  }, [currentTurnIndex, turnQueue, gameOver, addLogMessage, checkGameOver, getOrblingWithLatestStats]);


  const initializeBattle = useCallback(() => {
    isProcessingTurnRef.current = false;
    initialBattleSetupDoneRef.current = true;

    const pParty = initialPlayerPartyData.map(o => ({ ...o, currentHp: o.hp, currentMp: o.mp, isPlayer: true }));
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
    
    // Use a timeout to ensure state updates from initializeBattle are processed before the first turn.
    setTimeout(() => handleNextTurn(), 50);

  }, [addLogMessage, handleNextTurn]); 


  useEffect(() => {
    if (!initialBattleSetupDoneRef.current) {
        initializeBattle();
    }
  }, [initializeBattle]); 

  // Main turn processing logic
  useEffect(() => {
    if (gameOver || currentTurnIndex < 0 || currentTurnIndex >= turnQueue.length || turnQueue.length === 0 || !initialBattleSetupDoneRef.current) {
      if(gameOver) {
          setCurrentActorForDisplay(null);
          setActivePlayerOrbling(null);
          setShowActionButtons(false);
          isProcessingTurnRef.current = false; // Ensure reset if game over blocks
      }
      return;
    }
    if (isProcessingTurnRef.current) return;

    isProcessingTurnRef.current = true; // Mark as processing

    const actorInQueue = turnQueue[currentTurnIndex];
    const currentActor = getOrblingWithLatestStats(actorInQueue);

    if (!currentActor || currentActor.currentHp <= 0) {
      // This actor is defeated or doesn't exist, try to move to the next turn.
      isProcessingTurnRef.current = false; // Allow handleNextTurn to process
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
      // If isTargeting is true, UI should already reflect that, buttons are hidden, etc.
      // No need to call handleNextTurn here, player action will trigger it.
      isProcessingTurnRef.current = false; // Player's turn, waiting for input
    } else { // Enemy's turn
      setActivePlayerOrbling(null);
      setShowActionButtons(false);
      addLogMessage(`Enemy Turn: ${currentActor.name} is thinking...`);
      
      const enemyActionTimeout = setTimeout(() => {
        // Re-check conditions before enemy acts, as state might have changed during the timeout
        if (gameOver || !isProcessingTurnRef.current) { // isProcessingTurnRef should still be true from parent scope
          // if it became false, another process (like player action during enemy thinking) might have started
          if(!gameOver && !isProcessingTurnRef.current && getOrblingWithLatestStats(currentActor)?.id !== currentActorForDisplay?.id) {
            // If current actor changed during timeout, means another turn processed.
            // this enemy turn is stale.
          }
          if(isProcessingTurnRef.current) isProcessingTurnRef.current = false;
          return; 
        }

        const freshActor = getOrblingWithLatestStats(currentActor); 
        if (freshActor && freshActor.currentHp > 0 && !freshActor.isPlayer) {
          handleEnemyTurn(freshActor); // handleEnemyTurn will eventually call handleNextTurn
        } else if (!gameOver) { 
          isProcessingTurnRef.current = false;
          handleNextTurn();
        } else {
           isProcessingTurnRef.current = false;
        }
      }, 1500);
      // No direct isProcessingTurnRef.current = false here for enemy; it's handled after their action or if timeout is cleared/aborted.
      return () => clearTimeout(enemyActionTimeout); // Cleanup timeout if effect re-runs
    }
    // isProcessingTurnRef.current = false; // Moved to specific branches
  }, [currentTurnIndex, turnQueue, playerParty, enemyParty, gameOver, isTargeting, addLogMessage, getOrblingWithLatestStats, handleNextTurn]); // Added playerParty, enemyParty for getOrblingWithLatestStats
  

  useEffect(() => {
    if (initialBattleSetupDoneRef.current && (playerParty.length > 0 || enemyParty.length > 0)) {
        if (!gameOver) {
            checkGameOver();
        }
    }
  }, [playerParty, enemyParty, checkGameOver, gameOver]);


  const handlePlayerAttack = useCallback((attacker: Orbling, target: Orbling) => {
    if (!attacker || !target || gameOver || attacker.currentHp <= 0 || target.currentHp <= 0 || isProcessingTurnRef.current) {
      isProcessingTurnRef.current = false;
      return;
    }

    isProcessingTurnRef.current = true; 
    const damage = Math.max(1, attacker.atk - target.def);
    addLogMessage(`${attacker.name} attacks ${target.name} for ${damage} damage!`);
    updateOrblingHP(target.id, damage, target.isPlayer);
    
    setIsTargeting(false);
    setShowActionButtons(false); // Action done, hide buttons until next player turn
    setActivePlayerOrbling(null); // Attacker's active turn is over
    
    if (!checkGameOver()) {
        setTimeout(() => {
            isProcessingTurnRef.current = false; 
            handleNextTurn();
        }, 1000); // Delay before processing next turn
    } else {
        isProcessingTurnRef.current = false; 
    }
  }, [gameOver, addLogMessage, updateOrblingHP, handleNextTurn, checkGameOver]);
  

  const handleEnemyTurn = useCallback((enemy: Orbling) => {
    // isProcessingTurnRef should be true when this is called by the main effect
    if (gameOver || enemy.currentHp <= 0 ) {
      isProcessingTurnRef.current = false;
      if(!gameOver) handleNextTurn(); // Ensure turn advances if enemy was defeated before acting
      return;
    }

    const livingPlayerOrblings = playerParty.filter(o => o.currentHp > 0);
    if (livingPlayerOrblings.length === 0) {
      if(!gameOver) checkGameOver(); // Should already be game over
      isProcessingTurnRef.current = false;
      // No need to call handleNextTurn if game is over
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
    
    // Prevent targeting own team for attacks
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

