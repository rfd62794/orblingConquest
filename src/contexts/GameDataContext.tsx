
"use client";

import type { ReactNode } from 'react';
import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { useToast } from '@/hooks/use-toast';

// --- Interfaces ---

export interface BaseOrblingL1Stats {
  hp: number; mp: number; atk: number; def: number; matk: number; mdef: number; spd: number;
}

export interface PlayerOrblingStats {
  hp: number; mp: number; atk: number; def: number; matk: number; mdef: number; spd: number;
}

export interface PlayerOrbling {
  id: number;
  name: string;
  role: string;
  level: number;
  xp: number; // Current XP towards next level
  rp: number;
  stats: PlayerOrblingStats; // Base/Max stats for current level/role
  currentHp: number;
  currentMp: number;
  roleCore: string; // e.g., "Knight Core", "Warrior Core"
  growthPotentials: { [key: string]: string };
  isActivePartyMember: boolean;
}

export interface PlayerMaterial {
  name: string;
  quantity: number;
  imageHint: string;
}

export interface GameData {
  playerOrblings: PlayerOrbling[];
  playerMaterials: PlayerMaterial[];
  currentAreaWins: number; // Tracks wins in the current area
}

export interface LevelUpResult {
  id: number;
  name: string;
  oldLevel: number;
  newLevel: number;
  didLevelUp: boolean;
  newStats: PlayerOrblingStats;
  xpGained: number;
  rpGained: number;
}

interface GameDataContextType {
  gameData: GameData;
  isGameLoaded: boolean;
  saveGame: () => void;
  loadGame: () => void;
  resetGameData: () => void;
  updateOrblingName: (orblingId: number, newName: string) => void;
  toggleActivePartyMember: (orblingId: number) => void;
  updatePlayerMaterialQuantity: (materialName: string, quantityChange: number) => boolean;
  getMaterialQuantity: (materialName: string) => number;
  updatePlayerOrblingBattleStats: (orblingId: number, finalHp: number, finalMp: number) => void;
  restAllOrblings: () => void;
  awardBattleRewards: (rewards: Array<{ orblingId: number; xpGained: number; rpGained: number }>) => LevelUpResult[];
  incrementCurrentAreaWins: () => void;
}

const GameDataContext = createContext<GameDataContextType | undefined>(undefined);
const GAME_DATA_STORAGE_KEY = 'orblingConquest_gameData';

export const DEFAULT_L1_BASE_STATS: BaseOrblingL1Stats = {
  hp: 20, mp: 10, atk: 5, def: 5, matk: 5, mdef: 5, spd: 5,
};

const XP_TO_LEVEL_UP = 100;

const STAT_GAINS_PER_LEVEL_BY_ROLE: Record<string, Partial<PlayerOrblingStats>> = {
  "Knight":        { hp: 8, mp: 1, atk: 2, def: 4, matk: 0, mdef: 2, spd: 0 },
  "Warrior":       { hp: 6, mp: 0, atk: 4, def: 2, matk: 0, mdef: 1, spd: 1 },
  "Archer":        { hp: 5, mp: 2, atk: 3, def: 1, matk: 1, mdef: 1, spd: 3 },
  "Mage":          { hp: 4, mp: 5, atk: 0, def: 1, matk: 4, mdef: 2, spd: 1 },
  "Cleric":        { hp: 5, mp: 4, atk: 1, def: 1, matk: 2, mdef: 3, spd: 1 },
  "Basic Orbling": { hp: 5, mp: 2, atk: 2, def: 2, matk: 2, mdef: 2, spd: 2 },
};


