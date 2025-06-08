
"use client";

import type { ReactNode } from 'react';
import React, { createContext, useContext, useState } from 'react';

// This structure is based on placeholderOrblings from orblings/page.tsx
export interface PlayerOrbling {
  id: number;
  name: string;
  role: string;
  level: number;
  xp: number;
  rp: number;
  stats: { hp: number; mp: number; atk: number; def: number; matk: number; mdef: number; spd: number };
  roleCore: string;
  growthPotentials: { [key: string]: string };
  imageUrl: string;
  imageHint: string;
  isActivePartyMember: boolean; // New flag
}

interface OrblingsContextType {
  playerOrblings: PlayerOrbling[];
  updateOrblingName: (orblingId: number, newName: string) => void;
  toggleActivePartyMember: (orblingId: number) => void; // New function
}

const OrblingsContext = createContext<OrblingsContextType | undefined>(undefined);

// Initial data, moved from orblings/page.tsx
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


export const OrblingsProvider = ({ children }: { children: ReactNode }) => {
  const [playerOrblings, setPlayerOrblings] = useState<PlayerOrbling[]>(initialPlayerOrblings);

  const updateOrblingName = (orblingId: number, newName: string) => {
    setPlayerOrblings(prevOrblings =>
      prevOrblings.map(orbling =>
        orbling.id === orblingId ? { ...orbling, name: newName.trim() || orbling.name } : orbling
      )
    );
  };

  const toggleActivePartyMember = (orblingId: number) => {
    setPlayerOrblings(prevOrblings => {
      const targetOrbling = prevOrblings.find(o => o.id === orblingId);
      if (!targetOrbling) return prevOrblings;

      const currentlyActiveCount = prevOrblings.filter(o => o.isActivePartyMember).length;

      if (targetOrbling.isActivePartyMember) {
        // Deactivate
        return prevOrblings.map(o =>
          o.id === orblingId ? { ...o, isActivePartyMember: false } : o
        );
      } else {
        // Activate, if party not full
        if (currentlyActiveCount < 3) {
          return prevOrblings.map(o =>
            o.id === orblingId ? { ...o, isActivePartyMember: true } : o
          );
        } else {
          // TODO: Consider adding a toast message here for the user
          console.warn("Active party is full. Cannot add more members.");
          return prevOrblings; // No change
        }
      }
    });
  };

  return (
    <OrblingsContext.Provider value={{ playerOrblings, updateOrblingName, toggleActivePartyMember }}>
      {children}
    </OrblingsContext.Provider>
  );
};

export const useOrblings = (): OrblingsContextType => {
  const context = useContext(OrblingsContext);
  if (context === undefined) {
    throw new Error('useOrblings must be used within an OrblingsProvider');
  }
  return context;
};
