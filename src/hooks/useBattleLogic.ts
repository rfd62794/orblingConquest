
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

  // Get the entire battleStore object, which includes state and actions
  const battleStore = useBattleStateStore();
  // Destructure specific state values needed for dependencies or direct use
  const {
    playerParty, enemyParty, battleLog, turnQueue,
    gameOver, battleOutcome, activePlayerOrbling, selectedTarget, isTargeting,
    showActionButtons, isAutoBattleEnabled, currentActorId, roundCount,
  } = battleStore;

  // Destructure actions (or access them via battleStore.actionName)
  const {
    addLogMessage, setBattleOutcome, setActivePlayerOrbling, setSelectedTarget,
    setIsTargeting, setShowActionButtons, setIsAutoBattleEnabled,
  } = battleStore;

  const isProcessingTurnRef = useRef(false);
  const actionTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const gameOverRef = useRef(gameOver);

  // Instantiate services with necessary dependencies
  // Pass the full battleStore (which includes getState and setState via Zustand's create)
  // and specific actions if services need them.
  const battleFlowService = useMemo(() => new BattleFlowService(battleStore), [battleStore]);
  const actionExecutionService = useMemo(() => new ActionExecutionService(battleStore), [battleStore]);
  const aiControllerService = useMemo(() => new AIControllerService(actionExecutionService, battleStore.getState, battleStore), [actionExecutionService, battleStore]);
  const battleOutcomeService = useMemo(() => new BattleOutcomeService(gameDataContext, toast, battleStore), [gameDataContext, toast, battleStore]);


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
    isProcessingTurnRef.current = false;
    gameOverRef.current = null;

    const initialPartiesResult: InitializeBattleResult = BattleInitializationService.initializeBattle(gameData, toast);

    if (initialPartiesResult.success && initialPartiesResult.playerParty && initialPartiesResult.enemyParty) {
      // BattleFlowService.startBattle will handle store updates (setPlayerParty, setEnemyParty, turnQueue, etc.)
      const battleStarted = battleFlowService.startBattle(initialPartiesResult.playerParty, initialPartiesResult.enemyParty);
      if (battleStarted) {
        return true;
      } else {
        // startBattle itself would set gameOver and log if it failed internally
        gameOverRef.current = battleStore.getState().gameOver;
        return false;
      }
    } else {
      // BattleInitializationService already toasted if it failed.
      // No need to set gameOver here as the battle hasn't even started.
      return false;
    }
  }, [gameData, toast, battleFlowService, battleStore]);


  useEffect(() => {
    if (gameOverRef.current || !currentActorId || isProcessingTurnRef.current) {
      return;
    }

    isProcessingTurnRef.current = true;

    // Get fresh state for this turn processing.
    // Services like AIController and ActionExecutionService will use battleStore.getState() internally if they need the absolute latest.
    const currentActor = [...battleStore.getState().playerParty, ...battleStore.getState().enemyParty].find(o => o.id === currentActorId);

    if (!currentActor || currentActor.currentHp <= 0) {
      if (!gameOverRef.current) {
        battleFlowService.advanceTurn();
      }
      isProcessingTurnRef.current = false;
      return;
    }

    setActivePlayerOrbling(currentActor.isPlayer && !battleStore.getState().isAutoBattleEnabled ? currentActor : null);

    if (currentActor.isPlayer) {
      if (battleStore.getState().isAutoBattleEnabled) {
        setShowActionButtons(false);
        setIsTargeting(false);
        addLogMessage(`Auto-Battle: ${currentActor.name} choosing action...`);
        actionTimeoutRef.current = setTimeout(() => {
          aiControllerService.processAITurn(currentActor, battleStore.getState().playerParty, battleStore.getState().enemyParty);
          if (!gameOverRef.current) battleFlowService.advanceTurn();
          isProcessingTurnRef.current = false;
        }, AUTO_BATTLE_ACTION_DELAY);
      } else {
        setShowActionButtons(true);
        setIsTargeting(false);
        isProcessingTurnRef.current = false;
      }
    } else { // Enemy turn
      setShowActionButtons(false);
      setIsTargeting(false);
      addLogMessage(`Enemy ${currentActor.name} is thinking...`);
      actionTimeoutRef.current = setTimeout(() => {
        aiControllerService.processAITurn(currentActor, battleStore.getState().playerParty, battleStore.getState().enemyParty);
        if (!gameOverRef.current) battleFlowService.advanceTurn();
        isProcessingTurnRef.current = false;
      }, ENEMY_ACTION_DELAY);
    }
  }, [currentActorId, gameOver, battleStore, battleFlowService, actionExecutionService, aiControllerService, addLogMessage, setActivePlayerOrbling, setShowActionButtons, setIsTargeting]);


  useEffect(() => {
    if (gameOver && !battleOutcome) {
      battleFlowService.handleBattleConclusion(); // BattleFlowService now triggers outcome processing
    }
  }, [gameOver, battleOutcome, battleFlowService]);


  const onAttackClick = useCallback(() => {
    const currentActorFromStore = battleStore.getState().activePlayerOrbling;
    if (gameOverRef.current || !currentActorFromStore || currentActorFromStore.currentHp <= 0 || battleStore.getState().isTargeting || battleStore.getState().isAutoBattleEnabled || isProcessingTurnRef.current) return;
    
    isProcessingTurnRef.current = true;
    setIsTargeting(true);
    setShowActionButtons(false);
    addLogMessage(`${currentActorFromStore.name}, select a target.`);
    isProcessingTurnRef.current = false;
  }, [battleStore, addLogMessage, setIsTargeting, setShowActionButtons]);

  const onTargetSelect = useCallback((target: Orbling) => {
    const currentActorFromStore = battleStore.getState().activePlayerOrbling;
    if (gameOverRef.current || !currentActorFromStore || currentActorFromStore.currentHp <= 0 || target.currentHp <= 0 || !battleStore.getState().isTargeting || battleStore.getState().isAutoBattleEnabled || isProcessingTurnRef.current) {
      if (battleStore.getState().isTargeting) {
        setIsTargeting(false);
        if (!battleStore.getState().isAutoBattleEnabled && currentActorFromStore && currentActorFromStore.currentHp > 0) setShowActionButtons(true);
      }
      return;
    }
    if (target.isPlayer === currentActorFromStore.isPlayer) {
      addLogMessage("Cannot target your own team members for an attack!");
      setIsTargeting(false);
      setShowActionButtons(true);
      return;
    }

    isProcessingTurnRef.current = true;
    setShowActionButtons(false);
    setIsTargeting(false);
    
    actionTimeoutRef.current = setTimeout(() => {
      actionExecutionService.performAttackLogic(currentActorFromStore, target);
      if (!gameOverRef.current) battleFlowService.advanceTurn();
      isProcessingTurnRef.current = false;
    }, PLAYER_ACTION_DELAY);

  }, [actionExecutionService, battleFlowService, battleStore, addLogMessage, setIsTargeting, setShowActionButtons]);

  const toggleAutoBattle = useCallback(() => {
    if (gameOverRef.current || isProcessingTurnRef.current) {
        addLogMessage(`Cannot toggle auto-battle now. ${gameOverRef.current ? 'Game over.' : 'Turn processing.'}`);
        return;
    }
    const newAutoBattleState = !battleStore.getState().isAutoBattleEnabled;
    setIsAutoBattleEnabled(newAutoBattleState);
    addLogMessage(`Auto-Battle ${newAutoBattleState ? 'Enabled' : 'Disabled'}.`);
    
    // The main useEffect for turn processing will pick up the change
    // and adjust behavior if it's currently this player's turn.
  }, [battleStore, addLogMessage, setIsAutoBattleEnabled]);
  
  const updateOrblingNameInBattle = useCallback((orblingId: number, newName: string) => {
    gameDataContext.updateOrblingName(orblingId, newName);
    
    const currentStore = battleStore.getState();
    const updatedPlayerParty = currentStore.playerParty.map(p => p.id === orblingId ? {...p, name: newName} : p);
    const updatedTurnQueue = currentStore.turnQueue.map(o => o.id === orblingId && o.isPlayer ? {...o, name: newName} : o);
    
    battleStore.setState({ 
        playerParty: updatedPlayerParty,
        turnQueue: updatedTurnQueue 
    });

    if (currentStore.activePlayerOrbling?.id === orblingId) {
      setActivePlayerOrbling({...currentStore.activePlayerOrbling, name: newName });
    }
    if (currentStore.selectedTarget?.id === orblingId && currentStore.selectedTarget.isPlayer) {
      setSelectedTarget({...currentStore.selectedTarget, name: newName });
    }

  }, [gameDataContext, battleStore, setActivePlayerOrbling, setSelectedTarget]);

  const currentActorForUI = useMemo(() => {
    if (!currentActorId) return null;
    const allPartiesFromStore = [...playerParty, ...enemyParty]; 
    return allPartiesFromStore.find(o => o.id === currentActorId) || null;
  }, [currentActorId, playerParty, enemyParty]); 
  
  const isBattleFullyLoadedAndActive = useMemo(() => {
    // Use the destructured, reactive state variables from the store
    return isGameLoaded &&
           (playerParty.length > 0 ||
            enemyParty.length > 0 ||
            gameOver !== null);
  }, [isGameLoaded, playerParty, enemyParty, gameOver]); // Correct dependencies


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
    isBattleReady: isBattleFullyLoadedAndActive, 
    isProcessingTurn: isProcessingTurnRef.current, 
  };
}
