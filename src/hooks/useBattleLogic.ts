
"use client";

import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { useGameData, type PlayerOrbling as ContextPlayerOrbling, type LevelUpResult } from "@/contexts/GameDataContext";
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
  isPlayer: boolean;
  currentHp: number;
  currentMp: number;
  level: number;
}

export interface BattleOutcome {
    totalXpAwarded: number;
    totalRpAwarded: number;
    individualResults: LevelUpResult[];
}


const ENEMY_L3_STATS_BY_ROLE: Record<string, Omit<OrblingStats, 'maxHp' | 'maxMp'>> = {
  "Knight":        { hp: 75, mp: 15, atk: 15, def: 30, matk: 5,  mdef: 15, spd: 8  },
  "Warrior":       { hp: 60, mp: 10, atk: 30, def: 20, matk: 3,  mdef: 8,  spd: 18 },
  "Archer":        { hp: 50, mp: 20, atk: 22, def: 12, matk: 10, mdef: 10, spd: 28 },
  "Mage":          { hp: 45, mp: 40, atk: 8,  def: 10, matk: 28, mdef: 22, spd: 12 },
  "Cleric":        { hp: 55, mp: 35, atk: 10, def: 15, matk: 15, mdef: 25, spd: 10 },
  "Basic Orbling": { hp: 50, mp: 20, atk: 18, def: 18, matk: 18, mdef: 18, spd: 18 },
};

const POSSIBLE_ENEMY_ROLES: string[] = ["Knight", "Warrior", "Archer", "Mage", "Cleric", "Basic Orbling"];

const XP_REWARD_PER_BATTLE = 75;
const RP_REWARD_PER_BATTLE = 15;


