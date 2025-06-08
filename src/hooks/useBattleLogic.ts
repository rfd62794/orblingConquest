
"use client";

import { useEffect, useCallback, useMemo, useRef } from "react";
import { useGameData } from "@/contexts/GameDataContext";
import { useToast } from "@/hooks/use-toast";
import { useBattleStateStore, type Orbling, type BattleOutcome } from "@/services/BattleStateService";
import { BattleInitializationService } from "@/services/BattleInitializationService";
import { BattleFlowService } from "@/services/BattleFlowService";
import { ActionExecutionService } from "@/services/ActionExecutionService";
import { AIControllerService } from "@/services/AIControllerService";
import { BattleOutcomeService } from "@/services/BattleOutcomeService";
import { AUTO_BATTLE_ACTION_DELAY, ENEMY_ACTION_DELAY, PLAYER_ACTION_DELAY } from "@/data/battleConstants";

export type { Orbling, BattleOutcome };

export function useBattleLogic() {
  const gameDataContext = useGameData();
  const { isGameLoaded } = gameDataContext;
  const { toast } = useToast();
  
  const battleStore = useBattleStateStore();
  // Destructure all state and actions needed from the store
  const {
    playerParty, enemyParty, battleLog, turnQueue,
    gameOver, battleOutcome, activePlayerOrbling, selectedTarget, isTargeting,
    showActionButtons, isAutoBattleEnabled, currentActorId, roundCount,
    isProcessingTurn, 
  } = battleStore;

  const {
    addLogMessage, setBattleOutcome: setStoreBattleOutcome, setActivePlayerOrbling, setSelectedTarget,
    setIsTargeting, setShowActionButtons, setIsAutoBattleEnabled,
    setIsProcessingTurn, 
  } = battleStore;

  const actionTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const gameOverRef = useRef(gameOver); // Use a ref for gameOver checks in async/timeout callbacks

  // Instantiate services with necessary dependencies
  const battleOutcomeService = useMemo(() => new BattleOutcomeService(gameDataContext, toast), [gameDataContext, toast]);
  const battleFlowService = useMemo(() => new BattleFlowService(useBattleStateStore.getState, battleStore, battleOutcomeService), [battleStore, battleOutcomeService]);
  const actionExecutionService = useMemo(() => new ActionExecutionService(useBattleStateStore.getState, battleStore), [battleStore]);
  const aiControllerService = useMemo(() => new AIControllerService(actionExecutionService, useBattleStateStore.getState, battleStore), [actionExecutionService, battleStore]);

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
    setIsProcessingTurn(false); 
    gameOverRef.current = null; // Reset gameOverRef for the new battle

    const initialPartiesResult = BattleInitializationService.initializeBattle(gameDataContext.gameData, toast);

    if (initialPartiesResult.success && initialPartiesResult.playerParty && initialPartiesResult.enemyParty) {
      const battleStarted = battleFlowService.startBattle(initialPartiesResult.playerParty, initialPartiesResult.enemyParty);
      if (!battleStarted) {
        // BattleFlowService.startBattle would have set gameOver and logged if it failed
        gameOverRef.current = useBattleStateStore.getState().gameOver; // Update gameOverRef if startBattle failed immediately
        return false;
      }
      return true;
    } else {
      // BattleInitializationService already toasted if it failed.
      return false;
    }
  }, [gameDataContext.gameData, toast, battleFlowService, setIsProcessingTurn]);


  useEffect(() => { // Main Turn Processing Logic
    if (gameOverRef.current || !currentActorId || isProcessingTurn) { 
      return;
    }

    setIsProcessingTurn(true); 

    // Get the most current state directly from the store *inside* the effect
    // to ensure fresh data, especially for parties.
    const currentBattleState = useBattleStateStore.getState();
    const actor = [...currentBattleState.playerParty, ...currentBattleState.enemyParty].find(o => o.id === currentActorId);

    if (!actor || actor.currentHp <= 0) {
      if (!gameOverRef.current) { // Ensure game isn't already over
         battleFlowService.advanceTurn();
      }
      setIsProcessingTurn(false); 
      return;
    }
    
    setActivePlayerOrbling(actor.isPlayer && !currentBattleState.isAutoBattleEnabled ? actor : null);

    if (actor.isPlayer) {
      if (currentBattleState.isAutoBattleEnabled) {
        setShowActionButtons(false);
        setIsTargeting(false);
        addLogMessage(`Auto-Battle: ${actor.name} choosing action...`);
        actionTimeoutRef.current = setTimeout(() => {
          // Fetch fresh parties again before AI action, as state might have changed
          const latestStateForAI = useBattleStateStore.getState();
          aiControllerService.processAITurn(actor, latestStateForAI.playerParty, latestStateForAI.enemyParty);
          if (!gameOverRef.current) battleFlowService.advanceTurn();
          setIsProcessingTurn(false); 
        }, AUTO_BATTLE_ACTION_DELAY);
      } else { 
        setShowActionButtons(true);
        setIsTargeting(false);
        setIsProcessingTurn(false); 
      }
    } else { 
      setShowActionButtons(false);
      setIsTargeting(false);
      addLogMessage(`Enemy ${actor.name} is thinking...`);
      actionTimeoutRef.current = setTimeout(() => {
         // Fetch fresh parties again before AI action
        const latestStateForAI = useBattleStateStore.getState();
        aiControllerService.processAITurn(actor, latestStateForAI.playerParty, latestStateForAI.enemyParty);
        if (!gameOverRef.current) battleFlowService.advanceTurn();
        setIsProcessingTurn(false);
      }, ENEMY_ACTION_DELAY);
    }
  // Refined dependencies: This effect should primarily run when the turn changes (currentActorId)
  // or when battle/auto-battle states change.
  // Avoid depending on playerParty/enemyParty directly here if they cause too many re-runs.
  // State is fetched fresh inside the effect.
  }, [currentActorId, gameOver, isAutoBattleEnabled, battleFlowService, aiControllerService, addLogMessage, setActivePlayerOrbling, setShowActionButtons, setIsTargeting, setIsProcessingTurn]);

  const onAttackClick = useCallback(() => {
    const currentActorFromStore = useBattleStateStore.getState().activePlayerOrbling;
    if (gameOverRef.current || !currentActorFromStore || currentActorFromStore.currentHp <= 0 || useBattleStateStore.getState().isTargeting || useBattleStateStore.getState().isAutoBattleEnabled || useBattleStateStore.getState().isProcessingTurn) return;
    
    setIsProcessingTurn(true); 
    setIsTargeting(true);
    setShowActionButtons(false);
    addLogMessage(`${currentActorFromStore.name}, select a target.`);
    setIsProcessingTurn(false); 
  }, [addLogMessage, setIsTargeting, setShowActionButtons, setIsProcessingTurn]);

  const onTargetSelect = useCallback((target: Orbling) => {
    const currentActorFromStore = useBattleStateStore.getState().activePlayerOrbling;
    if (gameOverRef.current || !currentActorFromStore || currentActorFromStore.currentHp <= 0 || target.currentHp <= 0 || !useBattleStateStore.getState().isTargeting || useBattleStateStore.getState().isAutoBattleEnabled || useBattleStateStore.getState().isProcessingTurn) {
      if (useBattleStateStore.getState().isTargeting) { 
        setIsTargeting(false);
        if (!useBattleStateStore.getState().isAutoBattleEnabled && currentActorFromStore && currentActorFromStore.currentHp > 0) {
            setShowActionButtons(true);
        }
      }
      return;
    }
    if (target.isPlayer === currentActorFromStore.isPlayer) {
      addLogMessage("Cannot target your own team members for an attack!");
      setIsTargeting(false);
      setShowActionButtons(true);
      return;
    }

    setIsProcessingTurn(true); 
    setShowActionButtons(false);
    setIsTargeting(false);
    
    actionTimeoutRef.current = setTimeout(() => {
      actionExecutionService.performAttackLogic(currentActorFromStore, target);
      if (!gameOverRef.current) battleFlowService.advanceTurn();
      setIsProcessingTurn(false); 
    }, PLAYER_ACTION_DELAY);

  }, [actionExecutionService, battleFlowService, addLogMessage, setIsTargeting, setShowActionButtons, setIsProcessingTurn]);
  
  const toggleAutoBattle = useCallback(() => {
    const currentStoreState = useBattleStateStore.getState(); 
    if (currentStoreState.gameOver || currentStoreState.isProcessingTurn) { 
        addLogMessage(`Cannot toggle auto-battle now. ${currentStoreState.gameOver ? 'Game over.' : 'Turn processing.'}`);
        return;
    }
    const newAutoBattleState = !currentStoreState.isAutoBattleEnabled;
    setIsAutoBattleEnabled(newAutoBattleState); 
    addLogMessage(`Auto-Battle ${newAutoBattleState ? 'Enabled' : 'Disabled'}.`);
    
    // If auto-battle is being turned ON and it's a player's manual turn,
    // the main useEffect (reacting to isAutoBattleEnabled change) should pick it up.
    // No need to manually re-trigger the main effect here if dependencies are set right.
  }, [setIsAutoBattleEnabled, addLogMessage]); 
  
  const updateOrblingNameInBattle = useCallback((orblingId: number, newName: string) => {
    gameDataContext.updateOrblingName(orblingId, newName); 
    
    const currentBattleStore = useBattleStateStore.getState();
    const updatedPlayerParty = currentBattleStore.playerParty.map(p => p.id === orblingId ? {...p, name: newName} : p);
    const updatedTurnQueue = currentBattleStore.turnQueue.map(o => o.id === orblingId && o.isPlayer ? {...o, name: newName} : o);
    
    // Directly update the store if necessary.
    // It's often better if components select what they need,
    // and the store updates cause re-renders naturally.
    useBattleStateStore.setState({ 
        playerParty: updatedPlayerParty,
        turnQueue: updatedTurnQueue 
    });

    if (currentBattleStore.activePlayerOrbling?.id === orblingId) {
      setActivePlayerOrbling({...currentBattleStore.activePlayerOrbling, name: newName });
    }
  }, [gameDataContext, setActivePlayerOrbling]);

  const currentActorForUI = useMemo(() => {
    if (!currentActorId) return null;
    // This relies on playerParty and enemyParty from the hook's scope.
    // These are destructured from battleStore and should be reactive.
    return [...playerParty, ...enemyParty].find(o => o.id === currentActorId) || null;
  }, [currentActorId, playerParty, enemyParty]); 
  
  const isBattleReady = useMemo(() => {
    // This also relies on reactive values from the hook's scope.
    return isGameLoaded && (playerParty.length > 0 || enemyParty.length > 0 || gameOver !== null);
  }, [isGameLoaded, playerParty, enemyParty, gameOver]);


  return {
    playerParty, 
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
    isBattleReady, 
    isProcessingTurn, 
  };
}

