// src/services/OrblingDataService.ts

import { Orbling } from "@/services/BattleStateService"; // Assuming Orbling type is defined here

// In-memory storage for placeholder
let playerOrblings: Orbling[] = [];

/**
 * Service responsible for managing persistent player-owned Orbling instances.
 */
export const OrblingDataService = {
  /**
   * Retrieves an Orbling by its ID.
   * @param id The ID of the Orbling.
   * @returns The Orbling object, or undefined if not found.
   */
  getOrbling(id: number): Orbling | undefined {
    // Placeholder: Retrieve from storage (currently in-memory array)
    return playerOrblings.find(orbling => orbling.id === id);
  },

  /**
   * Retrieves all player-owned Orblings.
   * @returns An array of Orbling objects.
   */
  getAllOrblings(): Orbling[] {
    // Placeholder: Retrieve all from storage (currently in-memory array)
    return [...playerOrblings]; // Return a copy to prevent external modification
  },

  /**
   * Adds a new Orbling.
   * @param orbling The Orbling object to add.
   */
  addOrbling(orbling: Orbling): void {
    // Placeholder: Add to storage (currently in-memory array)
    playerOrblings.push(orbling);
    console.log(`Orbling added: ${orbling.name}`);
    // TODO: Implement actual persistent storage (e.g., LocalStorage, backend API)
  },

  /**
   * Updates an existing Orbling.
   * @param updatedOrbling The Orbling object with updated data.
   */
  updateOrbling(updatedOrbling: Orbling): void {
    // Placeholder: Update in storage (currently in-memory array)
    const index = playerOrblings.findIndex(orbling => orbling.id === updatedOrbling.id);
    if (index !== -1) {
      playerOrblings[index] = updatedOrbling;
      console.log(`Orbling updated: ${updatedOrbling.name}`);
      // TODO: Implement actual persistent storage update
    } else {
      console.warn(`Attempted to update non-existent Orbling with ID: ${updatedOrbling.id}`);
    }
  },

  /**
   * Updates the name of an Orbling.
   * @param orblingId The ID of the Orbling to update.
   * @param newName The new name for the Orbling.
   * @returns True if the orbling was found and updated, false otherwise.
   */
  updateOrblingName(orblingId: number, newName: string): boolean {
    const orbling = playerOrblings.find(o => o.id === orblingId);
    if (orbling) {
      orbling.name = newName.trim() || orbling.name; // Update name, trim whitespace, fallback to old name if empty
      console.log(`Orbling ID ${orblingId} name updated to: ${orbling.name}`);
      return true;
    }
    console.warn(`Attempted to update name of non-existent Orbling with ID: ${orblingId}`);
    return false;
  },

  /**
   * Updates the battle-related stats (current HP and MP) of an Orbling.
   * @param orblingId The ID of the Orbling to update.
   * @param finalHp The final HP value after the battle or action.
   * @param finalMp The final MP value after the battle or action.
   */
  updateOrblingBattleStats(orblingId: number, finalHp: number, finalMp: number): void {
    const orbling = playerOrblings.find(o => o.id === orblingId);
    if (orbling) {
      orbling.currentHp = Math.max(0, finalHp);
      orbling.currentMp = Math.max(0, finalMp);
    } else {
      console.warn(`Attempted to update battle stats of non-existent Orbling with ID: ${orblingId}`);
    }
  },

  /**
   * Restores all Orblings to full HP and MP.
   */
  restAllOrblings(): void {
    playerOrblings.forEach(orbling => {
      orbling.currentHp = orbling.stats.hp;
      orbling.currentMp = orbling.stats.mp;
    });
  },
  // TODO: Add deleteOrbling(id: number): void;

  // Placeholder for loading orblings from persistent storage on app start
  loadOrblings(): void {
    console.log("Loading orblings from storage (placeholder)...");
    // TODO: Implement loading logic
    // For now, populate with some dummy data if needed for testing:
    // playerOrblings = [...someInitialOrblings];
  },

  // Placeholder for saving orblings to persistent storage
  saveOrblings(): void {
    console.log("Saving orblings to storage (placeholder)...");
    // TODO: Implement saving logic
  }
};