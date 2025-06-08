
"use client";

import { useEffect, useCallback, useMemo, useRef } from "react";
import { useGameData } from "@/contexts/GameDataContext";
import { useToast } from "@/hooks/use-toast";
import { useBattleStateStore, type Orbling, type BattleOutcome } from "@/services/BattleStateService";
import { BattleInitializationService, type InitializeBattleResult } from "@/services/BattleInitializationService";
import { BattleFlowService } from "@/services/BattleFlowService";
import { ActionExecutionService } from "@/services/ActionExecutionService";
import { AIControllerService } from "@/services/AIControllerService";
import { BattleOutcomeService } from "@/services/BattleOutcomeService";
import { AUTO_BATTLE_ACTION_DELAY, ENEMY_ACTION_DELAY, PLAYER_ACTION_DELAY } from "@/data/battleConstants";

export type { Orbling, BattleOutcome }; // Re-export for ExplorePage

export function useBattleLogic() {
  const gameDataContext = useGameData();
  const { gameData, isGameLoaded } = gameDataContext;
  const { toast } = useToast();

  const battleStore = useBattleStateStore();
  const {
    playerParty, enemyParty, battleLog, turnQueue,
    gameOver, battleOutcome, activePlayerOrbling, selectedTarget, isTargeting,
    showActionButtons, isAutoBattleEnabled, currentActorId, roundCount,
  } = battleStore;

  const {
    addLogMessage, setBattleOutcome, setActivePlayerOrbling, setSelectedTarget,
    setIsTargeting, setShowActionButtons, setIsAutoBattleEnabled,
  } = battleStore;

  const isProcessingTurnRef = useRef(false);
  const actionTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const gameOverRef = useRef(gameOver); // To track gameOver state inside timeouts/callbacks without causing re-runs

  // Instantiate services with necessary dependencies
  const battleFlowService = useMemo(() => new BattleFlowService(battleStore), [battleStore]);
  const actionExecutionService = useMemo(() => new ActionExecutionService(battleStore), [battleStore]);
  const aiControllerService = useMemo(() => new AIControllerService(actionExecutionService, battleStore.getState, battleStore), [actionExecutionService, battleStore]);
  const battleOutcomeService = useMemo(() => new BattleOutcomeService(gameDataContext, toast), [gameDataContext, toast]);


  useEffect(() => {
    gameOverRef.current = gameOver;
  }, [gameOver]);

  useEffect(() => {
    // Cleanup timeout on unmount
    return () => {
      if (actionTimeoutRef.current) clearTimeout(actionTimeoutRef.current);
    };
  }, []);

  const initializeBattleWrapper = useCallback((): boolean => {
    if (actionTimeoutRef.current) clearTimeout(actionTimeoutRef.current);
    isProcessingTurnRef.current = false;
    gameOverRef.current = null; // Reset local ref for gameOver

    const initialPartiesResult: InitializeBattleResult = BattleInitializationService.initializeBattle(gameData, toast);

    if (initialPartiesResult.success && initialPartiesResult.playerParty && initialPartiesResult.enemyParty) {
      const battleStarted = battleFlowService.startBattle(initialPartiesResult.playerParty, initialPartiesResult.enemyParty);
      if (battleStarted) {
        return true; // Battle setup successful
      } else {
        // startBattle itself would set gameOver if it failed internally (e.g., no living combatants after setup)
        gameOverRef.current = battleStore.getState().gameOver; // Sync local ref
        return false; // Battle setup failed within BattleFlowService
      }
    } else {
      // BattleInitializationService already toasted if it failed.
      // No need to set gameOver here as the battle hasn't even started.
      return false; // Initial party creation failed
    }
  }, [gameData, toast, battleFlowService, battleStore]);


  // Main Turn Processing Effect
  useEffect(() => {
    if (gameOverRef.current || !currentActorId || isProcessingTurnRef.current) {
      return;
    }

    isProcessingTurnRef.current = true; // Acquire lock

    const currentStoreState = battleStore.getState(); // Get fresh state for this turn
    const allParties = [...currentStoreState.playerParty, ...currentStoreState.enemyParty];
    const actor = allParties.find(o => o.id === currentActorId);

    if (!actor || actor.currentHp <= 0) {
      // Actor might have been defeated since their ID was set in queue.
      if (!gameOverRef.current) { // Only advance if game is not already over
        battleFlowService.advanceTurn();
      }
      isProcessingTurnRef.current = false; // Release lock
      return;
    }

    // Set active player orbling for UI if it's a player's manual turn
    setActivePlayerOrbling(actor.isPlayer && !currentStoreState.isAutoBattleEnabled ? actor : null);

    if (actor.isPlayer) {
      if (currentStoreState.isAutoBattleEnabled) {
        setShowActionButtons(false);
        setIsTargeting(false);
        addLogMessage(`Auto-Battle: ${actor.name} choosing action...`);
        actionTimeoutRef.current = setTimeout(() => {
          aiControllerService.processAITurn(actor, currentStoreState.playerParty, currentStoreState.enemyParty);
          if (!gameOverRef.current) battleFlowService.advanceTurn();
          isProcessingTurnRef.current = false; // Release lock after action + advance
        }, AUTO_BATTLE_ACTION_DELAY);
      } else {
        // Manual player turn: Show buttons and wait for player input
        setShowActionButtons(true);
        setIsTargeting(false);
        isProcessingTurnRef.current = false; // Release lock to allow player input
      }
    } else { // Enemy turn
      setShowActionButtons(false);
      setIsTargeting(false);
      addLogMessage(`Enemy ${actor.name} is thinking...`);
      actionTimeoutRef.current = setTimeout(() => {
        aiControllerService.processAITurn(actor, currentStoreState.playerParty, currentStoreState.enemyParty);
        if (!gameOverRef.current) battleFlowService.advanceTurn();
        isProcessingTurnRef.current = false; // Release lock after action + advance
      }, ENEMY_ACTION_DELAY);
    }
  }, [currentActorId, gameOver, battleStore, battleFlowService, actionExecutionService, aiControllerService, addLogMessage, setActivePlayerOrbling, setShowActionButtons, setIsTargeting]);


  // Handle Battle Outcome (Rewards, saving HP/MP)
  useEffect(() => {
    if (gameOver && !battleOutcome) { // Only process if game is over and outcome hasn't been set yet
        const currentStore = battleStore.getState();
        const outcomeData = battleOutcomeService.processBattleConclusion(
            gameOver, // "player_win" or "enemy_win"
            currentStore.playerParty, // Pass the current state of player party from battle
        );
        if (outcomeData) {
            setBattleOutcome(outcomeData); // Update store with the outcome
        }
    }
  }, [gameOver, battleOutcome, battleStore, battleOutcomeService, setBattleOutcome]);


  const onAttackClick = useCallback(() => {
    const currentActor = battleStore.getState().activePlayerOrbling; // Get fresh actor state
    if (gameOverRef.current || !currentActor || currentActor.currentHp <= 0 || isTargeting || isAutoBattleEnabled || isProcessingTurnRef.current) return;
    
    isProcessingTurnRef.current = true; // Acquire lock for player action sequence
    setIsTargeting(true);
    setShowActionButtons(false);
    addLogMessage(`${currentActor.name}, select a target.`);
    isProcessingTurnRef.current = false; // Release lock after setting UI, targeting will acquire its own if needed
  }, [isTargeting, isAutoBattleEnabled, battleStore, addLogMessage, setIsTargeting, setShowActionButtons]);

  const onTargetSelect = useCallback((target: Orbling) => {
    const currentActor = battleStore.getState().activePlayerOrbling; // Get fresh actor state
    // Basic validation
    if (gameOverRef.current || !currentActor || currentActor.currentHp <= 0 || target.currentHp <= 0 || !isTargeting || isAutoBattleEnabled || isProcessingTurnRef.current) {
      if (isTargeting) { // If targeting was active but something is wrong, reset UI for next manual action
        setIsTargeting(false);
        if (!isAutoBattleEnabled && currentActor && currentActor.currentHp > 0) setShowActionButtons(true);
      }
      return;
    }
    if (target.isPlayer === currentActor.isPlayer) { // Cannot target own team for attack
      addLogMessage("Cannot target your own team members for an attack!");
      setIsTargeting(false);
      setShowActionButtons(true);
      return;
    }

    isProcessingTurnRef.current = true; // Acquire lock for this action sequence
    setShowActionButtons(false); // Hide buttons during action
    setIsTargeting(false); // Clear targeting state
    
    // Use setTimeout to simulate action delay and prevent immediate re-renders/state issues
    actionTimeoutRef.current = setTimeout(() => {
      actionExecutionService.performAttackLogic(currentActor, target);
      if (!gameOverRef.current) battleFlowService.advanceTurn();
      isProcessingTurnRef.current = false; // Release lock after action + advance
    }, PLAYER_ACTION_DELAY);

  }, [isTargeting, isAutoBattleEnabled, actionExecutionService, battleFlowService, battleStore, addLogMessage, setIsTargeting, setShowActionButtons]);

  const toggleAutoBattle = useCallback(() => {
    if (gameOverRef.current || isProcessingTurnRef.current) { // Prevent toggle if game over or an action is busy
        addLogMessage(`Cannot toggle auto-battle now. ${gameOverRef.current ? 'Game over.' : 'Turn processing.'}`);
        return;
    }
    const newAutoBattleState = !battleStore.getState().isAutoBattleEnabled;
    setIsAutoBattleEnabled(newAutoBattleState); // Update store state
    addLogMessage(`Auto-Battle ${newAutoBattleState ? 'Enabled' : 'Disabled'}.`);
    
    // The main useEffect for turn processing will pick up the change in isAutoBattleEnabled
    // and adjust behavior accordingly if it's currently this player's turn.
    // No need to directly trigger actions from here if the main effect handles it.
  }, [battleStore, setIsAutoBattleEnabled, addLogMessage]);
  
  const updateOrblingNameInBattle = useCallback((orblingId: number, newName: string) => {
    gameDataContext.updateOrblingName(orblingId, newName); // Update in global context
    
    // Also update in local battle state for immediate UI reflection in battle cards
    const currentStore = battleStore.getState();
    const updatedPlayerParty = currentStore.playerParty.map(p => p.id === orblingId ? {...p, name: newName} : p);
    // Assuming enemies can't have names changed by player in battle. If they could, update enemyParty too.
    const updatedTurnQueue = currentStore.turnQueue.map(o => o.id === orblingId ? {...o, name: newName} : o);
    
    battleStore.setState({ 
        playerParty: updatedPlayerParty, 
        // enemyParty: updatedEnemyParty, // if enemies could be renamed
        turnQueue: updatedTurnQueue 
    });

    // If the currently active/selected orblings are the ones renamed, update those specific refs too
    if (currentStore.activePlayerOrbling?.id === orblingId) {
      setActivePlayerOrbling({...currentStore.activePlayerOrbling, name: newName });
    }
    if (currentStore.selectedTarget?.id === orblingId) {
      setSelectedTarget({...currentStore.selectedTarget, name: newName });
    }

  }, [gameDataContext, battleStore, setActivePlayerOrbling, setSelectedTarget]);

  const currentActorForUI = useMemo(() => {
    if (!currentActorId) return null;
    // Get the latest parties directly from the store for this memo
    const { playerParty: currentPParty, enemyParty: currentEParty } = battleStore.getState();
    const allPartiesFromStore = [...currentPParty, ...currentEParty]; 
    return allPartiesFromStore.find(o => o.id === currentActorId) || null;
  }, [currentActorId, playerParty, enemyParty]); // Depend on playerParty and enemyParty from store for re-evaluation
  
  const isBattleFullyLoadedAndActive = useMemo(() => {
    // Use the destructured, reactive state variables from the store
    return isGameLoaded &&
           (playerParty.length > 0 ||
            enemyParty.length > 0 ||
            gameOver !== null);
  }, [isGameLoaded, playerParty, enemyParty, gameOver]);


  return {
    playerParty, // These are from the destructured battleStore state
    enemyParty,
    battleLog,
    turnQueue,
    activePlayerOrbling,
    selectedTarget,
    isTargeting,
    gameOver,
    battleOutcome,
    showActionButtons,
    roundCount,
    isAutoBattleEnabled,
    currentActorId,
    initializeBattle: initializeBattleWrapper,
    onAttackClick, onTargetSelect,
    updateOrblingName: updateOrblingNameInBattle,
    toggleAutoBattle,
    currentActorForDisplay: currentActorForUI,
    isBattleReady: isBattleFullyLoadedAndActive, // Use the memoized value
    isProcessingTurn: isProcessingTurnRef.current, // Expose the ref's current value
  };
}

    
    