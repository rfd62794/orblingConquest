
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
  const { playerOrblings: contextPlayerOrblings, updateOrblingName } = useOrblings(); 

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

  // Effect to update playerParty names if they change in context during a battle
  useEffect(() => {
    if (playerParty.length > 0 && contextPlayerOrblings.length > 0 && initialBattleSetupDoneRef.current) {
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
        // Also update the name in the turnQueue if the orbling is there
        setTurnQueue(prevQueue => prevQueue.map(qOrbling => {
            const contextOrbling = contextPlayerOrblings.find(co => co.id === qOrbling.id);
            if (contextOrbling && qOrbling.isPlayer && qOrbling.name !== contextOrbling.name) {
                return {...qOrbling, name: contextOrbling.name};
            }
            return qOrbling;
        }));
         // Update currentActorForDisplay if it's a player and its name changed
        if (currentActorForDisplay && currentActorForDisplay.isPlayer) {
            const contextMatch = contextPlayerOrblings.find(co => co.id === currentActorForDisplay.id);
            if (contextMatch && currentActorForDisplay.name !== contextMatch.name) {
                setCurrentActorForDisplay(prev => prev ? {...prev, name: contextMatch.name} : null);
            }
        }
        // Update activePlayerOrbling if it exists and its name changed
        if (activePlayerOrbling) {
             const contextMatch = contextPlayerOrblings.find(co => co.id === activePlayerOrbling.id);
            if (contextMatch && activePlayerOrbling.name !== contextMatch.name) {
                setActivePlayerOrbling(prev => prev ? {...prev, name: contextMatch.name} : null);
            }
        }
      }
    }
  }, [contextPlayerOrblings, playerParty, activePlayerOrbling, currentActorForDisplay]);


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
  }, [playerParty, enemyParty, gameOver, addLogMessage]);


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
    
    let nextIndex = currentTurnIndex;
    let nextActor: Orbling | undefined = undefined;
    let loopedSafety = 0; 
  
    if (turnQueue.length === 0) {
      addLogMessage("Battle cannot proceed: Turn queue is empty. (handleNextTurn)");
      isProcessingTurnRef.current = false;
      return;
    }

    do {
      nextIndex = (nextIndex + 1);
      if (nextIndex >= turnQueue.length) {
        nextIndex = 0;
        setRoundCount(prev => {
          const newRound = prev + 1;
          addLogMessage(`Round ${newRound} begins!`);
          return newRound;
        });
      }
      
      const potentialActorInQueue = turnQueue[nextIndex];
      const actorWithLatestStats = getOrblingWithLatestStats(potentialActorInQueue);
  
      if (actorWithLatestStats && actorWithLatestStats.currentHp > 0) {
        nextActor = actorWithLatestStats;
        break; 
      }
      loopedSafety++;
      if (loopedSafety > turnQueue.length * 2) { 
        addLogMessage("Error: Could not find a living Orbling for the next turn after extensive search. (handleNextTurn)");
        if (!checkGameOver()) setGameOver("enemy_win"); 
        isProcessingTurnRef.current = false;
        return;
      }
    } while (true); 
  
    if (nextActor) {
      setCurrentTurnIndex(nextIndex);
    } else { 
      addLogMessage("Battle cannot proceed: No living Orblings found for the next turn. (handleNextTurn)");
      if(!checkGameOver()) setGameOver("enemy_win"); 
    }
    // Defer unsetting processing ref to the main useEffect that handles the actor's turn.
    // This is because setCurrentTurnIndex might not reflect immediately for that effect.
  }, [turnQueue, currentTurnIndex, gameOver, addLogMessage, checkGameOver, getOrblingWithLatestStats, setRoundCount]);


  const initializeBattle = useCallback(() => {
    isProcessingTurnRef.current = true; 
    
    const pParty = contextPlayerOrblings.map(mapContextOrblingToBattleOrbling);
    const eParty = initialEnemyPartyData.map(o => ({ ...o, currentHp: o.hp, currentMp: o.mp, isPlayer: false }));
    
    setPlayerParty(pParty);
    setEnemyParty(eParty);
    
    const allOrblingsInitial = [...pParty, ...eParty].sort((a, b) => b.spd - a.spd);
    setTurnQueue(allOrblingsInitial);
    
    setCurrentTurnIndex(-1); // Will be advanced by the first turn effect
    setRoundCount(1);
    setBattleLog(["Battle started! Round 1 begins!"]);
    setActivePlayerOrbling(null);
    setSelectedTarget(null);
    setIsTargeting(false);
    setGameOver(null);
    setShowActionButtons(false);
    setCurrentActorForDisplay(null);
    setFirstTurnProcessed(false); // Reset for new battle

    initialBattleSetupDoneRef.current = true;
    isProcessingTurnRef.current = false; 
  }, [addLogMessage, contextPlayerOrblings, mapContextOrblingToBattleOrbling]); 

  // Effect for initial battle setup
  useEffect(() => {
    if (!initialBattleSetupDoneRef.current) {
      initializeBattle();
    }
  }, [initializeBattle]); 

  // Effect to kick off the first turn once initialization is complete
  useEffect(() => {
    if (initialBattleSetupDoneRef.current && !firstTurnProcessed && 
        playerParty.length > 0 && enemyParty.length > 0 && turnQueue.length > 0 && 
        !gameOver && currentTurnIndex === -1 && !isProcessingTurnRef.current) {
      
      isProcessingTurnRef.current = true; // Guard before async operation
      const timeoutId = setTimeout(() => {
        if (!gameOver && currentTurnIndex === -1 && initialBattleSetupDoneRef.current && !firstTurnProcessed) { 
            handleNextTurn();
            setFirstTurnProcessed(true);
        }
         // isProcessingTurnRef.current = false; // Let main effect handle this
      }, 100); 
      return () => clearTimeout(timeoutId);
    }
  }, [initialBattleSetupDoneRef.current, firstTurnProcessed, playerParty, enemyParty, turnQueue, gameOver, currentTurnIndex, handleNextTurn]);


  // Main useEffect for processing the current actor's turn
  useEffect(() => {
    if (gameOver || !initialBattleSetupDoneRef.current || !firstTurnProcessed || turnQueue.length === 0 || currentTurnIndex === -1) {
      if (!gameOver && initialBattleSetupDoneRef.current && firstTurnProcessed && turnQueue.length > 0 && currentTurnIndex !== -1) {
          // If we are here, it means processing was likely interrupted or currentTurnIndex became invalid
          // isProcessingTurnRef.current = false; // Allow next turn attempt
      } else if (gameOver) {
          isProcessingTurnRef.current = false;
      }
      return;
    }
    
    if (currentTurnIndex < 0 || currentTurnIndex >= turnQueue.length) {
        console.warn(`Main useEffect: currentTurnIndex ${currentTurnIndex} is out of bounds. Queue length: ${turnQueue.length}. Attempting recovery.`);
        if (!isProcessingTurnRef.current && !gameOver) {
          // isProcessingTurnRef.current = true; // Guard next turn
          handleNextTurn();
        } else {
          // isProcessingTurnRef.current = false; // Release guard if already processing or game over
        }
        return; 
    }

    const actorInQueue = turnQueue[currentTurnIndex];
    const currentActor = getOrblingWithLatestStats(actorInQueue);

    if (!currentActor) {
        console.warn("Main useEffect: No current actor found from queue. Attempting next turn.");
        if (!isProcessingTurnRef.current && !gameOver) {
            // isProcessingTurnRef.current = true;
            handleNextTurn();
        } else {
            // isProcessingTurnRef.current = false;
        }
        return;
    }
    
    if (currentActor.currentHp <= 0) {
      // Actor might have been defeated before their turn started (e.g. by status effect, or a rapid previous turn)
      // console.log(`Main useEffect: ${currentActor.name} is defeated. Skipping.`);
      if (!isProcessingTurnRef.current && !gameOver) {
          // isProcessingTurnRef.current = true;
          handleNextTurn();
      } else {
         // isProcessingTurnRef.current = false;
      }
      return;
    }
    
    setCurrentActorForDisplay(currentActor);

    if (currentActor.isPlayer) {
      if (!isTargeting) { // Only show actions if not already targeting
        setActivePlayerOrbling(currentActor);
        setShowActionButtons(true);
        addLogMessage(`Your Turn: ${currentActor.name}. Select an action.`);
      }
      isProcessingTurnRef.current = false; // Player turn, UI interaction expected
    } else { // Enemy's turn
      setActivePlayerOrbling(null);
      setShowActionButtons(false);
      addLogMessage(`Enemy Turn: ${currentActor.name} is thinking...`);
      
      const enemyActionTimeout = setTimeout(() => {
        if (gameOver || !isProcessingTurnRef.current) { 
             if(isProcessingTurnRef.current) isProcessingTurnRef.current = false;
             return;
        }
        // Re-fetch actor to ensure it's still their turn and they are alive
        const freshActorCheckFromQueue = turnQueue[currentTurnIndex];
        const freshActorCheck = getOrblingWithLatestStats(freshActorCheckFromQueue);

        if (freshActorCheck && freshActorCheck.id === currentActor.id && freshActorCheck.currentHp > 0 && !freshActorCheck.isPlayer) {
           handleEnemyTurn(freshActorCheck); 
        } else if (!gameOver) {
            // Current actor changed or defeated during timeout
            console.log("Enemy actor changed or defeated during its turn timeout. Moving to next turn.");
            isProcessingTurnRef.current = false; // Release lock before next turn
            handleNextTurn(); 
        } else {
            isProcessingTurnRef.current = false; // Game is over
        }
      }, 1500); 
      return () => clearTimeout(enemyActionTimeout); 
    }
  }, [currentTurnIndex, turnQueue, playerParty, enemyParty, gameOver, isTargeting, addLogMessage, getOrblingWithLatestStats, handleNextTurn, firstTurnProcessed]);
  

  const handlePlayerAttack = useCallback((attacker: Orbling, target: Orbling) => {
    if (!attacker || !target || gameOver || attacker.currentHp <= 0 || target.currentHp <= 0 ) {
      isProcessingTurnRef.current = false;
      return;
    }
    if (isProcessingTurnRef.current) return; // Prevent re-entry if already processing an action

    isProcessingTurnRef.current = true; 
    const damage = Math.max(1, attacker.atk - target.def); 
    addLogMessage(`${attacker.name} attacks ${target.name} for ${damage} damage!`);
    updateOrblingHPInParty(target.id, damage, target.isPlayer);
    
    setIsTargeting(false);
    setShowActionButtons(false); 
    setActivePlayerOrbling(null); 
    
    if (!checkGameOver()) {
        const timeoutId = setTimeout(() => {
            isProcessingTurnRef.current = false; // Release lock before next turn
            handleNextTurn();
        }, 1000); 
        return () => clearTimeout(timeoutId);
    } else {
        isProcessingTurnRef.current = false; 
    }
  }, [gameOver, addLogMessage, updateOrblingHPInParty, handleNextTurn, checkGameOver]);
  

  const handleEnemyTurn = useCallback((enemy: Orbling) => {
    if (gameOver || enemy.currentHp <= 0 ) {
      isProcessingTurnRef.current = false; 
      if(!gameOver) handleNextTurn(); 
      return;
    }

    const livingPlayerOrblings = playerParty.filter(o => o.currentHp > 0);
    if (livingPlayerOrblings.length === 0) {
      checkGameOver();
      isProcessingTurnRef.current = false; 
      return;
    }

    const randomTarget = livingPlayerOrblings[Math.floor(Math.random() * livingPlayerOrblings.length)];
    const damage = Math.max(1, enemy.atk - randomTarget.def); 
    
    addLogMessage(`${enemy.name} attacks ${randomTarget.name} for ${damage} damage!`);
    updateOrblingHPInParty(randomTarget.id, damage, randomTarget.isPlayer);

    if (!checkGameOver()) {
        const timeoutId = setTimeout(() => {
            isProcessingTurnRef.current = false; // Release lock
            handleNextTurn();
        }, 1200); 
        return () => clearTimeout(timeoutId);
    } else {
         isProcessingTurnRef.current = false; 
    }
  }, [gameOver, playerParty, addLogMessage, updateOrblingHPInParty, handleNextTurn, checkGameOver]);


  const onAttackClick = () => {
    if (!activePlayerOrbling || gameOver || isTargeting || activePlayerOrbling.currentHp <= 0 || isProcessingTurnRef.current) return;
    
    setIsTargeting(true);
    setShowActionButtons(false); 
    addLogMessage(`${activePlayerOrbling.name}, select a target to attack.`);
  };

  const onTargetSelect = (target: Orbling) => {
    if (!activePlayerOrbling || !isTargeting || target.currentHp <= 0 || gameOver || activePlayerOrbling.currentHp <= 0 ) return;
     if (isProcessingTurnRef.current) return;
    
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
    updateOrblingName, // Expose this for the UI
  };
}
