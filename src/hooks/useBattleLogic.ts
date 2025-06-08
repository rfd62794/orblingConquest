
"use client";

import { useState, useEffect, useCallback, useRef } from "react";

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
  const [turnQueue, setTurnQueue] = useState<Orbling[]>([]); // Static queue, set once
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
    setBattleLog(prev => [message, ...prev.slice(0, 29)]); 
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

    if (playerParty.length > 0 && livingPlayerOrblings.length === 0) { // Ensure party was initialized
      addLogMessage("All player Orblings defeated! Enemy wins!");
      setGameOver("enemy_win");
      isProcessingTurnRef.current = false;
      return true;
    }
    if (enemyParty.length > 0 && livingEnemyOrblings.length === 0) { // Ensure party was initialized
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
        if (newHp === 0 && o.currentHp > 0) {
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
      isProcessingTurnRef.current = false; // Ensure it's reset if game over blocked it
      return;
    }
    isProcessingTurnRef.current = true;
  
    if (checkGameOver()) { // Check game over at the very start of handling a turn
      isProcessingTurnRef.current = false;
      return;
    }
  
    setSelectedTarget(null);
    setIsTargeting(false);
    setShowActionButtons(false);
    setActivePlayerOrbling(null);
    // setCurrentActorForDisplay(null); // Resetting this too early might cause flicker if next actor is found quickly

    let nextIndex = currentTurnIndex;
    let nextActor: Orbling | undefined = undefined;
    let loopedOnce = false; // To detect a full loop through the queue
  
    for (let i = 0; i < turnQueue.length; i++) {
      nextIndex = (currentTurnIndex + 1 + i) % turnQueue.length;
      
      if (i === 0 && nextIndex < currentTurnIndex && currentTurnIndex !== -1 ) { // Wrapped around
          if (nextIndex === 0 || turnQueue.length === 1) { // A full cycle or single actor
            setRoundCount(prev => {
              const newRound = prev + 1;
              addLogMessage(`Round ${newRound} begins!`);
              return newRound;
            });
          }
      }
      
      const potentialActorInQueue = turnQueue[nextIndex];
      const actorWithLatestStats = getOrblingWithLatestStats(potentialActorInQueue);
  
      if (actorWithLatestStats && actorWithLatestStats.currentHp > 0) {
        nextActor = actorWithLatestStats;
        break; 
      }
      if (i === turnQueue.length -1) loopedOnce = true;
    }
  
    if (nextActor) {
      setCurrentTurnIndex(nextIndex);
      // The main useEffect will pick up currentTurnIndex change and process the turn
      // setCurrentActorForDisplay(nextActor); // Let the useEffect handle this
    } else if (loopedOnce && turnQueue.length > 0) {
      // All orblings are defeated, or no one was found after a full loop (should be caught by checkGameOver)
      if (!checkGameOver()) { // If somehow missed
          addLogMessage("No living Orblings found for the next turn. Stalemate or error.");
          // Potentially set a draw state if applicable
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
    
    setTimeout(() => handleNextTurn(), 100);

  }, [addLogMessage, handleNextTurn]); // Removed playerParty, enemyParty, checkGameOver, getOrblingWithLatestStats as direct dependencies


  useEffect(() => {
    // This effect should only run once to initialize the battle.
    if (!initialBattleSetupDoneRef.current) {
        initializeBattle();
    }
  }, [initializeBattle]); // Correct: Runs when initializeBattle reference changes (effectively once due to its own stable useCallback)

  // Main turn processing logic
  useEffect(() => {
    if (gameOver || currentTurnIndex < 0 || currentTurnIndex >= turnQueue.length || turnQueue.length === 0 || !initialBattleSetupDoneRef.current) {
      if(gameOver) {
          setCurrentActorForDisplay(null);
          setActivePlayerOrbling(null);
          setShowActionButtons(false);
      }
      isProcessingTurnRef.current = false;
      return;
    }
    if (isProcessingTurnRef.current) return;

    const actorInQueue = turnQueue[currentTurnIndex];
    const currentActor = getOrblingWithLatestStats(actorInQueue);

    if (!currentActor || currentActor.currentHp <= 0) {
      if (!isProcessingTurnRef.current && !gameOver) { // Ensure not already processing and game isn't over
          handleNextTurn();
      }
      isProcessingTurnRef.current = false;
      return;
    }
    
    setCurrentActorForDisplay(currentActor);

    if (currentActor.isPlayer) {
      if (!isTargeting) { 
        setActivePlayerOrbling(currentActor);
        setShowActionButtons(true);
        addLogMessage(`Your Turn: ${currentActor.name}. Select an action.`);
      }
      // If isTargeting is true, UI should already reflect that.
    } else { // Enemy's turn
      setActivePlayerOrbling(null);
      setShowActionButtons(false);
      addLogMessage(`Enemy Turn: ${currentActor.name} is thinking...`);
      
      const enemyActionTimeout = setTimeout(() => {
        if (gameOver || isProcessingTurnRef.current) { // Re-check gameOver and processing state
          isProcessingTurnRef.current = false;
          return;
        }
        const freshActor = getOrblingWithLatestStats(currentActor); 
        if (freshActor && freshActor.currentHp > 0 && !freshActor.isPlayer) {
          handleEnemyTurn(freshActor);
        } else if (!gameOver) { 
          handleNextTurn();
        }
      }, 1500);
      return () => clearTimeout(enemyActionTimeout);
    }
    isProcessingTurnRef.current = false;
  }, [currentTurnIndex, turnQueue, playerParty, enemyParty, gameOver, isTargeting, addLogMessage, getOrblingWithLatestStats, handleNextTurn]); // Added playerParty, enemyParty for getOrblingWithLatestStats
  

  useEffect(() => {
    // This effect reacts to party changes to check for game over.
    if (initialBattleSetupDoneRef.current && (playerParty.length > 0 || enemyParty.length > 0)) {
        if (!gameOver) {
            checkGameOver();
        }
    }
  }, [playerParty, enemyParty, checkGameOver, gameOver]);


  const handlePlayerAttack = useCallback((attacker: Orbling, target: Orbling) => {
    if (!attacker || !target || gameOver || attacker.currentHp <= 0 || target.currentHp <= 0) return;

    isProcessingTurnRef.current = true; // Indicate processing starts
    const damage = Math.max(1, attacker.atk - target.def);
    addLogMessage(`${attacker.name} attacks ${target.name} for ${damage} damage!`);
    updateOrblingHP(target.id, damage, target.isPlayer);
    
    // Reset targeting state
    setIsTargeting(false);
    setShowActionButtons(false);
    
    if (!checkGameOver()) {
        setTimeout(() => {
            isProcessingTurnRef.current = false; // Allow next turn processing
            handleNextTurn();
        }, 1000);
    } else {
        isProcessingTurnRef.current = false; 
    }
  }, [gameOver, addLogMessage, updateOrblingHP, handleNextTurn, checkGameOver]);
  

  const handleEnemyTurn = useCallback((enemy: Orbling) => {
    if (gameOver || enemy.currentHp <= 0 || isProcessingTurnRef.current) {
      isProcessingTurnRef.current = false;
      if(!gameOver && !isProcessingTurnRef.current) handleNextTurn();
      return;
    }
    isProcessingTurnRef.current = true;

    const livingPlayerOrblings = playerParty.filter(o => o.currentHp > 0);
    if (livingPlayerOrblings.length === 0) {
      if(!gameOver) checkGameOver();
      isProcessingTurnRef.current = false;
      if(!gameOver) handleNextTurn();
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
    if (!activePlayerOrbling || gameOver || isTargeting || activePlayerOrbling.currentHp <= 0) return;
    setIsTargeting(true);
    setShowActionButtons(false); 
    addLogMessage(`${activePlayerOrbling.name}, select a target to attack.`);
  };

  const onTargetSelect = (target: Orbling) => {
    if (!activePlayerOrbling || !isTargeting || target.currentHp <= 0 || gameOver || activePlayerOrbling.currentHp <= 0) return;
    if (target.isPlayer === activePlayerOrbling.isPlayer) {
        addLogMessage("Cannot target your own team members for an attack!");
        return;
    }
    setSelectedTarget(target); // Can be useful for UI feedback
    handlePlayerAttack(activePlayerOrbling, target);
  };
  
  // Memoize the turn queue to pass to UI, ensuring it uses latest stats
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

