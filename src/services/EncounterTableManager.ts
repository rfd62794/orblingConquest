import { Enemy } from '@/types/Enemy'; // Assuming you have an Enemy type defined

// Define a structure for a possible enemy encounter configuration
interface EncounterConfig {
  enemies: Enemy[]; // Array of enemy types in this encounter
  weight: number; // Likelihood of this encounter being chosen (relative weight)
}

// Define the structure for an area's encounter table
interface AreaEncounterTable {
  areaId: string;
  encounters: EncounterConfig[];
}

// Define the data structure to hold all encounter tables
const encounterTables: AreaEncounterTable[] = [
  // Example Data (replace with your actual encounter data)
  {
    areaId: 'the_glade',
    encounters: [
      { enemies: [{ id: 'slime', name: 'Slime', stats: { hp: 10, mp: 0, atk: 2, def: 1, matk: 0, mdef: 0, spd: 3 }, skills: [] }], weight: 5 },
      { enemies: [{ id: 'goblin', name: 'Goblin', stats: { hp: 15, mp: 5, atk: 4, def: 2, matk: 0, mdef: 1, spd: 4 }, skills: [] }], weight: 3 },
      { enemies: [{ id: 'slime', name: 'Slime', stats: { hp: 10, mp: 0, atk: 2, def: 1, matk: 0, mdef: 0, spd: 3 }, skills: [] }, { id: 'slime', name: 'Slime', stats: { hp: 10, mp: 0, atk: 2, def: 1, matk: 0, mdef: 0, spd: 3 }, skills: [] }], weight: 2 },
    ],
  },
  // Add more areas and their encounter tables here
  // {
  //   areaId: 'dark_forest',
  //   encounters: [
  //     { enemies: [...], weight: ... },
  //   ],
  // },
];


class EncounterTableManager {
  private tables: AreaEncounterTable[];

  constructor() {
    this.tables = encounterTables; // Load predefined tables
  }

  /**
   * Retrieves the encounter table for a specific area.
   * @param areaId The ID of the area.
   * @returns The AreaEncounterTable for the given area ID, or undefined if not found.
   */
  getEncounterTable(areaId: string): AreaEncounterTable | undefined {
    return this.tables.find(table => table.areaId === areaId);
  }

  // Potential future method: selectRandomEncounter(areaId: string): EncounterConfig | undefined
}

export const encounterTableManager = new EncounterTableManager();