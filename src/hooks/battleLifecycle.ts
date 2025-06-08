
import type { Orbling, BattleOutcome, BattleStateReturnType } from "./battleState";
import type { PlayerOrbling as ContextPlayerOrbling, LevelUpResult, GameDataContextType } from "@/contexts/GameDataContext";
import { addLogMessageUtil } from "./battleUtils";
import { ENEMY_L1_BASIC_ORBLING_STATS, ENEMY_L3_STATS_BY_ROLE, POSSIBLE_ENEMY_ROLES_L3, XP_REWARD_PER_BATTLE, RP_REWARD_PER_BATTLE } from "@/data/battleConstants";

// Define ToastType locally if not easily importable, or ensure it's exported from use-toast
type ToastFunction = (options: { title: string; description?: string; variant?: "default" | "destructive", duration?: number }) => void;


export const mapContextOrblingToBattleOrblingUtil = (co: ContextPlayerOrbling): Orbling => ({
  id: co.id, name: co.name, role: co.role, level: co.level,
  hp: co.stats.hp, maxHp: co.stats.hp, mp: co.stats.mp, maxMp: co.stats.mp,
  atk: co.stats.atk, def: co.stats.def, matk: co.stats.matk, mdef: co.stats.mdef, spd: co.stats.spd,
  isPlayer: true, currentHp: co.currentHp, currentMp: co.currentMp,
});


export const checkAndHandleGameOverLogic = (battleState: BattleStateReturnType, isGameLoaded: boolean): boolean => {
  const {
    playerParty, enemyParty, gameOver, setGameOver,
    initialBattleSetupDoneRef, setShowActionButtons, setActivePlayerOrbling, setIsTargeting,
    clearAllActionTimeouts, isProcessingTurnRef, isHandlingActionDelayRef, setBattleLog
  } = battleState;

  if (!initialBattleSetupDoneRef.current && !isGameLoaded) return false; // Don't check if not setup AND not loaded (prevents premature game over on init)
  if (!initialBattleSetupDoneRef.current && isGameLoaded && playerParty.length === 0 && enemyParty.length === 0) return false; // Empty battle not yet started

  const livingPlayerOrblings = playerParty.filter(o => o.currentHp > 0);
  const livingEnemyOrblings = enemyParty.filter(o => o.currentHp > 0);
  let newGameOverState: "player_win" | "enemy_win" | null = null;

  // Check for enemy win (player party wiped)
  if (playerParty.length > 0 && livingPlayerOrblings.length === 0) {
    newGameOverState = "enemy_win";
  }
  // Check for player win (enemy party wiped, but player still has living members)
  else if (enemyParty.length > 0 && livingEnemyOrblings.length === 0 && playerParty.length > 0 && livingPlayerOrblings.length > 0) {
    newGameOverState = "player_win";
  }
  // Handle case where battle might start with no healthy players (e.g., from Explore page check)
  else if (initialBattleSetupDoneRef.current && playerParty.length > 0 && livingPlayerOrblings.length === 0 && enemyParty.length > 0) {
     newGameOverState = "enemy_win";
  }


  if (newGameOverState && gameOver !== newGameOverState) {
    setGameOver(newGameOverState);
    addLogMessageUtil(newGameOverState === "player_win" ? "All enemy Orblings defeated! Player wins!" : "All player Orblings defeated! Enemy wins!", setBattleLog);
    setShowActionButtons(false);
    setActivePlayerOrbling(null);
    setIsTargeting(false);
    clearAllActionTimeouts();
    isProcessingTurnRef.current = false;
    isHandlingActionDelayRef.current = false;
    return true;
  }
  return newGameOverState !== null && newGameOverState === gameOver;
};


export const handleBattleOutcomeLogic = (
  battleState: BattleStateReturnType,
  gameDataContext: GameDataContextType
) => {
  const { gameOver, playerParty, initialPlayerPartyIdsRef, setBattleOutcome, setBattleLog, battleOutcome: currentBattleOutcome } = battleState;
  const { gameData, awardBattleRewards, updatePlayerOrblingBattleStats, incrementCurrentAreaWins } = gameDataContext;
  const { playerOrblings: contextPlayerOrblings } = gameData;

  // Only process if game is over and outcome hasn't been set yet for this instance of game over
  if (gameOver && !currentBattleOutcome && initialPlayerPartyIdsRef.current.length > 0) {
    if (gameOver === "player_win") {
      incrementCurrentAreaWins();
      const participatingPlayerOrblings = playerParty.filter(p => initialPlayerPartyIdsRef.current.includes(p.id));

      if (participatingPlayerOrblings.length > 0) {
        const rewardsToAward = participatingPlayerOrblings.map(o => ({
          orblingId: o.id,
          xpGained: XP_REWARD_PER_BATTLE,
          rpGained: RP_REWARD_PER_BATTLE
        }));
        const results: LevelUpResult[] = awardBattleRewards(rewardsToAward);
        setBattleOutcome({
          totalXpAwarded: XP_REWARD_PER_BATTLE * participatingPlayerOrblings.length,
          totalRpAwarded: RP_REWARD_PER_BATTLE * participatingPlayerOrblings.length,
          individualResults: results
        });
      } else {
        addLogMessageUtil("Victory, but no original player Orblings were eligible for rewards.", setBattleLog);
        setBattleOutcome({ totalXpAwarded: 0, totalRpAwarded: 0, individualResults: [] });
      }
    } else { // Enemy win
      setBattleOutcome(null); // Clear outcome on loss
    }

    // Persist HP/MP for all player orblings that started the battle
    initialPlayerPartyIdsRef.current.forEach(orblingId => {
      const battleVersion = playerParty.find(p => p.id === orblingId);
      const contextOrbling = contextPlayerOrblings.find(co => co.id === orblingId);
      const finalHp = battleVersion?.currentHp ?? contextOrbling?.currentHp ?? 0;
      const finalMp = battleVersion?.currentMp ?? contextOrbling?.currentMp ?? 0;
      updatePlayerOrblingBattleStats(orblingId, finalHp, finalMp);
    });
    // initialPlayerPartyIdsRef.current = []; // Consider clearing if it causes issues, but generally okay to keep for one post-battle phase
  } else if (gameOver && !currentBattleOutcome && initialPlayerPartyIdsRef.current.length === 0) {
    setBattleOutcome(null);
    addLogMessageUtil("Battle concluded without initial player party.", setBattleLog);
  }
};

