import type { Area } from "./AreaDefinitionService"; // Assuming Area type is defined here
import type { EnemyOrbling } from "../types/EnemyOrbling"; // Assuming EnemyOrbling type is defined here
import { EncounterTableManager } from "./EncounterTableManager"; // Assuming EncounterTableManager is exported as a class or object

import type { Orbling } from "/src/services/BattleStateService"; // Import Orbling type
// import { EnemyDataRepository } from "./EnemyDataRepository";

export class EncounterGenerationService {
    private encounterTableManager: EncounterTableManager;
    // private enemyDataRepository: EnemyDataRepository; // Uncomment when available

    constructor(encounterTableManager: EncounterTableManager /*, enemyDataRepository: EnemyDataRepository */) {
        this.encounterTableManager = encounterTableManager;
        // this.enemyDataRepository = enemyDataRepository; // Uncomment when available
    }

    /**
     * Generates a random enemy encounter for a given area.
     * @param areaId The ID of the area to generate an encounter for.
     * @returns An array of EnemyOrbling objects for the encounter.
     */
    generateEnemyParty(areaId: string): Orbling[] {
        const encounterTable = this.encounterTableManager.getEncounterTable(areaId);

        if (!encounterTable || encounterTable.length === 0) {
            console.warn(`No encounter table found for area ID: ${areaId}`);
            return []; // Return empty array if no encounters are defined
        }

        // Simple weighted random selection
        let totalWeight = 0;
        for (const entry of encounterTable) {
            totalWeight += entry.weight;
        }

        let randomWeight = Math.random() * totalWeight;
        let selectedConfiguration: { enemyTypes: string[], weight: number } | null = null;

        for (const entry of encounterTable) {
            randomWeight -= entry.weight;
            if (randomWeight <= 0) {
                selectedConfiguration = entry;
                break;
            }
        }

        if (!selectedConfiguration) {
             // Fallback in case of floating point issues, pick the last one
             selectedConfiguration = encounterTable[encounterTable.length - 1];
        }


        const enemyParty: Orbling[] = [];
        for (const enemyType of selectedConfiguration.enemyTypes) {
            // In a real implementation, you would use an EnemyDataRepository
            // to create actual enemy Orbling instances with their stats, etc.
            // For now, we'll create a placeholder or minimal object.
            // Example using a hypothetical EnemyDataRepository:
            // const enemy = this.enemyDataRepository.createEnemy(enemyType);
            // if (enemy) {
            //     enemyParty.push(enemy);
            // } else {
            //     console.warn(`Could not create enemy of type: ${enemyType}`);
            // }

            // Placeholder: Create a minimal Orbling object for the enemy
             enemyParty.push({
                 id: Math.random(), // Simple random ID for placeholder
                 name: enemyType,
                 role: enemyType, // Use enemyType as role for now
                 level: 1, // Placeholder level
                 hp: 10, maxHp: 10, // Placeholder HP
                 mp: 5, maxMp: 5, // Placeholder MP
                 atk: 3, def: 2, matk: 3, mdef: 2, spd: 4, // Placeholder stats
                 currentHp: 10,
                 currentMp: 5,
                 skills: [], // Placeholder skills
                 isPlayer: false, // Clearly mark as enemy
             });
        }

        return enemyParty;
    }
}

// Example of how it might be instantiated (e.g., in a composition root)
// const encounterTableManager = new EncounterTableManager();
// const encounterGenerationService = new EncounterGenerationService(encounterTableManager);