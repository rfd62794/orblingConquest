
"use client";

import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { useOrblings, PlayerOrbling as ContextPlayerOrbling } from "@/contexts/OrblingsContext"; 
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
  const { playerOrblings: contextPlayerOrblings, updateOrblingName: updateContextOrblingName } = useOrblings(); 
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
    return foundOrbling ? { ...foundOrbling } : orblingFromQueue; // Fallback to queue orbling if not found (should not happen ideally)
  }, [playerParty, enemyParty]);


  const checkGameOver = useCallback(() => {
    if (gameOver) return true; 

    // Ensure parties are initialized before checking
    if (playerParty.length === 0 && enemyParty.length === 0 && !initialBattleSetupDoneRef.current) {
        return false; // Battle not fully set up
    }
    
    const livingPlayerOrblings = playerParty.filter(o => o.currentHp > 0);
    const livingEnemyOrblings = enemyParty.filter(o => o.currentHp > 0);

    if (playerParty.length > 0 && livingPlayerOrblings.length === 0) { 
      addLogMessage("All player Orblings defeated! Enemy wins!");
      setGameOver("enemy_win");
      setShowActionButtons(false);
      setActivePlayerOrbling(null);
      isProcessingTurnRef.current = false; // Ensure this is reset on game over
      return true;
    }
    if (enemyParty.length > 0 && livingEnemyOrblings.length === 0) { 
      addLogMessage("All enemy Orblings defeated! Player wins!");
      setGameOver("player_win");
      setShowActionButtons(false);
      setActivePlayerOrbling(null);
      isProcessingTurnRef.current = false; // Ensure this is reset on game over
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
    // checkGameOver will be called by the turn progression logic after an action
  }, [addLogMessage]);


  const handleNextTurn = useCallback(() => {
    if (isProcessingTurnRef.current && !firstTurnProcessed) { // Allow re-entry only if it's the very first turn init
        // This condition is tricky, mainly to allow the first turn effect to call this.
        // For subsequent calls, isProcessingTurnRef should gate it.
    } else if (isProcessingTurnRef.current) {
        return;
    }
    isProcessingTurnRef.current = true;
  
    if (checkGameOver()) {
      isProcessingTurnRef.current = false;
      return;
    }
  
    if (turnQueue.length === 0) {
      addLogMessage("Battle cannot proceed: Turn queue is empty. (handleNextTurn)");
      if (!gameOver && initialBattleSetupDoneRef.current) {
        console.error("Critical: turnQueue is empty in handleNextTurn after battle setup.");
      }
      isProcessingTurnRef.current = false;
      return;
    }
    
    let nextActorFound = false;
    let potentialNextIndex = currentTurnIndex;
    let attempts = 0;
    let newRoundAdvanced = false;

    while (attempts < turnQueue.length * 2) { // Loop to find next living actor
        potentialNextIndex = (potentialNextIndex + 1);
        if (potentialNextIndex >= turnQueue.length) {
            potentialNextIndex = 0;
            if (!newRoundAdvanced) { // Ensure round count increments only once per full cycle
                setRoundCount(prev => {
                    const newRound = prev + 1;
                    addLogMessage(`Round ${newRound} begins!`);
                    return newRound;
                });
                newRoundAdvanced = true;
            }
        }

        const actorInQueue = turnQueue[potentialNextIndex];
        if (!actorInQueue) { // Should not happen if turnQueue is populated
            attempts++;
            continue;
        }
        
        const actorWithLatestStats = getOrblingWithLatestStats(actorInQueue);

        if (actorWithLatestStats && actorWithLatestStats.currentHp > 0) {
            setCurrentTurnIndex(potentialNextIndex);
            setCurrentActorForDisplay(actorWithLatestStats); // Set for main effect
            nextActorFound = true;
            break; 
        }
        attempts++;
    }

    if (!nextActorFound) {
        addLogMessage("No living Orblings found for the next turn. Checking game over.");
        if (!checkGameOver()) {
             // This case means all orblings might be defeated but checkGameOver didn't catch it,
             // or an infinite loop if no one is alive. Force a game over if not already set.
            setGameOver("enemy_win"); // Default to enemy win if unclear
        }
    }
    // isProcessingTurnRef will be set to false by the main useEffect handling the actor's turn.
    // Or if no actor found and game over is set.
    if (!nextActorFound && !gameOver) { // If loop finishes, no one found, and game not over -> something is wrong
        isProcessingTurnRef.current = false;
    }

  }, [turnQueue, currentTurnIndex, roundCount, gameOver, addLogMessage, checkGameOver, getOrblingWithLatestStats]);


  const initializeBattle = useCallback(() => {
    isProcessingTurnRef.current = true; 
    
    const activeContextOrblings = contextPlayerOrblings
        .filter(co => co.isActivePartyMember)
        .slice(0, 3); 

    if (activeContextOrblings.length === 0 && initialBattleSetupDoneRef.current) { // Only toast if setup was already done once
        addLogMessage("No active Orblings in your party! Please select up to 3 Orblings in the 'Collection' tab.");
        toast({
            title: "No Active Party",
            description: "Please select up to 3 Orblings in the 'Collection' tab to start a battle.",
            variant: "destructive",
        });
        setPlayerParty([]);
        setEnemyParty(initialEnemyPartyData.map(o => ({ ...o, currentHp: o.hp, currentMp: o.mp, isPlayer: false }))); // Still set enemies for UI
        setTurnQueue(initialEnemyPartyData.map(o => ({ ...o, currentHp: o.hp, currentMp: o.mp, isPlayer: false })).sort((a,b) => b.spd - a.spd)); // Enemies only in queue
        
        setCurrentTurnIndex(-1); 
        setRoundCount(1);
        setBattleLog(prev => ["Battle started! Round 1 begins!", ...prev.slice(0,48)]); // Prepend
        setActivePlayerOrbling(null);
        setSelectedTarget(null);
        setIsTargeting(false);
        setGameOver(null);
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
    
    setCurrentTurnIndex(-1); // Important: Reset for first turn logic
    setRoundCount(1);
    setBattleLog(["Battle started! Round 1 begins!"]);
    setActivePlayerOrbling(null);
    setSelectedTarget(null);
    setIsTargeting(false);
    setGameOver(null);
    setShowActionButtons(false);
    setCurrentActorForDisplay(null);
    setFirstTurnProcessed(false); // Reset for the first turn effect

    initialBattleSetupDoneRef.current = true;
    isProcessingTurnRef.current = false; 
  }, [contextPlayerOrblings, mapContextOrblingToBattleOrbling, addLogMessage, toast]); 

  // Effect to run initializeBattle once on mount
  useEffect(() => {
    if (!initialBattleSetupDoneRef.current) {
      initializeBattle();
    }
  }, [initializeBattle]); 

  // useEffect to handle the very first turn
  useEffect(() => {
    if (initialBattleSetupDoneRef.current && !firstTurnProcessed &&
        (playerParty.length > 0 || enemyParty.length > 0) && // Ensure at least one party has members
        turnQueue.length > 0 &&   
        !gameOver && currentTurnIndex === -1 && !isProcessingTurnRef.current) {
      
      // Condition ensures that if playerParty is empty (no active orblings), but enemyParty exists, battle can still start with enemy turn.
      
      isProcessingTurnRef.current = true;
      addLogMessage("First turn sequence initiated by effect.");
      handleNextTurn(); // Call directly
      setFirstTurnProcessed(true); 
      // isProcessingTurnRef will be reset by handleNextTurn's path or the main turn processing effect
    }
  }, [initialBattleSetupDoneRef.current, firstTurnProcessed, playerParty, enemyParty, turnQueue, gameOver, currentTurnIndex, addLogMessage, handleNextTurn]);


  // Main useEffect to process the current actor's turn
  useEffect(() => {
    if (!initialBattleSetupDoneRef.current || !firstTurnProcessed || gameOver || turnQueue.length === 0 ) {
      if (gameOver && isProcessingTurnRef.current) isProcessingTurnRef.current = false;
      return;
    }
    
    // This effect should only run if a valid turn index is set and we are not already processing.
    if (currentTurnIndex < 0 || currentTurnIndex >= turnQueue.length) {
        if (!isProcessingTurnRef.current && !gameOver) {
            // Invalid index, try to recover by getting next turn.
            // This can happen if queue shrinks or on initial setup if first turn hasn't correctly set index.
            // addLogMessage(`Invalid currentTurnIndex (${currentTurnIndex}), attempting recovery.`);
            // handleNextTurn(); // Be cautious with this, could loop if handleNextTurn doesn't resolve index
        }
        return; 
    }
    
    const actorToProcess = currentActorForDisplay; // Use the actor set by handleNextTurn

    if (!actorToProcess) {
      if (!isProcessingTurnRef.current && !gameOver) {
        // addLogMessage("No actor set for display, attempting next turn.");
        // handleNextTurn(); // If no actor, try to advance.
      }
      return;
    }

    if (actorToProcess.currentHp <= 0) {
      if (!isProcessingTurnRef.current && !gameOver) {
        // addLogMessage(`${actorToProcess.name} is defeated. Skipping turn.`);
        handleNextTurn();
      }
      return;
    }
    
    // At this point, actorToProcess is valid, alive, and it's their turn.
    if (actorToProcess.isPlayer) {
      if (!isTargeting) { 
        setActivePlayerOrbling(actorToProcess);
        setShowActionButtons(true);
        addLogMessage(`Your Turn: ${actorToProcess.name}. Select an action.`);
      }
      isProcessingTurnRef.current = false; 
    } else { // Enemy's turn
      setActivePlayerOrbling(null);
      setShowActionButtons(false);
      addLogMessage(`Enemy Turn: ${actorToProcess.name} is thinking...`);
      
      const enemyActionTimeout = setTimeout(() => {
        if (gameOver || !isProcessingTurnRef.current) { 
             if(isProcessingTurnRef.current) isProcessingTurnRef.current = false;
             return;
        }
        
        // Re-fetch the current actor from display to ensure it hasn't changed during timeout
        const stillCurrentActor = currentActorForDisplay; 
        if (stillCurrentActor && stillCurrentActor.id === actorToProcess.id && stillCurrentActor.currentHp > 0 && !stillCurrentActor.isPlayer) {
           handleEnemyTurn(stillCurrentActor); 
        } else if (!gameOver) {
            // Actor changed or was defeated during timeout
            isProcessingTurnRef.current = false; 
            handleNextTurn(); 
        } else {
            isProcessingTurnRef.current = false; 
        }
      }, 1500); 
      return () => clearTimeout(enemyActionTimeout); 
    }
  }, [currentTurnIndex, turnQueue, playerParty, enemyParty, gameOver, isTargeting, addLogMessage, handleNextTurn, firstTurnProcessed, currentActorForDisplay]);
  

  const handlePlayerAttack = useCallback((attacker: Orbling, target: Orbling) => {
    if (!attacker || !target || gameOver || attacker.currentHp <= 0 || target.currentHp <= 0 ) {
      isProcessingTurnRef.current = false;
      return;
    }
    if (isProcessingTurnRef.current) return; 

    isProcessingTurnRef.current = true; 
    const damage = Math.max(1, attacker.atk - target.def); 
    addLogMessage(`${attacker.name} attacks ${target.name} for ${damage} damage!`);
    updateOrblingHPInParty(target.id, damage, target.isPlayer);
    
    setIsTargeting(false);
    setShowActionButtons(false); 
    setActivePlayerOrbling(null); 
    
    if (!checkGameOver()) {
        const timeoutId = setTimeout(() => { // Add delay before next turn
            isProcessingTurnRef.current = false; 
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
      if(!gameOver && initialBattleSetupDoneRef.current && firstTurnProcessed) handleNextTurn(); 
      return;
    }

    const livingPlayerOrblings = playerParty.filter(o => o.currentHp > 0);
    if (livingPlayerOrblings.length === 0) {
      checkGameOver(); // This should set gameOver and stop further processing
      isProcessingTurnRef.current = false; 
      return;
    }

    const randomTarget = livingPlayerOrblings[Math.floor(Math.random() * livingPlayerOrblings.length)];
    const damage = Math.max(1, enemy.atk - randomTarget.def); 
    
    addLogMessage(`${enemy.name} attacks ${randomTarget.name} for ${damage} damage!`);
    updateOrblingHPInParty(randomTarget.id, damage, true); // Target is always player

    if (!checkGameOver()) {
        const timeoutId = setTimeout(() => { // Add delay before next turn
            isProcessingTurnRef.current = false; 
            handleNextTurn();
        }, 1200); 
        return () => clearTimeout(timeoutId);
    } else {
         isProcessingTurnRef.current = false; 
    }
  }, [gameOver, playerParty, addLogMessage, updateOrblingHPInParty, handleNextTurn, checkGameOver, firstTurnProcessed]);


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
        // Don't proceed with attack, allow re-targeting
        return;
    }
    
    setSelectedTarget(target); 
    handlePlayerAttack(activePlayerOrbling, target);
  };
  
  const updateOrblingNameInBattle = useCallback((orblingId: number, newName: string) => {
    updateContextOrblingName(orblingId, newName); // Update in context

    setPlayerParty(prev => prev.map(o => o.id === orblingId ? {...o, name: newName} : o));
    setEnemyParty(prev => prev.map(o => o.id === orblingId ? {...o, name: newName} : o)); // Though unlikely for enemies
    setTurnQueue(prev => prev.map(o => o.id === orblingId ? {...o, name: newName} : o));
    if (activePlayerOrbling?.id === orblingId) {
        setActivePlayerOrbling(prev => prev ? {...prev, name: newName} : null);
    }
    if (currentActorForDisplay?.id === orblingId) {
        setCurrentActorForDisplay(prev => prev ? {...prev, name: newName} : null);
    }
  }, [updateContextOrblingName, activePlayerOrbling, currentActorForDisplay]);

  // Sync names from context if changed externally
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
  }, [contextPlayerOrblings, playerParty, activePlayerOrbling, currentActorForDisplay]);
  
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
    updateOrblingName: updateOrblingNameInBattle, // Expose the battle-specific one
  };
}

    