export function useBattleLogic() {
  const { gameData, updateOrblingName: updateContextOrblingName, updatePlayerOrblingBattleStats, awardBattleRewards, isGameLoaded } = useGameData();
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
  const [battleOutcome, setBattleOutcome] = useState<BattleOutcome | null>(null);
  const [showActionButtons, setShowActionButtons] = useState(false);
  const [roundCount, setRoundCount] = useState(1);
  const [currentActorForDisplay, setCurrentActorForDisplay] = useState<Orbling | null>(null);
  const [isAutoBattleEnabled, setIsAutoBattleEnabled] = useState(false);

  const isProcessingTurnRef = useRef(false); // Primary lock for any turn action
  const isAutoProcessingCurrentActorRef = useRef(false); // Lock for the current actor's auto-battle sequence
  const initialBattleSetupDoneRef = useRef(false);
  const initialPlayerPartyIdsRef = useRef<number[]>([]);

  const addLogMessage = useCallback((message: string) => {
    setBattleLog(prev => [message, ...prev.slice(0, 49)]);
  }, []);

  const getOrblingWithLatestStats = useCallback((orblingFromQueue: Orbling | undefined): Orbling | undefined => {
    if (!orblingFromQueue) return undefined;
    const sourceParty = orblingFromQueue.isPlayer ? playerParty : enemyParty;
    const foundOrblingInState = sourceParty.find(o => o.id === orblingFromQueue.id);
    return foundOrblingInState ? { ...foundOrblingInState } : { ...orblingFromQueue };
  }, [playerParty, enemyParty]);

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

  const checkGameOver = useCallback(() => {
    if (!initialBattleSetupDoneRef.current || (playerParty.length === 0 && enemyParty.length === 0 && turnQueue.length === 0 && !isGameLoaded)) {
        return false;
    }

    const livingPlayerOrblings = playerParty.filter(o => o.currentHp > 0);
    const livingEnemyOrblings = enemyParty.filter(o => o.currentHp > 0);
    let newGameOverState: "player_win" | "enemy_win" | null = null;

    if (playerParty.length > 0 && livingPlayerOrblings.length === 0) {
      if (gameOver !== "enemy_win") addLogMessage("All player Orblings defeated! Enemy wins!");
      newGameOverState = "enemy_win";
    } else if (enemyParty.length > 0 && livingEnemyOrblings.length === 0 && playerParty.length > 0) {
      if (gameOver !== "player_win") addLogMessage("All enemy Orblings defeated! Player wins!");
      newGameOverState = "player_win";
    } else if (playerParty.length === 0 && enemyParty.length > 0 && isGameLoaded && initialBattleSetupDoneRef.current) {
        if (gameOver !== "enemy_win") addLogMessage("No player Orblings available for battle! Enemy wins by default.");
        newGameOverState = "enemy_win";
    }

    if (newGameOverState && gameOver !== newGameOverState) {
      setGameOver(newGameOverState);
      setShowActionButtons(false);
      setActivePlayerOrbling(null);
      setIsTargeting(false);
      isProcessingTurnRef.current = false; // Release lock on game over
      isAutoProcessingCurrentActorRef.current = false;
      return true;
    }
    return newGameOverState !== null && newGameOverState === gameOver ;
  }, [playerParty, enemyParty, addLogMessage, gameOver, turnQueue.length, isGameLoaded]);

  const handleNextTurn = useCallback(() => {
    if (checkGameOver()) {
        isProcessingTurnRef.current = false; // Ensure lock is released if game ended
        return;
    }

    if (turnQueue.length === 0 && (playerParty.length > 0 || enemyParty.length > 0)) {
      addLogMessage("Warning: Turn queue is empty but parties exist. Rebuilding queue.");
      const currentAllOrblings = [...playerParty, ...enemyParty].filter(o => o.currentHp > 0).sort((a, b) => b.spd - a.spd);
      setTurnQueue(currentAllOrblings);
      setCurrentTurnIndex(-1);
    } else if (turnQueue.length === 0) {
        addLogMessage("Battle cannot proceed: Turn queue and parties are empty.");
        if (!gameOver) setGameOver(playerParty.length === 0 && enemyParty.length > 0 ? "enemy_win" : "player_win");
        isProcessingTurnRef.current = false;
        return;
    }

    let potentialNextIndex = currentTurnIndex;
    let newRoundAdvanced = false;
    let iterations = 0;
    const maxIterations = turnQueue.length * 2 + 5;

    while (iterations < maxIterations) {
        iterations++;
        potentialNextIndex = (potentialNextIndex + 1);

        if (potentialNextIndex >= turnQueue.length) {
            potentialNextIndex = 0;
            if (!newRoundAdvanced) {
                setRoundCount(prev => {
                    const newRound = prev + 1;
                    addLogMessage(`Round ${newRound} begins!`);
                    return newRound;
                });
                newRoundAdvanced = true;
            }
        }
        
        const actorInQueue = turnQueue[potentialNextIndex];
        if (!actorInQueue) {
            addLogMessage(`Error: Actor undefined at queue index ${potentialNextIndex}.`);
            continue;
        }

        const actorWithLatestStats = getOrblingWithLatestStats(actorInQueue);

        if (actorWithLatestStats && actorWithLatestStats.currentHp > 0) {
            setCurrentTurnIndex(potentialNextIndex);
            setCurrentActorForDisplay(actorWithLatestStats);
            addLogMessage(`It's ${actorWithLatestStats.name}'s turn.`);
            isProcessingTurnRef.current = false; // Release lock, ready for main useEffect to process new actor
            return;
        }
    }

    addLogMessage("No living Orblings found for the next turn. Checking game over.");
    if (!gameOver && !checkGameOver()) {
        const anyPlayerAlive = playerParty.some(p => p.currentHp > 0);
        if (playerParty.length > 0 && !anyPlayerAlive) {
            setGameOver("enemy_win");
        } else if (enemyParty.length > 0 && playerParty.length > 0 && anyPlayerAlive && !enemyParty.some(e => e.currentHp > 0)) {
            setGameOver("player_win");
        } else {
            addLogMessage("Stalemate or error determining next actor.");
            if(playerParty.length === 0 || !anyPlayerAlive) setGameOver("enemy_win");
        }
    }
    isProcessingTurnRef.current = false; // Ensure lock is released in all paths
  }, [turnQueue, currentTurnIndex, roundCount, checkGameOver, getOrblingWithLatestStats, addLogMessage, playerParty, enemyParty, gameOver]);

  const handlePlayerAttack = useCallback((attacker: Orbling, target: Orbling) => {
    const currentAttackerStats = getOrblingWithLatestStats(attacker); // Get fresh stats
    if (!currentAttackerStats || currentAttackerStats.currentHp <= 0) {
      addLogMessage(`${attacker.name} is defeated and cannot attack.`);
      setIsTargeting(false); setSelectedTarget(null); setShowActionButtons(false); setActivePlayerOrbling(null);
      isAutoProcessingCurrentActorRef.current = false; // Reset this actor's auto-processing
      // isProcessingTurnRef is managed by handleNextTurn or game over check
      if (!checkGameOver()) handleNextTurn();
      return;
    }

    const damage = Math.max(1, currentAttackerStats.atk - target.def);
    addLogMessage(`${currentAttackerStats.name} attacks ${target.name} for ${damage} damage!`);
    updateOrblingHPInParty(target.id, damage, target.isPlayer);

    setIsTargeting(false);
    setShowActionButtons(false);
    setSelectedTarget(null);

    const gameStillGoing = !checkGameOver();

    if (gameStillGoing) {
        const timeoutId = setTimeout(() => {
            isAutoProcessingCurrentActorRef.current = false; // This specific actor's auto-battle action is done.
            handleNextTurn(); // This will eventually release isProcessingTurnRef.current
        }, 1000);
        return () => clearTimeout(timeoutId);
    } else {
        // Game over handled by checkGameOver, which also clears refs
        isAutoProcessingCurrentActorRef.current = false;
    }
  }, [addLogMessage, updateOrblingHPInParty, handleNextTurn, checkGameOver, getOrblingWithLatestStats]);

  const handleEnemyTurn = useCallback((enemy: Orbling) => {
    const currentEnemyStats = getOrblingWithLatestStats(enemy);
    if (!currentEnemyStats || currentEnemyStats.currentHp <= 0 ) {
      addLogMessage(`${enemy.name} is defeated or unavailable for enemy turn.`);
      if(!checkGameOver()) handleNextTurn(); // This will release isProcessingTurnRef
      return;
    }

    const livingPlayerOrblings = playerParty.filter(o => o.currentHp > 0);
    if (livingPlayerOrblings.length === 0) {
      if(!checkGameOver()) { /* checkGameOver will handle setting game over and releasing locks */ }
      return;
    }

    const randomTarget = livingPlayerOrblings[Math.floor(Math.random() * livingPlayerOrblings.length)];
    const damage = Math.max(1, currentEnemyStats.atk - randomTarget.def);

    addLogMessage(`${currentEnemyStats.name} attacks ${randomTarget.name} for ${damage} damage!`);
    updateOrblingHPInParty(randomTarget.id, damage, true);

    const gameStillGoing = !checkGameOver();

    if (gameStillGoing) {
        const timeoutId = setTimeout(() => {
            handleNextTurn(); // This will eventually release isProcessingTurnRef.current
        }, 1200);
        return () => clearTimeout(timeoutId);
    }
    // Game over handled by checkGameOver
  }, [playerParty, addLogMessage, updateOrblingHPInParty, handleNextTurn, checkGameOver, getOrblingWithLatestStats]);
  
  const mapContextOrblingToBattleOrbling = useCallback((co: ContextPlayerOrbling): Orbling => {
    return {
      id: co.id,
      name: co.name,
      role: co.role,
      level: co.level,
      hp: co.stats.hp,
      maxHp: co.stats.hp,
      mp: co.stats.mp,
      maxMp: co.stats.mp,
      atk: co.stats.atk,
      def: co.stats.def,
      matk: co.stats.matk,
      mdef: co.stats.mdef,
      spd: co.stats.spd,
      isPlayer: true,
      currentHp: co.currentHp,
      currentMp: co.currentMp,
    };
  }, []);

  const initializeBattle = useCallback(() => {
    initialBattleSetupDoneRef.current = false;
    isProcessingTurnRef.current = false;
    isAutoProcessingCurrentActorRef.current = false;
    setBattleOutcome(null);
    setBattleLog([]);

    const healthyActiveContextOrblings = contextPlayerOrblings.filter(
      co => co.isActivePartyMember && co.currentHp > 0
    );

    if (healthyActiveContextOrblings.length === 0 && isGameLoaded) {
        addLogMessage("No healthy active Orblings in your party!");
        toast({
            title: "No Healthy Party Members",
            description: "Select healthy Orblings or rest your party.",
            variant: "destructive",
        });
        setPlayerParty([]); setEnemyParty([]); setTurnQueue([]); setCurrentTurnIndex(-1);
        setRoundCount(1); setActivePlayerOrbling(null); setSelectedTarget(null);
        setIsTargeting(false); setGameOver(null); setShowActionButtons(false);
        setCurrentActorForDisplay(null);
        initialBattleSetupDoneRef.current = true;
        if(checkGameOver()) { /* This might set gameOver */ }
        return false;
    }

    const pPartyCandidates = healthyActiveContextOrblings.slice(0, 3);
    const pParty = pPartyCandidates.map(mapContextOrblingToBattleOrbling);
    initialPlayerPartyIdsRef.current = pParty.map(o => o.id);
    setPlayerParty(pParty);

    const eParty: Orbling[] = [];
    const usedEnemyNames: Set<string> = new Set();
    for (let i = 0; i < 3; i++) {
      const randomRoleIndex = Math.floor(Math.random() * POSSIBLE_ENEMY_ROLES.length);
      const role = POSSIBLE_ENEMY_ROLES[randomRoleIndex];
      const baseStats = ENEMY_L3_STATS_BY_ROLE[role];
      let enemyName = `Wild ${role}`;
      let nameSuffix = 1;
      while(usedEnemyNames.has(enemyName)) {
        enemyName = `Wild ${role} ${nameSuffix++}`;
      }
      usedEnemyNames.add(enemyName);
      eParty.push({
        id: 201 + i, name: enemyName, role: role, level: 3, ...baseStats,
        maxHp: baseStats.hp, maxMp: baseStats.mp, currentHp: baseStats.hp, currentMp: baseStats.mp, isPlayer: false,
      });
    }
    setEnemyParty(eParty);
    
    const allOrblingsForFirstTurn = [...pParty, ...eParty].filter(o => o.currentHp > 0).sort((a, b) => b.spd - a.spd);
    setTurnQueue(allOrblingsForFirstTurn);

    setCurrentTurnIndex(-1); setActivePlayerOrbling(null); setSelectedTarget(null);
    setIsTargeting(false); setShowActionButtons(false); setCurrentActorForDisplay(null);
    setGameOver(null); setRoundCount(1);
    addLogMessage("Battle started! Round 1 begins!");
    initialBattleSetupDoneRef.current = true; 
    
    // Directly set first actor instead of relying on useEffect to call handleNextTurn initially
    let firstActor: Orbling | undefined = undefined;
    let firstActorIndex = -1;
    for (let i = 0; i < allOrblingsForFirstTurn.length; i++) {
        const potentialActor = allOrblingsForFirstTurn[i];
        if (potentialActor && potentialActor.currentHp > 0) {
            firstActor = potentialActor;
            firstActorIndex = i;
            break;
        }
    }
    
    if (firstActor && firstActorIndex !== -1) {
        setCurrentTurnIndex(firstActorIndex);
        setCurrentActorForDisplay(firstActor);
        addLogMessage(`It's ${firstActor.name}'s turn.`);
        isProcessingTurnRef.current = false; // Ready for main useEffect to process this first actor
    } else {
        addLogMessage("Error: No living actors found at battle start to determine first turn.");
        if (!gameOver) setGameOver(pParty.length > 0 ? "enemy_win" : "player_win"); // Will also set isProcessingTurnRef false
    }
    return true;
  }, [contextPlayerOrblings, mapContextOrblingToBattleOrbling, addLogMessage, toast, isGameLoaded, checkGameOver, gameOver]);


  useEffect(() => {
    if (gameOver && initialBattleSetupDoneRef.current && !battleOutcome) {
      if (gameOver === "player_win") {
        const participatingPlayerOrblings = playerParty.filter(p => initialPlayerPartyIdsRef.current.includes(p.id) && p.currentHp >= 0); // Include those defeated during this battle
        if (participatingPlayerOrblings.length > 0) {
          const xpShare = Math.floor(XP_REWARD_PER_BATTLE / Math.max(1, participatingPlayerOrblings.length));
          const rpShare = Math.floor(RP_REWARD_PER_BATTLE / Math.max(1, participatingPlayerOrblings.length));

          const rewardsToAward = participatingPlayerOrblings.map(o => ({
            orblingId: o.id,
            xpGained: xpShare,
            rpGained: rpShare,
          }));

          const results = awardBattleRewards(rewardsToAward);
          setBattleOutcome({
            totalXpAwarded: XP_REWARD_PER_BATTLE,
            totalRpAwarded: RP_REWARD_PER_BATTLE,
            individualResults: results,
          });
        } else {
           addLogMessage("Victory, but no player Orblings were eligible for rewards.");
           setBattleOutcome({ totalXpAwarded: 0, totalRpAwarded: 0, individualResults: [] });
        }
      } else {
         setBattleOutcome(null);
      }
      // Persist final HP/MP of player orblings that were in this battle
      initialPlayerPartyIdsRef.current.forEach(orblingId => {
        const battleVersion = playerParty.find(p => p.id === orblingId);
        if (battleVersion) {
          updatePlayerOrblingBattleStats(battleVersion.id, battleVersion.currentHp, battleVersion.currentMp);
        } else {
          // If orbling was in initialPlayerPartyIdsRef but not in final playerParty (e.g. somehow removed),
          // still try to find its state in contextPlayerOrblings to ensure it's recorded if it was defeated pre-battle but somehow listed.
          // This is more of a safety net.
          const contextVersion = contextPlayerOrblings.find(co => co.id === orblingId);
          if (contextVersion) {
             updatePlayerOrblingBattleStats(contextVersion.id, contextVersion.currentHp, contextVersion.currentMp);
          }
        }
      });
    }
  }, [gameOver, playerParty, awardBattleRewards, updatePlayerOrblingBattleStats, battleOutcome, contextPlayerOrblings, addLogMessage]);


  useEffect(() => {
    if (!initialBattleSetupDoneRef.current || !currentActorForDisplay || turnQueue.length === 0) {
      if (gameOver && (isProcessingTurnRef.current || isAutoProcessingCurrentActorRef.current)) {
        isProcessingTurnRef.current = false;
        isAutoProcessingCurrentActorRef.current = false;
      }
      return;
    }
    
    // Main Turn Processing Gate
    if (gameOver || isProcessingTurnRef.current) {
      if (gameOver && isProcessingTurnRef.current) isProcessingTurnRef.current = false; // Clear lock if game ended mid-process
      if (gameOver && isAutoProcessingCurrentActorRef.current) isAutoProcessingCurrentActorRef.current = false;
      return;
    }

    // Current actor is alive and it's their turn
    if (currentActorForDisplay.currentHp <= 0) {
      addLogMessage(`${currentActorForDisplay.name} is defeated. Advancing turn.`);
      if (activePlayerOrbling?.id === currentActorForDisplay.id) {
        setActivePlayerOrbling(null); setShowActionButtons(false);
      }
      handleNextTurn(); // This will release isProcessingTurnRef
      return;
    }

    isProcessingTurnRef.current = true; // Acquire general lock for this actor's turn processing

    if (currentActorForDisplay.isPlayer) {
      if (isAutoBattleEnabled && !isTargeting && !isAutoProcessingCurrentActorRef.current) {
        isAutoProcessingCurrentActorRef.current = true; // Lock for this specific actor's auto-action
        addLogMessage(`${currentActorForDisplay.name} is auto-battling...`);
        
        const playerActorForAuto = getOrblingWithLatestStats(currentActorForDisplay); // Fresh stats
        if (!playerActorForAuto || playerActorForAuto.currentHp <= 0) {
            addLogMessage(`Auto-Battle: ${currentActorForDisplay.name} cannot act.`);
            isAutoProcessingCurrentActorRef.current = false;
            handleNextTurn(); // Releases isProcessingTurnRef
            return;
        }

        const livingEnemies = enemyParty.filter(o => o.currentHp > 0);
        if (livingEnemies.length === 0) {
          addLogMessage("Auto-Battle: No living enemies to target.");
          isAutoProcessingCurrentActorRef.current = false;
          if (!checkGameOver()) handleNextTurn(); // Releases isProcessingTurnRef
          return;
        }
        
        const randomEnemyTarget = livingEnemies[Math.floor(Math.random() * livingEnemies.length)];
        setSelectedTarget(randomEnemyTarget); // For display consistency if needed, though auto happens fast

        // Short delay to make auto-battle feel slightly less instant / allow UI to catch up
        const autoAttackTimeoutId = setTimeout(() => {
           const currentActorForAction = getOrblingWithLatestStats(playerActorForAuto);
           const currentTargetForAction = getOrblingWithLatestStats(randomEnemyTarget);

           if (currentActorForAction && currentActorForAction.currentHp > 0 &&
               currentTargetForAction && currentTargetForAction.currentHp > 0) {
               handlePlayerAttack(currentActorForAction, currentTargetForAction);
               // handlePlayerAttack's own timeout will call handleNextTurn, which releases isProcessingTurnRef.
               // isAutoProcessingCurrentActorRef is reset within handlePlayerAttack's timeout.
           } else {
               addLogMessage("Auto-battle action aborted: Actor or Target became invalid during delay.");
               setIsTargeting(false); setSelectedTarget(null);
               isAutoProcessingCurrentActorRef.current = false;
               handleNextTurn(); // Releases isProcessingTurnRef
           }
        }, 500);
        return () => clearTimeout(autoAttackTimeoutId);

      } else if (!isTargeting && !isAutoProcessingCurrentActorRef.current) { 
        setActivePlayerOrbling(currentActorForDisplay);
        setShowActionButtons(true);
        isProcessingTurnRef.current = false; // Manual turn setup is quick, release general lock. User action will re-evaluate.
      } else {
        // Player is targeting, or an auto-action for this player is already in its setTimeout.
        // isProcessingTurnRef is already true, so do nothing, let the current action resolve.
      }
    } else { // Enemy's turn
      setActivePlayerOrbling(null);
      setShowActionButtons(false);
      const enemyActionTimeoutId = setTimeout(() => {
        if (gameOver || !isProcessingTurnRef.current) { // Re-check lock in case it was released by game over
             if(gameOver && isProcessingTurnRef.current) isProcessingTurnRef.current = false;
             return;
        }
        const actorFromQueueForEnemy = turnQueue[currentTurnIndex]; 
        const stillCurrentEnemy = getOrblingWithLatestStats(actorFromQueueForEnemy);

        if (stillCurrentEnemy && stillCurrentEnemy.id === currentActorForDisplay.id && stillCurrentEnemy.currentHp > 0 && !stillCurrentEnemy.isPlayer) {
           handleEnemyTurn(stillCurrentEnemy);
           // handleEnemyTurn's own timeout will call handleNextTurn, which releases isProcessingTurnRef.
        } else if (!gameOver) { // If actor changed or died before enemy could act
            addLogMessage(`Enemy ${currentActorForDisplay.name} cannot act. Advancing turn.`);
            handleNextTurn(); // Releases isProcessingTurnRef
        }
      }, 1200);
      return () => clearTimeout(enemyActionTimeoutId);
    }
  }, [currentTurnIndex, turnQueue, gameOver, isTargeting, addLogMessage, handleNextTurn, currentActorForDisplay, activePlayerOrbling, getOrblingWithLatestStats, handleEnemyTurn, enemyParty, isAutoBattleEnabled, handlePlayerAttack, checkGameOver]);


  const onAttackClick = () => {
    if (gameOver || !activePlayerOrbling || activePlayerOrbling.currentHp <= 0 || isTargeting || isProcessingTurnRef.current || isAutoProcessingCurrentActorRef.current) return;
    setIsTargeting(true);
    setShowActionButtons(false);
    addLogMessage(`${activePlayerOrbling.name}, select a target to attack.`);
  };

  const onTargetSelect = (target: Orbling) => {
    if (gameOver || !activePlayerOrbling || activePlayerOrbling.currentHp <= 0 || target.currentHp <= 0 || !isTargeting || isProcessingTurnRef.current || isAutoProcessingCurrentActorRef.current ) return;

    if (target.isPlayer === activePlayerOrbling.isPlayer) {
        addLogMessage("Cannot target your own team members for an attack!");
        return;
    }
    isProcessingTurnRef.current = true; // Acquire lock for manual attack
    isAutoProcessingCurrentActorRef.current = false; // Ensure no auto-process flag is stuck for this manual action
    setSelectedTarget(target);
    handlePlayerAttack(activePlayerOrbling, target); // This will call handleNextTurn, releasing isProcessingTurnRef
  };

  const updateOrblingNameInBattle = useCallback((orblingId: number, newName: string) => {
    updateContextOrblingName(orblingId, newName); // Update in context first
     setPlayerParty(prev => prev.map(o => o.id === orblingId ? {...o, name: newName} : o));
     setEnemyParty(prev => prev.map(o => o.id === orblingId ? {...o, name: newName} : o)); // Though enemies usually don't get renamed by player
     setTurnQueue(prev => prev.map(o => o.id === orblingId ? {...o, name: newName} : o));
     if(currentActorForDisplay?.id === orblingId) setCurrentActorForDisplay(prev => prev ? {...prev, name: newName} : null);
     if(activePlayerOrbling?.id === orblingId) setActivePlayerOrbling(prev => prev ? {...prev, name: newName} : null);
     if(selectedTarget?.id === orblingId) setSelectedTarget(prev => prev ? {...prev, name: newName} : null);
  }, [updateContextOrblingName, currentActorForDisplay, activePlayerOrbling, selectedTarget]);


  useEffect(() => {
    if (isGameLoaded && initialBattleSetupDoneRef.current) {
      // This effect ensures that if an Orbling's name is changed in the GameData context
      // (e.g., via EditableName on a card elsewhere, then saved by context),
      // the battle UI reflects this change if that Orbling is part of the current battle.
      let nameChangedInBattle = false;
      const battlePlayerOrblingIds = playerParty.map(p => p.id);

      const updatedPlayerParty = playerParty.map(battleOrbling => {
        const contextOrbling = contextPlayerOrblings.find(co => co.id === battleOrbling.id);
        if (contextOrbling && battleOrbling.name !== contextOrbling.name) {
          nameChangedInBattle = true;
          return { ...battleOrbling, name: contextOrbling.name };
        }
        return battleOrbling;
      }).filter(p => battlePlayerOrblingIds.includes(p.id)); // Ensure we only keep orblings actually in party

      if (nameChangedInBattle) {
        setPlayerParty(updatedPlayerParty);

        setTurnQueue(prevQueue => prevQueue.map(qOrbling => {
            if (qOrbling.isPlayer) { // Only update names for player orblings from context
                const contextOrbling = contextPlayerOrblings.find(co => co.id === qOrbling.id);
                if (contextOrbling && qOrbling.name !== contextOrbling.name) {
                    return {...qOrbling, name: contextOrbling.name};
                }
            }
            return qOrbling;
        }));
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
  }, [contextPlayerOrblings, isGameLoaded, playerParty]); // Removed currentActorForDisplay, activePlayerOrbling from deps to avoid loops, contextPlayerOrblings drives this


  const liveTurnQueueForDisplay = useMemo(() => {
      // Ensure objects in turn queue for display have latest HP/MP etc. from playerParty/enemyParty states
      return turnQueue.map(qOrb => {
          const sourceParty = qOrb.isPlayer ? playerParty : enemyParty;
          const liveStatsOrb = sourceParty.find(o => o.id === qOrb.id);
          return liveStatsOrb ? {...liveStatsOrb} : qOrb; // Fallback to queue orb if not found in live parties (should not happen)
      }).filter(Boolean) as Orbling[]; // Filter out any undefined and assert type
  }, [turnQueue, playerParty, enemyParty]);

  const toggleAutoBattle = useCallback(() => {
    setIsAutoBattleEnabled(prev => {
        const newState = !prev;
        addLogMessage(`Auto-Battle ${newState ? 'Enabled' : 'Disabled'}.`);
        if (!newState) { // If disabling auto-battle
            isAutoProcessingCurrentActorRef.current = false; // Clear any actor-specific auto-processing lock
            // If a turn was being processed by auto-battle, isProcessingTurnRef might be true.
            // It will be reset by handleNextTurn when the current action completes.
            // If no action was active, and it's a player's turn to setup manually, isProcessingTurnRef should be false.
        }
        return newState;
    });
  }, [addLogMessage]);


  return {
    playerParty,
    enemyParty,
    battleLog,
    turnQueue: liveTurnQueueForDisplay,
    activePlayerOrbling,
    selectedTarget,
    isTargeting,
    gameOver,
    battleOutcome,
    showActionButtons,
    roundCount,
    initializeBattle,
    onAttackClick,
    onTargetSelect,
    currentActorForDisplay,
    updateOrblingName: updateOrblingNameInBattle,
    isBattleReady: isGameLoaded && initialBattleSetupDoneRef.current && (playerParty.length > 0 || enemyParty.length > 0),
    isAutoBattleEnabled,
    toggleAutoBattle,
    isProcessingTurn: isProcessingTurnRef.current, // Expose the primary lock state for UI
  };
}

