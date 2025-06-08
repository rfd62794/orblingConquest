// src/services/EncounterTableService.ts

// Define types for enemy configuration and encounter tables
interface EnemyConfiguration {
  enemyId: string; // Or some other identifier for enemy types
  level: number;
  // Add other relevant properties for an enemy in an encounter
}

interface Encounter {
  id: string;
  enemyConfig: EnemyConfiguration[];
  weight: number; // For random selection
  // Add other relevant encounter properties
}

interface EncounterTable {
  areaId: string;
  encounters: Encounter[];
  // Add other relevant encounter table properties
}

/**
 * Service responsible for defining encounter tables for different areas
 * and providing methods to get encounter data.
 */
export class EncounterTableService {

  // Placeholder for in-memory storage of encounter tables
  private encounterTables: Record<string, EncounterTable> = {
    // Example data (replace with actual data loading)
    "forest_area_1": {
      areaId: "forest_area_1",
      encounters: [
        { id: "forest_basic_1", enemyConfig: [{ enemyId: "basic_orbling", level: 1 }], weight: 10 },
        { id: "forest_basic_2", enemyConfig: [{ enemyId: "basic_orbling", level: 1 }, { enemyId: "basic_orbling", level: 1 }], weight: 8 },
        // Add more encounters
      ],
    },
    // Add more areas and their encounter tables
  };

  /**
   * Gets the encounter table for a specific area.
   * @param areaId The ID of the area.
   * @returns The encounter table for the area, or undefined if not found.
   */
  getEncounterTable(areaId: string): EncounterTable | undefined {
    // Placeholder: Retrieve the encounter table from storage
    return this.encounterTables[areaId];
  }

  /**
   * Selects a random encounter from the encounter table of a specific area
   * based on encounter weights.
   * @param areaId The ID of the area.
   * @returns A randomly selected encounter, or undefined if the area or table is not found, or the table is empty.
   */
  getRandomEncounter(areaId: string): Encounter | undefined {
    const table = this.getEncounterTable(areaId);
    if (!table || !table.encounters || table.encounters.length === 0) {
      console.warn(`No encounter table or encounters found for area: ${areaId}`);
      return undefined;
    }

    // Placeholder: Implement weighted random selection
    // A more robust implementation would sum weights and pick a random number
    const totalWeight = table.encounters.reduce((sum, encounter) => sum + encounter.weight, 0);
    let randomWeight = Math.random() * totalWeight;

    for (const encounter of table.encounters) {
      randomWeight -= encounter.weight;
      if (randomWeight <= 0) {
        return encounter;
      }
    }

    // Fallback in case something goes wrong with weighted selection
    return table.encounters[Math.floor(Math.random() * table.encounters.length)];
  }

  // Add other relevant functions for managing encounter data
}