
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
    if (isProcessingTurnRef.current) {
      return;
    }
    isProcessingTurnRef.current = true;

    if (checkGameOver()) {
      isProcessingTurnRef.current = false;
      return;
    }

    if (turnQueue.length === 0 && (playerParty.length > 0 || enemyParty.length > 0)) {
      addLogMessage("Battle cannot proceed: Turn queue is empty but parties exist. Rebuilding queue.");
      const allOrblingsRebuild = [...playerParty, ...enemyParty].sort((a, b) => b.spd - a.spd);
      setTurnQueue(allOrblingsRebuild);
      setCurrentTurnIndex(-1); // Reset index for rebuilt queue
    } else if (turnQueue.length === 0) {
        addLogMessage("Battle cannot proceed: Turn queue and parties are empty. (handleNextTurn)");
        if (!checkGameOver()) setGameOver("enemy_win"); // Or appropriate game over state
        isProcessingTurnRef.current = false;
        return;
    }

    let potentialNextIndex = currentTurnIndex;
    let newRoundAdvanced = false;
    let iterations = 0;
    const maxIterations = turnQueue.length * 2 + 2; // Safety break for the loop

    while (iterations < maxIterations) {
        iterations++;
        potentialNextIndex = (potentialNextIndex + 1);

        if (potentialNextIndex >= turnQueue.length) {
            potentialNextIndex = 0;
            if (!newRoundAdvanced) { // Only advance round once per full queue cycle
                setRoundCount(prev => {
                    const newRound = prev + 1;
                    addLogMessage(`Round ${newRound} begins!`);
                    return newRound;
                });
                newRoundAdvanced = true;
            }
        }
        
        const actorInQueue = turnQueue[potentialNextIndex];
        if (!actorInQueue) continue; // Should not happen if queue is managed well
        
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
        setGameOver(playerParty.some(p => p.currentHp > 0) ? "enemy_win" : "player_win");
    }
    isProcessingTurnRef.current = false;

  }, [turnQueue, currentTurnIndex, roundCount, checkGameOver, getOrblingWithLatestStats, addLogMessage, playerParty, enemyParty]);
  
  const handleEnemyTurn = useCallback((enemy: Orbling) => {
    // Guard against re-entry or if current actor changed
    if (isProcessingTurnRef.current && enemy.id !== currentActorForDisplay?.id) {
        return;
    }
    isProcessingTurnRef.current = true;

    if (gameOver || enemy.currentHp <= 0 ) {
      isProcessingTurnRef.current = false;
      // If game not over and this enemy was supposed to act, but now can't, try to move to next turn.
      if(!gameOver && initialBattleSetupDoneRef.current && firstTurnProcessed) handleNextTurn();
      return;
    }

    const livingPlayerOrblings = playerParty.filter(o => o.currentHp > 0);
    if (livingPlayerOrblings.length === 0) {
      if(!checkGameOver()) { // checkGameOver will set gameOver and log message
         setGameOver("enemy_win"); // Should be redundant if checkGameOver works
      }
      isProcessingTurnRef.current = false;
      return;
    }

    // Simple AI: attack a random living player orbling
    const randomTarget = livingPlayerOrblings[Math.floor(Math.random() * livingPlayerOrblings.length)];
    const damage = Math.max(1, enemy.atk - randomTarget.def); // Basic damage calculation

    addLogMessage(`${enemy.name} attacks ${randomTarget.name} for ${damage} damage!`);
    updateOrblingHPInParty(randomTarget.id, damage, true); // true for player party target

    const gameStillGoing = !checkGameOver();

    // Delay for "thinking" then move to next turn
    if (gameStillGoing) {
        const timeoutId = setTimeout(() => {
            isProcessingTurnRef.current = false; // Allow next turn processing
            handleNextTurn();
        }, 1200); // Enemy "thinking" time
        return () => clearTimeout(timeoutId); // Cleanup timeout if component unmounts or deps change
    } else {
         isProcessingTurnRef.current = false; // Game ended
    }
  }, [gameOver, playerParty, addLogMessage, updateOrblingHPInParty, handleNextTurn, checkGameOver, firstTurnProcessed, currentActorForDisplay, getOrblingWithLatestStats]);


  const initializeBattle = useCallback(() => {
    // isProcessingTurnRef.current = true; // Not needed here, as it's synchronous setup

    const activeContextOrblingsRaw = contextPlayerOrblings.filter(co => co.isActivePartyMember);
    if (activeContextOrblingsRaw.length === 0) {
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
        setBattleLog(prev => ["Battle setup: No player Orblings. Select a party to begin.", ...prev.slice(0,48)]);
        setActivePlayerOrbling(null);
        setSelectedTarget(null);
        setIsTargeting(false);
        setGameOver(null); 
        setShowActionButtons(false);
        setCurrentActorForDisplay(null);
        setFirstTurnProcessed(false); // Reset for when a party is eventually selected
        initialBattleSetupDoneRef.current = true; 
        // isProcessingTurnRef.current = false; 
        return;
    }
    
    const activeContextOrblings = activeContextOrblingsRaw.slice(0, 3);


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
    // isProcessingTurnRef.current = false;
  }, [contextPlayerOrblings, mapContextOrblingToBattleOrbling, addLogMessage, toast]);

  // Effect to initialize battle once game data is loaded
  useEffect(() => {
    if (isGameLoaded && !initialBattleSetupDoneRef.current) {
      initializeBattle();
    }
  }, [isGameLoaded, initializeBattle]);

  // Effect to kick off the first turn once battle is initialized
  useEffect(() => {
    if (initialBattleSetupDoneRef.current && !firstTurnProcessed &&
        (playerParty.length > 0 || enemyParty.length > 0) && 
        turnQueue.length > 0 &&
        !gameOver && currentTurnIndex === -1) {

      // Do not set isProcessingTurnRef.current = true here.
      // handleNextTurn will manage it internally.
      if (!isProcessingTurnRef.current) {
          handleNextTurn();
          setFirstTurnProcessed(true);
      }
    }
  }, [initialBattleSetupDoneRef.current, firstTurnProcessed, playerParty, enemyParty, turnQueue, gameOver, currentTurnIndex, handleNextTurn]);


  // Main turn processing logic
  useEffect(() => {
    if (!initialBattleSetupDoneRef.current || !firstTurnProcessed || gameOver || turnQueue.length === 0 || isProcessingTurnRef.current) {
      if (gameOver && isProcessingTurnRef.current) isProcessingTurnRef.current = false; // Ensure ref is cleared if game over happens mid-processing
      return;
    }

    if (currentTurnIndex < 0 || currentTurnIndex >= turnQueue.length) {
        // This might happen if queue changes or index is invalid. Try to recover.
        if (!gameOver && !isProcessingTurnRef.current) {
            // isProcessingTurnRef.current = true; // No, handleNextTurn does this
            handleNextTurn();
        }
        return;
    }

    const actorToProcess = currentActorForDisplay; // Already derived from getOrblingWithLatestStats by handleNextTurn

    if (!actorToProcess) {
      // If no actor is set for the current turn index (shouldn't happen if handleNextTurn worked)
      if (!gameOver && !isProcessingTurnRef.current) {
        // isProcessingTurnRef.current = true; // No, handleNextTurn does this
        handleNextTurn();
      }
      return;
    }

    // If the identified actor is defeated, move to next turn
    if (actorToProcess.currentHp <= 0) {
      addLogMessage(`${actorToProcess.name} is defeated and cannot act.`);
      if (activePlayerOrbling?.id === actorToProcess.id) { // Clear active player if it was this one
        setActivePlayerOrbling(null);
        setShowActionButtons(false);
      }
      if (!gameOver && !isProcessingTurnRef.current) { // Check ref before calling
        // isProcessingTurnRef.current = true; // No, handleNextTurn does this
        handleNextTurn();
      }
      return;
    }

    // isProcessingTurnRef.current = true; // No, this is for the *entire* turn phase which might include async. Player actions are separate.

    if (actorToProcess.isPlayer) {
      if (!isTargeting) { // Only set up for player action if not already targeting
        setActivePlayerOrbling(actorToProcess);
        setShowActionButtons(true);
        addLogMessage(`Your Turn: ${actorToProcess.name}. Select an action.`);
        isProcessingTurnRef.current = false; // Player's turn to act, so system is not "processing" an AI turn.
      } else {
        // Player is already in targeting mode. isProcessingTurnRef should allow target selection.
        isProcessingTurnRef.current = false;
      }
    } else { // Enemy's turn
      setActivePlayerOrbling(null); // Ensure no player orbling is marked active
      setShowActionButtons(false);
      addLogMessage(`Enemy Turn: ${actorToProcess.name} is thinking...`);

      // Enemy AI action (with delay)
      // isProcessingTurnRef is set true inside handleEnemyTurn
      const enemyActionTimeout = setTimeout(() => {
        // Check if game ended or if it's still this enemy's turn AND they are alive
        if (gameOver || isProcessingTurnRef.current ) { // If already processing (e.g. by another call) or game over, bail.
             if(isProcessingTurnRef.current && gameOver) isProcessingTurnRef.current = false;
             return;
        }

        const stillCurrentActor = getOrblingWithLatestStats(turnQueue[currentTurnIndex]); // Re-fetch latest stats
        if (stillCurrentActor && stillCurrentActor.id === actorToProcess.id && stillCurrentActor.currentHp > 0 && !stillCurrentActor.isPlayer) {
           handleEnemyTurn(stillCurrentActor); // handleEnemyTurn will set/clear isProcessingTurnRef
        } else if (!gameOver && !isProcessingTurnRef.current) { // If actor changed or died, or not processing
            handleNextTurn(); // Try to move to next logical turn
        } else {
            // If game is over or currently processing, do nothing more here.
        }
      }, 1200); // "Thinking" time
      return () => clearTimeout(enemyActionTimeout); // Cleanup
    }
  }, [currentTurnIndex, turnQueue, playerParty, enemyParty, gameOver, isTargeting, addLogMessage, handleNextTurn, firstTurnProcessed, currentActorForDisplay, activePlayerOrbling, getOrblingWithLatestStats, handleEnemyTurn]);


  const handlePlayerAttack = useCallback((attacker: Orbling, target: Orbling) => {
    const currentAttackerStats = getOrblingWithLatestStats(attacker);
    if (!currentAttackerStats || currentAttackerStats.currentHp <= 0) {
      addLogMessage(`${attacker.name} is defeated and cannot attack.`);
      setIsTargeting(false);
      setSelectedTarget(null);
      setShowActionButtons(false); // No actions if defeated
      setActivePlayerOrbling(null); // No active player if defeated
      if (!isProcessingTurnRef.current && !gameOver) { // if not already processing something else and game not over
          // isProcessingTurnRef.current = true; // Let handleNextTurn manage this
          handleNextTurn(); 
      } else if (isProcessingTurnRef.current && !gameOver) {
         // If already processing, let that finish. This state (defeated attacker) should ideally be caught earlier.
      }
      return;
    }

    if (isProcessingTurnRef.current) return; // Prevent action if AI turn or other process is running
    isProcessingTurnRef.current = true; // Player action is now "processing"

    const damage = Math.max(1, currentAttackerStats.atk - target.def);
    addLogMessage(`${currentAttackerStats.name} attacks ${target.name} for ${damage} damage!`);
    updateOrblingHPInParty(target.id, damage, target.isPlayer);

    setIsTargeting(false);
    setShowActionButtons(false); // Actions done for this turn
    setActivePlayerOrbling(null); // Player's active turn ends
    setSelectedTarget(null);

    const gameStillGoing = !checkGameOver();

    if (gameStillGoing) {
        // Short delay before moving to next turn to allow UI to update and player to see result
        const timeoutId = setTimeout(() => {
            isProcessingTurnRef.current = false; // Action complete, allow next turn
            handleNextTurn();
        }, 1000); 
        return () => clearTimeout(timeoutId);
    } else {
        isProcessingTurnRef.current = false; // Game over, ensure ref is clear
    }
  }, [addLogMessage, updateOrblingHPInParty, handleNextTurn, checkGameOver, getOrblingWithLatestStats, gameOver]);


  const onAttackClick = () => {
    if (!activePlayerOrbling || activePlayerOrbling.currentHp <= 0 || gameOver || isTargeting || isProcessingTurnRef.current) return;

    setIsTargeting(true);
    setShowActionButtons(false); // Hide action buttons, show targeting UI
    addLogMessage(`${activePlayerOrbling.name}, select a target to attack.`);
  };

  const onTargetSelect = (target: Orbling) => {
    // Ensure activePlayerOrbling is still valid and alive before proceeding
    if (!activePlayerOrbling || activePlayerOrbling.currentHp <= 0 || target.currentHp <= 0 || gameOver || !isTargeting || isProcessingTurnRef.current ) return;

    // Prevent targeting own team for attack
    if (target.isPlayer === activePlayerOrbling.isPlayer) {
        addLogMessage("Cannot target your own team members for an attack!");
        return;
    }

    setSelectedTarget(target); // Visually select target (optional, if UI uses it)
    // isProcessingTurnRef will be set by handlePlayerAttack
    handlePlayerAttack(activePlayerOrbling, target);
  };

  // Function to update Orbling names in battle if changed in context
  const updateOrblingNameInBattle = useCallback((orblingId: number, newName: string) => {
    // This function is primarily for the EditableName component used by contextPlayerOrblings.
    // The battle state (playerParty) will be updated via useEffect listening to contextPlayerOrblings.
    updateContextOrblingName(orblingId, newName); 
    // No need to call saveGame here; let GameDataContext handle save triggers if desired, or user saves manually.
  }, [updateContextOrblingName]);


  // Effect to sync names from context to battle state if they change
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
        // Also update names in turnQueue if they are player orblings
        setTurnQueue(prevQueue => prevQueue.map(qOrbling => {
            const contextOrbling = contextPlayerOrblings.find(co => co.id === qOrbling.id);
            if (contextOrbling && qOrbling.isPlayer && qOrbling.name !== contextOrbling.name) {
                return {...qOrbling, name: contextOrbling.name};
            }
            return qOrbling;
        }));
        // Update currentActorForDisplay and activePlayerOrbling if their names changed
         if (currentActorForDisplay && currentActorForDisplay.isPlayer) {
            const contextMatch = contextPlayerOrblings.find(co => co.id === currentActorForDisplay.id);
            if (contextMatch && currentActorForDisplay.name !== contextMatch.name) {
                setCurrentActorForDisplay(prev => prev ? {...prev, name: contextMatch.name} : null);
            }
        }
        if (activePlayerOrbling) { // activePlayerOrbling is always a player orbling
             const contextMatch = contextPlayerOrblings.find(co => co.id === activePlayerOrbling.id);
            if (contextMatch && activePlayerOrbling.name !== contextMatch.name) {
                setActivePlayerOrbling(prev => prev ? {...prev, name: contextMatch.name} : null);
            }
        }
      }
    }
  }, [contextPlayerOrblings, playerParty, activePlayerOrbling, currentActorForDisplay, isGameLoaded]); // Dependencies for name sync

  // Memoized version of turnQueue for display to avoid unnecessary re-renders of UI elements relying on it
  // if only underlying stats (like HP) of queue members change but not the order or names.
  const liveTurnQueueForDisplay = useMemo(() => {
      // Create new objects for the display queue to ensure re-render if names/HP change
      return turnQueue.map(qOrb => {
          const liveStatsOrb = getOrblingWithLatestStats(qOrb);
          return liveStatsOrb ? {...liveStatsOrb} : null; // Return null or filter out if not found
      }).filter(Boolean) as Orbling[]; // Filter out any nulls if getOrblingWithLatestStats returns undefined
  }, [turnQueue, getOrblingWithLatestStats]); // Relies on playerParty/enemyParty via getOrblingWithLatestStats


  // Restart battle function
  const restartBattle = useCallback(() => {
    initialBattleSetupDoneRef.current = false; // Allow re-initialization
    setGameOver(null);
    setFirstTurnProcessed(false);
    setCurrentTurnIndex(-1); // Ensure first turn effect triggers correctly
    // isProcessingTurnRef.current = false; // Should be reset by end of previous operations
    if (isGameLoaded) { // Only initialize if game data context is ready
        initializeBattle();
    }
  }, [isGameLoaded, initializeBattle]);


  return {
    playerParty,
    enemyParty,
    battleLog,
    turnQueue: liveTurnQueueForDisplay, // Use the memoized version for display
    activePlayerOrbling,
    selectedTarget,
    isTargeting,
    gameOver,
    showActionButtons,
    roundCount,
    initializeBattle: restartBattle, // Expose the restart function
    onAttackClick,
    onTargetSelect,
    currentActorForDisplay,
    updateOrblingName: updateOrblingNameInBattle,
    isBattleReady: isGameLoaded && initialBattleSetupDoneRef.current && (playerParty.length > 0 || enemyParty.length > 0)
  };
}