const initialPlayerOrblings: PlayerOrbling[] = [
  {
    id: 1, name: "Valiant", role: "Knight", level: 5, xp: 0, rp: 10,
    stats: { hp: 120, mp: 30, atk: 25, def: 45, matk: 10, mdef: 25, spd: 15 },
    currentHp: 120, currentMp: 30,
    roleCore: "Knight Core", growthPotentials: { hp: "High", def: "High", atk: "Average"},
    isActivePartyMember: true,
  },
  {
    id: 2, name: "Fury", role: "Warrior", level: 5, xp: 0, rp: 7,
    stats: { hp: 100, mp: 20, atk: 50, def: 30, matk: 5, mdef: 15, spd: 25 },
    currentHp: 100, currentMp: 20,
    roleCore: "Warrior Core", growthPotentials: { atk: "High", hp: "Average", spd: "Average"},
    isActivePartyMember: true,
  },
  {
    id: 3, name: "Hawkeye", role: "Archer", level: 5, xp: 0, rp: 3,
    stats: { hp: 80, mp: 40, atk: 35, def: 20, matk: 20, mdef: 20, spd: 40 },
    currentHp: 80, currentMp: 40,
    roleCore: "Archer Core", growthPotentials: { spd: "High", atk: "Average", mp: "Average"},
    isActivePartyMember: true,
  },
  {
    id: 4, name: "Mystico", role: "Mage", level: 5, xp: 0, rp: 12,
    stats: { hp: 70, mp: 80, atk: 10, def: 15, matk: 45, mdef: 35, spd: 20 },
    currentHp: 70, currentMp: 80,
    roleCore: "Mage Core", growthPotentials: { matk: "High", mp: "High", mdef: "Average"},
    isActivePartyMember: false,
  },
  {
    id: 5, name: "Serene", role: "Cleric", level: 5, xp: 0, rp: 0,
    stats: { hp: 90, mp: 70, atk: 15, def: 25, matk: 25, mdef: 40, spd: 18 },
    currentHp: 90, currentMp: 70,
    roleCore: "Cleric Core", growthPotentials: { mdef: "High", mp: "Average", hp: "Average"},
    isActivePartyMember: false,
  },
  {
    id: 6, name: "Sparky", role: "Basic Orbling", level: 3, xp: 0, rp: 1,
    stats: { hp: 70, mp: 30, atk: 20, def: 20, matk: 20, mdef: 20, spd: 20 },
    currentHp: 70, currentMp: 30,
    roleCore: "Basic Core", growthPotentials: { hp: "Average", mp: "Average", atk: "Average", def: "Average", matk: "Average", mdef: "Average", spd: "Average"},
    isActivePartyMember: false,
  },
];

const initialPlayerMaterials: PlayerMaterial[] = [
  { name: "Slime Goo", quantity: 20, imageHint: "blue slime" },
  { name: "Chipped Blade Fragment", quantity: 7, imageHint: "broken sword" },
  { name: "Dented Shield Plate", quantity: 5, imageHint: "metal plate" },
  { name: "Frayed Bowstring", quantity: 4, imageHint: "old string" },
  { name: "Charged Crystal Shard", quantity: 6, imageHint: "glowing crystal" },
  { name: "Soothing Herb", quantity: 3, imageHint: "green leaf" },
  { name: "Rare Orbling Scale", quantity: 2, imageHint: "shiny scale" },
];

const initialGameData: GameData = {
  playerOrblings: initialPlayerOrblings,
  playerMaterials: initialPlayerMaterials,
  currentAreaWins: 0,
};

