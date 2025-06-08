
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
  // Destructure state values for direct use in render or as dependencies for primitive values
  const {
    playerParty, enemyParty, battleLog, turnQueue,
    gameOver, battleOutcome, activePlayerOrbling, selectedTarget, isTargeting,
    showActionButtons, isAutoBattleEnabled, currentActorId, roundCount,
    isProcessingTurn,
  } = battleStore;

  // battleActionsForServices provides a stable reference to actions for services
  // Services will call actions like battleActionsForServices.setIsProcessingTurn(...)
  const battleActionsForServices = useMemo(() => ({
    addLogMessage: battleStore.addLogMessage,
    setBattleOutcome: battleStore.setBattleOutcome,
    setActivePlayerOrbling: battleStore.setActivePlayerOrbling,
    setSelectedTarget: battleStore.setSelectedTarget,
    setIsTargeting: battleStore.setIsTargeting,
    setShowActionButtons: battleStore.setShowActionButtons,
    setIsAutoBattleEnabled: battleStore.setIsAutoBattleEnabled,
    setIsProcessingTurn: battleStore.setIsProcessingTurn,
    updateOrblingHpInParty: battleStore.updateOrblingHpInParty,
    setPlayerParty: battleStore.setPlayerParty,
    setEnemyParty: battleStore.setEnemyParty,
    clearBattleLog: battleStore.clearBattleLog,
    setTurnQueue: battleStore.setTurnQueue,
    setCurrentTurnIndex: battleStore.setCurrentTurnIndex,
    setCurrentActorId: battleStore.setCurrentActorId,
    setRoundCount: battleStore.setRoundCount,
    setGameOver: battleStore.setGameOver,
    resetBattleState: battleStore.resetBattleState,
    initializeBattleParties: battleStore.initializeBattleParties,
  }), [battleStore]); // Depends on battleStore to ensure actions are fresh

  const actionTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const gameOverRef = useRef(gameOver); // Ref to track game over state to avoid stale closures in timeouts

  // Instantiate services with necessary dependencies
  const battleOutcomeService = useMemo(() => new BattleOutcomeService(gameDataContext, toast), [gameDataContext, toast]);
  const battleFlowService = useMemo(() => new BattleFlowService(useBattleStateStore.getState, battleActionsForServices, battleOutcomeService), [battleActionsForServices, battleOutcomeService]);
  const actionExecutionService = useMemo(() => new ActionExecutionService(useBattleStateStore.getState, battleActionsForServices), [battleActionsForServices]);
  const aiControllerService = useMemo(() => new AIControllerService(actionExecutionService, useBattleStateStore.getState, battleActionsForServices), [actionExecutionService, battleActionsForServices]);


  useEffect(() => {
    gameOverRef.current = gameOver;
  }, [gameOver]);

  useEffect(() => {
    return () => {
      if (actionTimeoutRef.current) clearTimeout(actionTimeoutRef.current);
    };
  }, []);

  const initializeBattleWrapper = useCallback((): boolean => {
    if (actionTimeoutRef.current) clearTimeout(actionTimeoutRef.current);
    battleStore.setIsProcessingTurn(false); // Reset processing lock
    gameOverRef.current = null; // Reset game over ref

    const initialPartiesResult = BattleInitializationService.initializeBattle(gameDataContext.gameData, toast);

    if (initialPartiesResult.success && initialPartiesResult.playerParty && initialPartiesResult.enemyParty) {
      const battleStarted = battleFlowService.startBattle(initialPartiesResult.playerParty, initialPartiesResult.enemyParty);
      if (!battleStarted) {
        // If startBattle immediately determines game over (e.g., no valid parties)
        gameOverRef.current = useBattleStateStore.getState().gameOver;
        return false;
      }
      return true;
    } else {
      // BattleInitializationService already toasted if it failed.
      return false;
    }
  }, [gameDataContext.gameData, toast, battleFlowService, battleStore]);

  useEffect(() => { // Main Turn Processing Logic
    if (gameOverRef.current || !currentActorId || isProcessingTurn) {
      return;
    }

    battleStore.setIsProcessingTurn(true); // Lock acquired

    const currentBattleState = useBattleStateStore.getState();
    const actor = [...currentBattleState.playerParty, ...currentBattleState.enemyParty].find(o => o.id === currentActorId);

    if (!actor || actor.currentHp <= 0) {
      if (!gameOverRef.current) battleFlowService.advanceTurn();
      battleStore.setIsProcessingTurn(false); // Release lock
      return;
    }

    battleStore.setActivePlayerOrbling(actor.isPlayer && !currentBattleState.isAutoBattleEnabled ? actor : null);

    if (actor.isPlayer) {
      if (currentBattleState.isAutoBattleEnabled) {
        battleStore.setShowActionButtons(false);
        battleStore.setIsTargeting(false);
        battleStore.addLogMessage(\`Auto-Battle: \${actor.name} choosing action...\`);
        actionTimeoutRef.current = setTimeout(() => {
          const latestStateForAI = useBattleStateStore.getState(); // Fetch fresh state for AI action
          aiControllerService.processAITurn(actor, latestStateForAI.playerParty, latestStateForAI.enemyParty);
          if (!gameOverRef.current) battleFlowService.advanceTurn();
          battleStore.setIsProcessingTurn(false);
        }, AUTO_BATTLE_ACTION_DELAY);
      } else { // Manual player turn
        battleStore.setShowActionButtons(true);
        battleStore.setIsTargeting(false);
        battleStore.setIsProcessingTurn(false); // Release lock, wait for player input
      }
    } else { // Enemy turn
      battleStore.setShowActionButtons(false);
      battleStore.setIsTargeting(false);
      battleStore.addLogMessage(\`Enemy \${actor.name} is thinking...\`);
      actionTimeoutRef.current = setTimeout(() => {
        const latestStateForAI = useBattleStateStore.getState(); // Fetch fresh state for AI action
        aiControllerService.processAITurn(actor, latestStateForAI.playerParty, latestStateForAI.enemyParty);
        if (!gameOverRef.current) battleFlowService.advanceTurn();
        battleStore.setIsProcessingTurn(false);
      }, ENEMY_ACTION_DELAY);
    }
  }, [currentActorId, gameOver, isAutoBattleEnabled, battleFlowService, aiControllerService, battleStore]);

  const onAttackClick = useCallback(() => {
    if (gameOverRef.current || !battleStore.activePlayerOrbling || battleStore.activePlayerOrbling.currentHp <= 0 || battleStore.isTargeting || battleStore.isAutoBattleEnabled || battleStore.isProcessingTurn) return;

    battleStore.setIsProcessingTurn(true);
    battleStore.setIsTargeting(true);
    battleStore.setShowActionButtons(false);
    battleStore.addLogMessage(\`\${battleStore.activePlayerOrbling.name}, select a target.\`);
    battleStore.setIsProcessingTurn(false); // Release lock, wait for target selection
  }, [battleStore]);

  const onTargetSelect = useCallback((target: Orbling) => {
    if (gameOverRef.current || !battleStore.activePlayerOrbling || battleStore.activePlayerOrbling.currentHp <= 0 || target.currentHp <= 0 || !battleStore.isTargeting || battleStore.isAutoBattleEnabled || battleStore.isProcessingTurn) {
      if (battleStore.isTargeting) {
        battleStore.setIsTargeting(false);
        if (!battleStore.isAutoBattleEnabled && battleStore.activePlayerOrbling && battleStore.activePlayerOrbling.currentHp > 0) {
            battleStore.setShowActionButtons(true);
        }
      }
      return;
    }
    if (target.isPlayer === battleStore.activePlayerOrbling.isPlayer) {
      battleStore.addLogMessage("Cannot target your own team members for an attack!");
      battleStore.setIsTargeting(false);
      battleStore.setShowActionButtons(true);
      return;
    }

    battleStore.setIsProcessingTurn(true);
    battleStore.setShowActionButtons(false);
    battleStore.setIsTargeting(false);

    actionTimeoutRef.current = setTimeout(() => {
      actionExecutionService.performAttackLogic(battleStore.activePlayerOrbling!, target); // activePlayerOrbling is checked above
      if (!gameOverRef.current) battleFlowService.advanceTurn();
      battleStore.setIsProcessingTurn(false);
    }, PLAYER_ACTION_DELAY);

  }, [actionExecutionService, battleFlowService, battleStore]);

  const toggleAutoBattle = useCallback(() => {
    const currentStoreState = useBattleStateStore.getState();
    if (currentStoreState.gameOver || currentStoreState.isProcessingTurn) {
        battleStore.addLogMessage(\`Cannot toggle auto-battle now. \${currentStoreState.gameOver ? 'Game over.' : 'Turn processing.'}\`);
        return;
    }
    const newAutoBattleState = !currentStoreState.isAutoBattleEnabled;
    battleStore.setIsAutoBattleEnabled(newAutoBattleState);
    battleStore.addLogMessage(\`Auto-Battle \${newAutoBattleState ? 'Enabled' : 'Disabled'}.\`);
  }, [battleStore]);

  const updateOrblingNameInBattle = useCallback((orblingId: number, newName: string) => {
    gameDataContext.updateOrblingName(orblingId, newName);

    const currentBattleStoreState = useBattleStateStore.getState();
    const updatedPlayerParty = currentBattleStoreState.playerParty.map(p => p.id === orblingId ? {...p, name: newName} : p);
    const updatedTurnQueue = currentBattleStoreState.turnQueue.map(o => o.id === orblingId && o.isPlayer ? {...o, name: newName} : o);

    battleStore.setPlayerParty(updatedPlayerParty);
    battleStore.setTurnQueue(updatedTurnQueue);

    if (currentBattleStoreState.activePlayerOrbling?.id === orblingId) {
      battleStore.setActivePlayerOrbling({...currentBattleStoreState.activePlayerOrbling, name: newName });
    }
  }, [gameDataContext, battleStore]);

  const currentActorForUI = useMemo(() => {
    if (!currentActorId) return null;
    return [...playerParty, ...enemyParty].find(o => o.id === currentActorId) || null;
  }, [currentActorId, playerParty, enemyParty]);

  const isBattleReady = useMemo(() => {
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
