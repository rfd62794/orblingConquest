
"use client";

import type { ReactNode } from 'react';
import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { useToast } from '@/hooks/use-toast';

// --- Interfaces ---
export interface PlayerOrblingStats {
  hp: number; mp: number; atk: number; def: number; matk: number; mdef: number; spd: number;
}
export interface PlayerOrbling {
  id: number;
  name: string;
  role: string;
  level: number;
  xp: number;
  rp: number;
  stats: PlayerOrblingStats; // Base stats, currentHp/Mp will be derived or handled in battle
  roleCore: string;
  growthPotentials: { [key: string]: string };
  imageUrl: string;
  imageHint: string;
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
  // Future: gold, unlockedRecipes, etc.
}

interface GameDataContextType {
  gameData: GameData;
  isGameLoaded: boolean;
  saveGame: () => void;
  loadGame: () => void;
  resetGameData: () => void;
  updateOrblingName: (orblingId: number, newName: string) => void;
  toggleActivePartyMember: (orblingId: number) => void;
  updatePlayerMaterialQuantity: (materialName: string, quantityChange: number) => boolean; // Returns true if successful
  getMaterialQuantity: (materialName: string) => number;
}

const GameDataContext = createContext<GameDataContextType | undefined>(undefined);

const GAME_DATA_STORAGE_KEY = 'orblingConquest_gameData';

// --- Initial Data ---
const initialPlayerOrblings: PlayerOrbling[] = [
  {
    id: 1, name: "Valiant", role: "Knight", level: 5, xp: 60, rp: 12,
    stats: { hp: 120, mp: 30, atk: 25, def: 45, matk: 10, mdef: 25, spd: 15 },
    roleCore: "Knight Core", growthPotentials: { hp: "High", def: "High", atk: "Average"},
    imageUrl: "https://placehold.co/150x150.png", imageHint: "knight creature",
    isActivePartyMember: true,
  },
  {
    id: 2, name: "Fury", role: "Warrior", level: 6, xp: 30, rp: 15,
    stats: { hp: 100, mp: 20, atk: 50, def: 30, matk: 5, mdef: 15, spd: 25 },
    roleCore: "Warrior Core", growthPotentials: { atk: "High", hp: "Average", spd: "Average"},
    imageUrl: "https://placehold.co/150x150.png", imageHint: "warrior beast",
    isActivePartyMember: true,
  },
  {
    id: 3, name: "Hawkeye", role: "Archer", level: 4, xp: 80, rp: 10,
    stats: { hp: 80, mp: 40, atk: 35, def: 20, matk: 20, mdef: 20, spd: 40 },
    roleCore: "Archer Core", growthPotentials: { spd: "High", atk: "Average", mp: "Average"},
    imageUrl: "https://placehold.co/150x150.png", imageHint: "archer animal",
    isActivePartyMember: true,
  },
  {
    id: 4, name: "Mystico", role: "Mage", level: 5, xp: 45, rp: 18,
    stats: { hp: 70, mp: 80, atk: 10, def: 15, matk: 45, mdef: 35, spd: 20 },
    roleCore: "Mage Core", growthPotentials: { matk: "High", mp: "High", mdef: "Average"},
    imageUrl: "https://placehold.co/150x150.png", imageHint: "magic spirit",
    isActivePartyMember: false,
  },
  {
    id: 5, name: "Serene", role: "Cleric", level: 4, xp: 70, rp: 16,
    stats: { hp: 90, mp: 70, atk: 15, def: 25, matk: 25, mdef: 40, spd: 18 },
    roleCore: "Cleric Core", growthPotentials: { mdef: "High", mp: "Average", hp: "Average"},
    imageUrl: "https://placehold.co/150x150.png", imageHint: "healing fae",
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
};

// --- Provider Component ---
export const GameDataProvider = ({ children }: { children: ReactNode }) => {
  const [gameData, setGameData] = useState<GameData>(initialGameData);
  const [isGameLoaded, setIsGameLoaded] = useState<boolean>(false);
  const { toast } = useToast();

  const loadGame = useCallback(() => {
    try {
      const savedDataString = localStorage.getItem(GAME_DATA_STORAGE_KEY);
      if (savedDataString) {
        const savedData: GameData = JSON.parse(savedDataString);
        // Basic validation/migration could happen here if data structure changes
        if (savedData.playerOrblings && savedData.playerMaterials) {
          setGameData(savedData);
          toast({ title: "Game Loaded", description: "Your progress has been restored." });
        } else {
          throw new Error("Saved data is corrupted or in an old format.");
        }
      } else {
        setGameData(initialGameData); // No save file, use initial
        toast({ title: "New Game Started", description: "No save data found. Welcome!" });
      }
    } catch (error) {
      console.error("Failed to load game data:", error);
      setGameData(initialGameData); // Fallback to initial data on error
      toast({ title: "Load Error", description: "Could not load saved data. Starting a new game.", variant: "destructive" });
    }
    setIsGameLoaded(true);
  }, [toast]);

  useEffect(() => {
    // Load game only on the client after mount
    loadGame();
  }, [loadGame]); // loadGame is memoized, so this runs once on mount

  const saveGame = useCallback(() => {
    if (!isGameLoaded) {
      toast({ title: "Cannot Save", description: "Game data is not yet loaded.", variant: "destructive"});
      return;
    }
    try {
      const gameDataString = JSON.stringify(gameData);
      localStorage.setItem(GAME_DATA_STORAGE_KEY, gameDataString);
      toast({ title: "Game Saved!", description: "Your progress has been saved." });
    } catch (error) {
      console.error("Failed to save game data:", error);
      toast({ title: "Save Error", description: "Could not save your progress.", variant: "destructive" });
    }
  }, [gameData, isGameLoaded, toast]);

  const resetGameData = useCallback(() => {
    setGameData(initialGameData);
    localStorage.removeItem(GAME_DATA_STORAGE_KEY);
    toast({ title: "Game Reset", description: "Your progress has been reset to default." });
  }, [toast]);

  const updateOrblingName = useCallback((orblingId: number, newName: string) => {
    setGameData(prevData => ({
      ...prevData,
      playerOrblings: prevData.playerOrblings.map(orbling =>
        orbling.id === orblingId ? { ...orbling, name: newName.trim() || orbling.name } : orbling
      )
    }));
    // Consider auto-saving here or letting user save explicitly
    // saveGame(); // Example: auto-save on name change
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
      if (materialIndex === -1 && quantityChange > 0) { // Adding new material
        success = true;
        return {
          ...prevData,
          playerMaterials: [...prevData.playerMaterials, { name: materialName, quantity: quantityChange, imageHint: "new item" }] // Placeholder imageHint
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
        updatedMaterials[materialIndex] = { ...updatedMaterials[materialIndex], quantity: newQuantity };
        return { ...prevData, playerMaterials: updatedMaterials };
      }
      success = false; // Material not found and not adding
      return prevData;
    });
    return success;
  }, [toast]);

  const getMaterialQuantity = useCallback((materialName: string): number => {
    const material = gameData.playerMaterials.find(m => m.name === materialName);
    return material ? material.quantity : 0;
  }, [gameData.playerMaterials]);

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
