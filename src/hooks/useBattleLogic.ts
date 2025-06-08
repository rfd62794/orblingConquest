
"use client";

import { useState, useEffect, useCallback } from "react";
import type { Icons } from "@/components/icons"; // For OrblingBattleCard, but it's in page.tsx

// Interfaces (can be moved to a types file later if needed)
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
  const [currentTurnIndex, setCurrentTurnIndex] = useState(0);
  const [activePlayerOrbling, setActivePlayerOrbling] = useState<Orbling | null>(null);
  const [selectedTarget, setSelectedTarget] = useState<Orbling | null>(null);
  const [isTargeting, setIsTargeting] = useState(false);
  const [gameOver, setGameOver] = useState<"player_win" | "enemy_win" | null>(null);
  const [showActionButtons, setShowActionButtons] = useState(false);
  const [roundCount, setRoundCount] = useState(1);

  const addLogMessage = useCallback((message: string) => {
    setBattleLog(prev => [message, ...prev.slice(0, 19)]); 
  }, []);

  const initializeBattle = useCallback(() => {
    const pParty = initialPlayerPartyData.map(o => ({ ...o, currentHp: o.hp, currentMp: o.mp, isPlayer: true }));
    const eParty = initialEnemyPartyData.map(o => ({ ...o, currentHp: o.hp, currentMp: o.mp, isPlayer: false }));
    
    setPlayerParty(pParty);
    setEnemyParty(eParty);
    
    setCurrentTurnIndex(0);
    setBattleLog(["Battle started!"]);
    setActivePlayerOrbling(null);
    setSelectedTarget(null);
    setIsTargeting(false);
    setGameOver(null);
    setShowActionButtons(false);
    setRoundCount(1);
    // turnQueue will be set by useEffect watching playerParty and enemyParty
  }, [addLogMessage]);

  useEffect(() => {
    initializeBattle();
  }, [initializeBattle]);

  // Effect to rebuild turnQueue whenever parties change or game over state changes
  useEffect(() => {
    if (gameOver) { // If game is over, don't rebuild queue, or clear it.
      setTurnQueue([]); 
      return;
    }
    if (playerParty.length > 0 || enemyParty.length > 0) {
      const allOrblings = [...playerParty, ...enemyParty]
        .filter(o => o.currentHp > 0) 
        .sort((a, b) => b.spd - a.spd);
      setTurnQueue(allOrblings);
    } else {
      setTurnQueue([]);
    }
  }, [playerParty, enemyParty, gameOver]);


  const updateOrblingHP = useCallback((targetId: number, damage: number, isTargetInPlayerParty: boolean) => {
    const partyUpdater = isTargetInPlayerParty ? setPlayerParty : setEnemyParty;
    partyUpdater(prevParty => prevParty.map(o => {
      if (o.id === targetId) {
        const newHp = Math.max(0, o.currentHp - damage);
        if (newHp === 0 && o.currentHp > 0) addLogMessage(`${o.name} has been defeated!`);
        return { ...o, currentHp: newHp };
      }
      return o;
    }));
  }, [addLogMessage]);

  const handleNextTurn = useCallback(() => {
    setSelectedTarget(null);
    setIsTargeting(false);
    setShowActionButtons(false); // Reset action buttons visibility

    const livingPlayerOrblings = playerParty.filter(o => o.currentHp > 0);
    const livingEnemyOrblings = enemyParty.filter(o => o.currentHp > 0);

    if (livingPlayerOrblings.length === 0 && livingEnemyOrblings.length > 0 && !gameOver) {
      setGameOver("enemy_win");
      addLogMessage("All player Orblings defeated! Enemy wins!");
      return;
    }
    if (livingEnemyOrblings.length === 0 && livingPlayerOrblings.length > 0 && !gameOver) {
      setGameOver("player_win");
      addLogMessage("All enemy Orblings defeated! Player wins!");
      return;
    }
    if (gameOver) return;

    const currentLivingQueue = [...playerParty, ...enemyParty]
        .filter(o => o.currentHp > 0)
        .sort((a, b) => b.spd - a.spd);
    
    if (currentLivingQueue.length === 0) {
        if (livingPlayerOrblings.length === 0 && !gameOver) setGameOver("enemy_win");
        else if (livingEnemyOrblings.length === 0 && !gameOver) setGameOver("player_win");
        return;
    }
    
    const currentActorInGlobalQueue = turnQueue[currentTurnIndex];
    let currentActorIndexInLivingQueue = -1;
    if(currentActorInGlobalQueue) {
        currentActorIndexInLivingQueue = currentLivingQueue.findIndex(o => o.id === currentActorInGlobalQueue.id);
    }

    let nextActorInLivingQueueIndex = 0;
    if (currentLivingQueue.length > 0) {
        if (currentActorIndexInLivingQueue !== -1 && currentActorInGlobalQueue?.currentHp > 0) { // Ensure current actor was found and alive
            nextActorInLivingQueueIndex = (currentActorIndexInLivingQueue + 1) % currentLivingQueue.length;
        } else { // Current actor defeated or not found, start from the beginning of the living queue
             nextActorInLivingQueueIndex = 0;
        }
    } else {
        return; // No living orblings
    }
    
    const nextActor = currentLivingQueue[nextActorInLivingQueueIndex];
    
    // Find the index of this nextActor in the original full turnQueue (which includes defeated orblings but is sorted by speed)
    // This is what currentTurnIndex state variable refers to.
    const globalIndexOfNextActor = turnQueue.findIndex(o => o.id === nextActor.id);

    if (globalIndexOfNextActor !== -1) {
      const previousGlobalIndex = currentTurnIndex;
      setCurrentTurnIndex(globalIndexOfNextActor);

      // Increment round count if the turn wraps around
      // A simple check: if the new global index is less than the previous global index, it's a new round.
      // Or if the living queue has shrunk such that the new actor is first but wasn't before.
      if (globalIndexOfNextActor < previousGlobalIndex && turnQueue.length > 1 && currentLivingQueue.length > 0) {
          setRoundCount(prev => prev + 1);
      } else if (currentLivingQueue.length > 0 && previousGlobalIndex === turnQueue.length -1 && globalIndexOfNextActor === 0 && turnQueue.length > 0){
          setRoundCount(prev => prev + 1);
      } else if (currentLivingQueue.length === 1 && turnQueue.filter(o => o.currentHp > 0).length === 1 && previousGlobalIndex !== -1 && turnQueue.length > 0) {
          setRoundCount(prev => prev + 1);
      }

    } else {
      // Fallback if next actor cannot be found in global queue (should be rare with robust queue updates)
      if (currentLivingQueue.length > 0) {
          const fallbackGlobalIndex = turnQueue.findIndex(o => o.id === currentLivingQueue[0].id);
          if(fallbackGlobalIndex !== -1) setCurrentTurnIndex(fallbackGlobalIndex);
          else if (!gameOver) initializeBattle(); // Drastic, but might prevent loops
      } else if (!gameOver) {
        // No one living, should be game over, already handled
      }
    }
  }, [currentTurnIndex, turnQueue, playerParty, enemyParty, addLogMessage, gameOver, initializeBattle]);


  const handlePlayerAttack = useCallback((attacker: Orbling, target: Orbling) => {
    if (!attacker || !target || gameOver) return;

    const damage = Math.max(1, attacker.atk - target.def);
    addLogMessage(`${attacker.name} attacks ${target.name} for ${damage} damage!`);
    updateOrblingHP(target.id, damage, target.isPlayer); 
        
    setTimeout(handleNextTurn, 1000);
  }, [gameOver, addLogMessage, updateOrblingHP, handleNextTurn]);
  

  const handleEnemyTurn = useCallback((enemy: Orbling) => {
    if (gameOver || enemy.currentHp <= 0) {
      handleNextTurn();
      return;
    }

    const livingPlayerOrblings = playerParty.filter(o => o.currentHp > 0);
    if (livingPlayerOrblings.length === 0) {
      handleNextTurn(); 
      return;
    }

    const randomTarget = livingPlayerOrblings[Math.floor(Math.random() * livingPlayerOrblings.length)];
    const damage = Math.max(1, enemy.atk - randomTarget.def);
    
    addLogMessage(`${enemy.name} attacks ${randomTarget.name} for ${damage} damage!`);
    updateOrblingHP(randomTarget.id, damage, randomTarget.isPlayer);

    setTimeout(handleNextTurn, 1200); 
  }, [gameOver, playerParty, addLogMessage, updateOrblingHP, handleNextTurn]);

  // Main turn processing effect
  useEffect(() => {
    if (gameOver || turnQueue.length === 0) {
      setShowActionButtons(false);
      setActivePlayerOrbling(null);
      return;
    }

    // Ensure currentTurnIndex is valid for the current turnQueue
    if (currentTurnIndex >= turnQueue.length && turnQueue.length > 0) {
        handleNextTurn(); 
        return;
    }
    
    const currentOrblingActor = turnQueue[currentTurnIndex];

    if (!currentOrblingActor && turnQueue.length > 0) {
      handleNextTurn(); 
      return;
    }
    if (!currentOrblingActor && turnQueue.length === 0 && !gameOver) {
        return; // Initializing or empty queue not game over
    }


    if (currentOrblingActor && currentOrblingActor.currentHp <= 0) {
      handleNextTurn(); 
      return;
    }
    
    // Active player's turn, waiting for action (not targeting yet)
    if (currentOrblingActor && currentOrblingActor.isPlayer && currentOrblingActor.currentHp > 0 && !isTargeting) {
      if (activePlayerOrbling?.id !== currentOrblingActor.id || !showActionButtons) {
          addLogMessage(`It's ${currentOrblingActor.name}'s turn.`);
      }
      setActivePlayerOrbling(currentOrblingActor);
      setShowActionButtons(true);
      return; 
    }

    // Player is targeting or it's an enemy's turn
    if (currentOrblingActor && currentOrblingActor.currentHp > 0) {
        if (currentOrblingActor.isPlayer) { // Player is targeting
            setActivePlayerOrbling(currentOrblingActor);
            setShowActionButtons(false); // Hide buttons while targeting
        } else { // Enemy's turn
            setActivePlayerOrbling(null);
            setShowActionButtons(false);
            if (activePlayerOrbling?.id !== currentOrblingActor.id || activePlayerOrbling === null){
                addLogMessage(`It's ${currentOrblingActor.name}'s turn.`);
            }
            
            const enemyActionTimeout = setTimeout(() => {
              // Re-fetch actor from the current turnQueue to ensure HP is up-to-date
              const freshActor = turnQueue.find(o => o.id === currentOrblingActor.id);
              if (!gameOver && freshActor && freshActor.currentHp > 0 && !freshActor.isPlayer) {
                  handleEnemyTurn(freshActor);
              } else if (!gameOver) {
                  handleNextTurn(); // Actor might have been defeated or state changed
              }
            }, 1200); 
            return () => clearTimeout(enemyActionTimeout);
        }
    }
  }, [currentTurnIndex, turnQueue, gameOver, addLogMessage, handleEnemyTurn, handleNextTurn, isTargeting, activePlayerOrbling, showActionButtons]);


  const onAttackClick = () => {
    if (!activePlayerOrbling || gameOver || isTargeting) return;
    setIsTargeting(true);
    setShowActionButtons(false);
    addLogMessage(`${activePlayerOrbling.name}, select a target to attack.`);
  };

  const onTargetSelect = (target: Orbling) => {
    if (!activePlayerOrbling || !isTargeting || target.currentHp <= 0 || gameOver || target.isPlayer) return; // Prevent targeting own team
    setSelectedTarget(target);
    // Player attack logic is now called from useEffect after target is set (or directly)
    handlePlayerAttack(activePlayerOrbling, target);
  };
  
  const currentActorForDisplay = !gameOver && turnQueue.length > 0 && currentTurnIndex < turnQueue.length ? turnQueue[currentTurnIndex] : null;

  return {
    playerParty,
    enemyParty,
    battleLog,
    turnQueue,
    currentTurnIndex,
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