export const initializeBattleLogic = (
  battleState: BattleStateReturnType,
  gameDataContext: GameDataContextType,
  toast: ToastFunction,
  advanceTurnFunc: () => void
): boolean => {
  const {
    clearAllActionTimeouts, isProcessingTurnRef, isHandlingActionDelayRef, setIsAutoBattleEnabled,
    setBattleOutcome, setBattleLog, setPlayerParty, setEnemyParty, setTurnQueue,
    setCurrentTurnIndex, setRoundCount, setActivePlayerOrbling, setSelectedTarget,
    setIsTargeting, setGameOver, setShowActionButtons, currentActorForDisplayRef,
    initialBattleSetupDoneRef, initialPlayerPartyIdsRef, isAutoProcessingCurrentActorRef
  } = battleState;
  const { gameData, isGameLoaded } = gameDataContext;
  const { playerOrblings: contextPlayerOrblings, currentAreaWins } = gameData;

  initialBattleSetupDoneRef.current = false;
  clearAllActionTimeouts();
  isProcessingTurnRef.current = false;
  isHandlingActionDelayRef.current = false;
  isAutoProcessingCurrentActorRef.current = false;
  setIsAutoBattleEnabled(false);

  setBattleOutcome(null);
  setBattleLog([]);
  initialPlayerPartyIdsRef.current = [];


  const healthyActiveContextOrblings = contextPlayerOrblings.filter(co => co.isActivePartyMember && co.currentHp > 0);
  if (healthyActiveContextOrblings.length === 0 && isGameLoaded) {
    addLogMessageUtil("No healthy active Orblings in your party!", setBattleLog);
    toast({ title: "No Healthy Party Members", description: "Select healthy Orblings or rest your party.", variant: "destructive" });
    setPlayerParty([]); setEnemyParty([]); setTurnQueue([]); setCurrentTurnIndex(-1);
    setRoundCount(1); setActivePlayerOrbling(null); setSelectedTarget(null);
    setIsTargeting(false); setGameOver("enemy_win"); setShowActionButtons(false);
    currentActorForDisplayRef.current = null;
    initialBattleSetupDoneRef.current = true;
    return false;
  }

  const pParty = healthyActiveContextOrblings.slice(0, 3).map(mapContextOrblingToBattleOrblingUtil);
  initialPlayerPartyIdsRef.current = pParty.map(o => o.id);
  setPlayerParty(pParty);

  const eParty: Orbling[] = [];
  const usedEnemyNames: Set<string> = new Set();
  const enemyCount = 3;
  const useL1Enemies = currentAreaWins < 10;

  for (let i = 0; i < enemyCount; i++) {
    let role: string, baseStats: Omit<Orbling['stats'], 'maxHp' | 'maxMp'>, level: number;
    if (useL1Enemies) {
      role = "Basic Orbling"; baseStats = ENEMY_L1_BASIC_ORBLING_STATS; level = 1;
    } else {
      role = POSSIBLE_ENEMY_ROLES_L3[Math.floor(Math.random() * POSSIBLE_ENEMY_ROLES_L3.length)];
      baseStats = ENEMY_L3_STATS_BY_ROLE[role] || ENEMY_L3_STATS_BY_ROLE["Basic Orbling"]; level = 3;
    }
    let enemyName = `Wild ${role} L${level}`;
    let nameSuffix = 1;
    while (usedEnemyNames.has(enemyName)) { enemyName = `Wild ${role} L${level} #${nameSuffix++}`; }
    usedEnemyNames.add(enemyName);
    eParty.push({
      id: 201 + i, name: enemyName, role: role, level: level, ...baseStats,
      maxHp: baseStats.hp, maxMp: baseStats.mp, currentHp: baseStats.hp, currentMp: baseStats.mp, isPlayer: false,
    });
  }
  setEnemyParty(eParty);

  const allOrblingsForFirstTurn = [...pParty, ...eParty]
    .filter(o => o.currentHp > 0)
    .sort((a, b) => b.spd - a.spd);
  setTurnQueue(allOrblingsForFirstTurn);

  setCurrentTurnIndex(-1); // Will be advanced to 0 by advanceTurnFunc
  setActivePlayerOrbling(null);
  setSelectedTarget(null);
  setIsTargeting(false);
  setShowActionButtons(false);
  currentActorForDisplayRef.current = null;
  setGameOver(null);
  setRoundCount(0); // Will become 1 after first advanceTurnFunc which increments it
  addLogMessageUtil("Battle started!", setBattleLog);

  initialBattleSetupDoneRef.current = true;
  isProcessingTurnRef.current = true;
  advanceTurnFunc();
  return true;
};