export const GameDataProvider = ({ children }: { children: ReactNode }) => {
  const [gameData, setGameData] = useState<GameData>(initialGameData);
  const [isGameLoaded, setIsGameLoaded] = useState<boolean>(false);
  const { toast } = useToast();

  const saveGame = useCallback(() => {
    if (!isGameLoaded) {
      toast({ title: "Cannot Save", description: "Game data is not yet loaded.", variant: "destructive"});
      return;
    }
    try {
      const dataToSave = {
        ...gameData,
        playerOrblings: gameData.playerOrblings.map(o => {
          const { ...rest } = o;
          return rest;
        })
      };
      const gameDataString = JSON.stringify(dataToSave);
      localStorage.setItem(GAME_DATA_STORAGE_KEY, gameDataString);
      toast({ title: "Game Saved!", description: "Your progress has been saved." });
    } catch (error) {
      console.error("Failed to save game data:", error);
      toast({ title: "Save Error", description: "Could not save your progress.", variant: "destructive" });
    }
  }, [gameData, isGameLoaded, toast]);

  const loadGame = useCallback(() => {
    try {
      const savedDataString = localStorage.getItem(GAME_DATA_STORAGE_KEY);
      if (savedDataString) {
        const savedData: GameData = JSON.parse(savedDataString);
        // Basic validation/migration
        if (savedData.playerOrblings &&
            savedData.playerOrblings.every(o =>
                'currentHp' in o && 'currentMp' in o &&
                'xp' in o && 'level' in o && 'rp' in o &&
                'roleCore' in o &&
                !('imageUrl' in o) && !('imageHint' in o)) &&
            savedData.playerMaterials &&
            typeof savedData.currentAreaWins === 'number') { // Check for currentAreaWins
          setGameData(savedData);
          toast({ title: "Game Loaded", description: "Your progress has been restored." });
        } else {
          console.warn("Saved data format mismatch, corruption, or missing fields. Resetting to initial data.");
          const freshInitialData = {
            ...initialGameData,
            playerOrblings: initialGameData.playerOrblings.map(o => ({...o})),
            currentAreaWins: initialGameData.currentAreaWins,
          };
          setGameData(freshInitialData);
          localStorage.setItem(GAME_DATA_STORAGE_KEY, JSON.stringify(freshInitialData));
          toast({ title: "Game Data Reset", description: "Save data was incompatible or outdated. Starting fresh." });
        }
      } else {
        const freshInitialData = {...initialGameData, playerOrblings: initialGameData.playerOrblings.map(o => ({...o})), currentAreaWins: initialGameData.currentAreaWins };
        setGameData(freshInitialData);
      }
    } catch (error) {
      console.error("Failed to load game data:", error);
      const freshInitialData = {...initialGameData, playerOrblings: initialGameData.playerOrblings.map(o => ({...o})), currentAreaWins: initialGameData.currentAreaWins };
      setGameData(freshInitialData);
      toast({ title: "Load Error", description: "Could not load saved data. Starting a new game.", variant: "destructive" });
    }
    setIsGameLoaded(true);
  }, [toast]);


  useEffect(() => {
    loadGame();
  }, [loadGame]);


  const resetGameData = useCallback(() => {
    const freshInitialData = { ...initialGameData, playerOrblings: initialGameData.playerOrblings.map(o => ({...o})), currentAreaWins: 0 };
    setGameData(freshInitialData);
    localStorage.setItem(GAME_DATA_STORAGE_KEY, JSON.stringify(freshInitialData));
    toast({ title: "Game Reset", description: "Your progress has been reset to default." });
    setIsGameLoaded(false);
    loadGame();
  }, [toast, loadGame]);

  const updateOrblingName = useCallback((orblingId: number, newName: string) => {
    setGameData(prevData => ({
      ...prevData,
      playerOrblings: prevData.playerOrblings.map(orbling =>
        orbling.id === orblingId ? { ...orbling, name: newName.trim() || orbling.name } : orbling
      )
    }));
  }, []);

  const toggleActivePartyMember = useCallback((orblingId: number) => {
    setGameData(prevData => {
      const targetOrbling = prevData.playerOrblings.find(o => o.id === orblingId);
      if (!targetOrbling) return prevData;

      const currentlyActiveCount = prevData.playerOrblings.filter(o => o.isActivePartyMember).length;

      if (targetOrbling.isActivePartyMember) {
        return {
          ...prevData,
          playerOrblings: prevData.playerOrblings.map(o =>
            o.id === orblingId ? { ...o, isActivePartyMember: false } : o
          )
        };
      } else {
        if (currentlyActiveCount < 3) {
          return {
            ...prevData,
            playerOrblings: prevData.playerOrblings.map(o =>
              o.id === orblingId ? { ...o, isActivePartyMember: true } : o
            )
          };
        } else {
          toast({
            title: "Party Full",
            description: "Your active party can have a maximum of 3 Orblings.",
            variant: "destructive",
          });
          return prevData;
        }
      }
    });
  }, [toast]);

  const updatePlayerMaterialQuantity = useCallback((materialName: string, quantityChange: number): boolean => {
    let success = false;
    setGameData(prevData => {
      const materialIndex = prevData.playerMaterials.findIndex(m => m.name === materialName);
      if (materialIndex === -1 && quantityChange > 0) {
        success = true;
        return {
          ...prevData,
          playerMaterials: [...prevData.playerMaterials, { name: materialName, quantity: quantityChange, imageHint: "new item" }]
        };
      }
      if (materialIndex !== -1) {
        const newQuantity = prevData.playerMaterials[materialIndex].quantity + quantityChange;
        if (newQuantity < 0) {
          toast({ title: "Not Enough Materials", description: `You don't have enough ${materialName}.`, variant: "destructive" });
          success = false;
          return prevData;
        }
        success = true;
        const updatedMaterials = [...prevData.playerMaterials];
        if (newQuantity === 0 && quantityChange < 0) {
            updatedMaterials.splice(materialIndex, 1);
        } else {
            updatedMaterials[materialIndex] = { ...updatedMaterials[materialIndex], quantity: newQuantity };
        }
        return { ...prevData, playerMaterials: updatedMaterials };
      }
      if(quantityChange < 0) {
          toast({ title: "Material Not Found", description: `Cannot remove ${materialName}, not in inventory.`, variant: "destructive" });
      }
      success = false;
      return prevData;
    });
    return success;
  }, [toast]);

  const getMaterialQuantity = useCallback((materialName: string): number => {
    const material = gameData.playerMaterials.find(m => m.name === materialName);
    return material ? material.quantity : 0;
  }, [gameData.playerMaterials]);

  const updatePlayerOrblingBattleStats = useCallback((orblingId: number, finalHp: number, finalMp: number) => {
    setGameData(prevData => ({
      ...prevData,
      playerOrblings: prevData.playerOrblings.map(orbling =>
        orbling.id === orblingId
          ? { ...orbling, currentHp: Math.max(0, finalHp), currentMp: Math.max(0, finalMp) }
          : orbling
      ),
    }));
  }, []);

  const restAllOrblings = useCallback(() => {
    setGameData(prevData => ({
      ...prevData,
      playerOrblings: prevData.playerOrblings.map(orbling => ({
        ...orbling,
        currentHp: orbling.stats.hp,
        currentMp: orbling.stats.mp,
      })),
    }));
    toast({ title: "Party Rested", description: "All Orblings have been restored to full health and mana." });
    saveGame();
  }, [toast, saveGame]);

  const awardBattleRewards = useCallback((rewardsInput: Array<{ orblingId: number; xpGained: number; rpGained: number }>): LevelUpResult[] => {
    const results: LevelUpResult[] = [];
    let gameHasChanged = false;

    setGameData(currentFullGameData => {
      const newPlayerOrblingsState = currentFullGameData.playerOrblings.map(orbling => {
        const rewardInfo = rewardsInput.find(r => r.orblingId === orbling.id);
        if (!rewardInfo) {
          return orbling;
        }

        if (!gameHasChanged) gameHasChanged = true;

        const updatedOrbling = { ...orbling };
        const oldLevel = updatedOrbling.level;
        updatedOrbling.xp += rewardInfo.xpGained;
        updatedOrbling.rp += rewardInfo.rpGained;
        let didLevelUpThisCycle = false;

        while (updatedOrbling.xp >= XP_TO_LEVEL_UP) {
          didLevelUpThisCycle = true;
          updatedOrbling.level++;
          updatedOrbling.xp -= XP_TO_LEVEL_UP;
          const statGains = STAT_GAINS_PER_LEVEL_BY_ROLE[updatedOrbling.role] || STAT_GAINS_PER_LEVEL_BY_ROLE["Basic Orbling"];
          const newStatsForLevelUp = { ...updatedOrbling.stats };
          for (const statKey in statGains) {
            const key = statKey as keyof PlayerOrblingStats;
            newStatsForLevelUp[key] = (newStatsForLevelUp[key] || 0) + (statGains[key] || 0);
          }
          updatedOrbling.stats = newStatsForLevelUp;
          updatedOrbling.currentHp = newStatsForLevelUp.hp;
          updatedOrbling.currentMp = newStatsForLevelUp.mp;
        }

        if (didLevelUpThisCycle) {
           toast({
             id: `levelup-${updatedOrbling.id}-${Date.now()}`, // More unique toast ID
             title: "Level Up!",
             description: `${updatedOrbling.name} grew to Level ${updatedOrbling.level}!`,
           });
        }
        results.push({ // results array is built within the updater's scope
          id: updatedOrbling.id,
          name: updatedOrbling.name,
          oldLevel: oldLevel,
          newLevel: updatedOrbling.level,
          didLevelUp: didLevelUpThisCycle,
          newStats: updatedOrbling.stats,
          xpGained: rewardInfo.xpGained,
          rpGained: rewardInfo.rpGained,
        });
        return updatedOrbling;
      });

      if (gameHasChanged) {
        return {
          ...currentFullGameData,
          playerOrblings: newPlayerOrblingsState,
        };
      }
      return currentFullGameData; // No change if no rewards applied
    });

    if(gameHasChanged) saveGame();
    return results; // Return the results array built during the setGameData call
  }, [toast, saveGame]);

  const incrementCurrentAreaWins = useCallback(() => {
    setGameData(prevData => {
      const newWins = prevData.currentAreaWins + 1;
      if (newWins === 10) {
        toast({
          title: "Area Cleared!",
          description: "You've mastered the challenges of this part of The Glade. Stronger foes may now appear.",
          duration: 5000,
        });
      }
      return { ...prevData, currentAreaWins: newWins };
    });
    saveGame();
  }, [toast, saveGame]);


  return (
    <GameDataContext.Provider value={{
      gameData,
      isGameLoaded,
      saveGame,
      loadGame,
      resetGameData,
      updateOrblingName,
      toggleActivePartyMember,
      updatePlayerMaterialQuantity,
      getMaterialQuantity,
      updatePlayerOrblingBattleStats,
      restAllOrblings,
      awardBattleRewards,
      incrementCurrentAreaWins,
    }}>
      {children}
    </GameDataContext.Provider>
  );
};

export const useGameData = (): GameDataContextType => {
  const context = useContext(GameDataContext);
  if (context === undefined) {
    throw new Error('useGameData must be used within a GameDataProvider');
  }
  return context;
};

