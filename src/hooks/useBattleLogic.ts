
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
  const [turnQueue, setTurnQueue] = useState<Orbling[]>([]); // Static queue sorted by speed
  const [currentTurnIndex, setCurrentTurnIndex] = useState(-1); // Start before the first turn
  const [activePlayerOrbling, setActivePlayerOrbling] = useState<Orbling | null>(null);
  const [selectedTarget, setSelectedTarget] = useState<Orbling | null>(null);
  const [isTargeting, setIsTargeting] = useState(false);
  const [gameOver, setGameOver] = useState<"player_win" | "enemy_win" | null>(null);
  const [showActionButtons, setShowActionButtons] = useState(false);
  const [roundCount, setRoundCount] = useState(1);
  const [currentActorForDisplay, setCurrentActorForDisplay] = useState<Orbling | null>(null);
  
  const isProcessingTurnRef = useRef(false); // Guard against re-entrant turn processing

  const addLogMessage = useCallback((message: string) => {
    setBattleLog(prev => [message, ...prev.slice(0, 29)]); 
  }, []);

  const getOrblingWithLatestStats = useCallback((orblingFromQueue: Orbling): Orbling | undefined => {
    const sourceParty = orblingFromQueue.isPlayer ? playerParty : enemyParty;
    return sourceParty.find(o => o.id === orblingFromQueue.id);
  }, [playerParty, enemyParty]);

  const checkGameOver = useCallback(() => {
    const livingPlayerOrblings = playerParty.filter(o => o.currentHp > 0);
    const livingEnemyOrblings = enemyParty.filter(o => o.currentHp > 0);

    if (livingPlayerOrblings.length === 0 && livingEnemyOrblings.length > 0 && !gameOver) {
      addLogMessage("All player Orblings defeated! Enemy wins!");
      setGameOver("enemy_win");
      return true;
    }
    if (livingEnemyOrblings.length === 0 && livingPlayerOrblings.length > 0 && !gameOver) {
      addLogMessage("All enemy Orblings defeated! Player wins!");
      setGameOver("player_win");
      return true;
    }
    if (livingPlayerOrblings.length === 0 && livingEnemyOrblings.length === 0 && !gameOver) {
        addLogMessage("Mutual destruction! It's a draw?"); // Or handle appropriately
        setGameOver("enemy_win"); // Default to enemy win for draws for now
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
    // Game over check will be triggered by the party state change in useEffect or by handleNextTurn
  }, [addLogMessage]);


  const handleNextTurn = useCallback(() => {
    if (isProcessingTurnRef.current || gameOver) return;
    isProcessingTurnRef.current = true;

    setSelectedTarget(null);
    setIsTargeting(false);
    setShowActionButtons(false);
    setActivePlayerOrbling(null);

    if (checkGameOver()) {
      isProcessingTurnRef.current = false;
      return;
    }

    let nextIndex = currentTurnIndex;
    let attempts = 0; // To prevent infinite loops if all are defeated
    
    // eslint-disable-next-line no-constant-condition
    while (true) {
      nextIndex++;
      attempts++;

      if (nextIndex >= turnQueue.length) {
        nextIndex = 0;
        setRoundCount(prev => {
          const newRound = prev + 1;
          addLogMessage(`Round ${newRound} begins!`);
          return newRound;
        });
      }
      
      if (attempts > turnQueue.length * 2 && turnQueue.length > 0) { // Extended attempts to be safe
        // This case means we've looped through everyone twice and found no one alive
        // which should have been caught by checkGameOver earlier if parties updated correctly.
        // If not, force a game over check again or log error.
        if(!checkGameOver()){
             addLogMessage("Error: Could not find a living Orbling for the next turn.");
             // Potentially set a game over state here if not already set
        }
        isProcessingTurnRef.current = false;
        return;
      }
      if(turnQueue.length === 0){ // Should not happen if initialized correctly
         isProcessingTurnRef.current = false;
         return;
      }

      const orblingInQueue = turnQueue[nextIndex];
      const actorWithLatestStats = getOrblingWithLatestStats(orblingInQueue);

      if (actorWithLatestStats && actorWithLatestStats.currentHp > 0) {
        setCurrentTurnIndex(nextIndex);
        // The main useEffect will pick up this change and process the turn
        isProcessingTurnRef.current = false;
        return; 
      }
      
      // If we've looped through all orblings once and all are dead, checkGameOver should trigger.
      // This is an extra safeguard during the loop.
      if (attempts > turnQueue.length && !checkGameOver()) {
          // This could indicate an issue if checkGameOver isn't catching it
          // For now, this loop structure assumes checkGameOver is effective after HP updates
      }
    }
  }, [currentTurnIndex, turnQueue, gameOver, addLogMessage, checkGameOver, getOrblingWithLatestStats]);

  const initializeBattle = useCallback(() => {
    isProcessingTurnRef.current = false;
    const pParty = initialPlayerPartyData.map(o => ({ ...o, currentHp: o.hp, currentMp: o.mp, isPlayer: true }));
    const eParty = initialEnemyPartyData.map(o => ({ ...o, currentHp: o.hp, currentMp: o.mp, isPlayer: false }));
    
    setPlayerParty(pParty);
    setEnemyParty(eParty);
    
    const allOrblingsInitial = [...pParty, ...eParty].sort((a, b) => b.spd - a.spd);
    setTurnQueue(allOrblingsInitial);
    
    setCurrentTurnIndex(-1); // So that the first call to handleNextTurn starts with index 0
    setRoundCount(1);
    setBattleLog(["Battle started! Round 1 begins!"]);
    setActivePlayerOrbling(null);
    setSelectedTarget(null);
    setIsTargeting(false);
    setGameOver(null);
    setShowActionButtons(false);
    setCurrentActorForDisplay(null);
    
    // Trigger the first turn after a short delay to allow state to settle
    setTimeout(() => handleNextTurn(), 100);

  }, [addLogMessage, handleNextTurn]);


  useEffect(() => {
    initializeBattle();
  }, [initializeBattle]); // Only on mount

  // Main turn processing logic
  useEffect(() => {
    if (gameOver || currentTurnIndex < 0 || currentTurnIndex >= turnQueue.length || turnQueue.length === 0) {
      if(gameOver) {
          setCurrentActorForDisplay(null);
          setActivePlayerOrbling(null);
          setShowActionButtons(false);
      }
      return;
    }
    if (isProcessingTurnRef.current) return; // Don't process if handleNextTurn is already running

    const actorInQueue = turnQueue[currentTurnIndex];
    const currentActor = getOrblingWithLatestStats(actorInQueue);

    if (!currentActor || currentActor.currentHp <= 0) {
      // This actor is defeated or doesn't exist in live parties, skip them.
      // handleNextTurn will be called which should find the next valid actor.
      // Avoid calling handleNextTurn directly here if isProcessingTurnRef is true to prevent re-entrancy.
      // If not already processing, it's safe to try to advance.
      if (!isProcessingTurnRef.current) {
          handleNextTurn();
      }
      return;
    }
    
    setCurrentActorForDisplay(currentActor);

    if (currentActor.isPlayer) {
      if (!isTargeting) { // Only show action buttons if not already targeting
        setActivePlayerOrbling(currentActor);
        setShowActionButtons(true);
        addLogMessage(`Your Turn: ${currentActor.name}. Select an action.`);
      } else {
        // Player is targeting, activePlayerOrbling should already be set
        // and showActionButtons should be false.
        // addLogMessage(`${currentActor.name}, select a target.`); // Already handled by onAttackClick
      }
    } else { // Enemy's turn
      setActivePlayerOrbling(null);
      setShowActionButtons(false);
      addLogMessage(`Enemy Turn: ${currentActor.name} is thinking...`);
      
      const enemyActionTimeout = setTimeout(() => {
        if (gameOver) return; // Check game over state again before enemy acts
        const freshActor = getOrblingWithLatestStats(currentActor); // Get latest stats
        if (freshActor && freshActor.currentHp > 0 && !freshActor.isPlayer) {
          handleEnemyTurn(freshActor);
        } else if (!gameOver) { // Actor might have been defeated during the timeout
          handleNextTurn();
        }
      }, 1500); // Increased delay for enemy thinking
      return () => clearTimeout(enemyActionTimeout);
    }
  }, [currentTurnIndex, turnQueue, playerParty, enemyParty, gameOver, isTargeting, addLogMessage, getOrblingWithLatestStats, handleNextTurn]);
  
  // Effect to check game over whenever parties change
  useEffect(() => {
    if (playerParty.length > 0 || enemyParty.length > 0) { // Avoid check on initial empty state
        if (!gameOver) { // Only check if game is not already over
            checkGameOver();
        }
    }
  }, [playerParty, enemyParty, checkGameOver, gameOver]);


  const handlePlayerAttack = useCallback((attacker: Orbling, target: Orbling) => {
    if (!attacker || !target || gameOver || attacker.currentHp <= 0 || target.currentHp <= 0) return;

    const damage = Math.max(1, attacker.atk - target.def);
    addLogMessage(`${attacker.name} attacks ${target.name} for ${damage} damage!`);
    updateOrblingHP(target.id, damage, target.isPlayer);
        
    // setIsTargeting(false); // Will be reset by handleNextTurn
    // setShowActionButtons(false); // Will be reset by handleNextTurn
    
    // Check game over immediately after attack, then proceed to next turn
    if (!checkGameOver()) {
        setTimeout(handleNextTurn, 1000); // Delay before next turn
    } else {
        isProcessingTurnRef.current = false; // Ensure processing stops if game over
    }
  }, [gameOver, addLogMessage, updateOrblingHP, handleNextTurn, checkGameOver]);
  

  const handleEnemyTurn = useCallback((enemy: Orbling) => {
    if (gameOver || enemy.currentHp <= 0) {
      if(!gameOver) handleNextTurn(); // If enemy defeated just before its action
      return;
    }

    const livingPlayerOrblings = playerParty.filter(o => o.currentHp > 0);
    if (livingPlayerOrblings.length === 0) {
      if(!gameOver) checkGameOver(); // Should already be game over
      if(!gameOver) handleNextTurn(); // Safety call
      return;
    }

    const randomTarget = livingPlayerOrblings[Math.floor(Math.random() * livingPlayerOrblings.length)];
    const damage = Math.max(1, enemy.atk - randomTarget.def);
    
    addLogMessage(`${enemy.name} attacks ${randomTarget.name} for ${damage} damage!`);
    updateOrblingHP(randomTarget.id, damage, randomTarget.isPlayer);

    if (!checkGameOver()) {
        setTimeout(handleNextTurn, 1200); 
    } else {
         isProcessingTurnRef.current = false;
    }
  }, [gameOver, playerParty, addLogMessage, updateOrblingHP, handleNextTurn, checkGameOver]);


  const onAttackClick = () => {
    if (!activePlayerOrbling || gameOver || isTargeting || activePlayerOrbling.currentHp <= 0) return;
    setIsTargeting(true);
    setShowActionButtons(false); // Hide action buttons while targeting
    addLogMessage(`${activePlayerOrbling.name}, select a target to attack.`);
  };

  const onTargetSelect = (target: Orbling) => {
    if (!activePlayerOrbling || !isTargeting || target.currentHp <= 0 || gameOver || activePlayerOrbling.currentHp <= 0) return;
    if (target.isPlayer === activePlayerOrbling.isPlayer) {
        addLogMessage("Cannot target your own team members for an attack!");
        return;
    }
    setSelectedTarget(target);
    handlePlayerAttack(activePlayerOrbling, target);
  };
  
  return {
    playerParty,
    enemyParty,
    battleLog,
    turnQueue: turnQueue.map(getOrblingWithLatestStats).filter(Boolean) as Orbling[], // Provide UI with live queue data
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

