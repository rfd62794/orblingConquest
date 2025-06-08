import { EncounterTable } from './EncounterTableManager'; // Assuming EncounterTableManager will define this

export interface Area {
 id: string;
 name: string;
 description: string;
 encounterTableId?: string; // Reference to an EncounterTable
 connections?: string[]; // IDs of connected areas
}

const predefinedAreas: Area[] = [
 {
 id: 'the_glade',
 name: 'The Glade',
 description: 'A peaceful forest clearing, ideal for new Orblings.',
 encounterTableId: 'glade_encounters',
 connections: ['glade_depths'],
 },
 {
 id: 'glade_depths',
 name: 'Glade Depths',
 description: 'The deeper, darker parts of the glade, home to slightly tougher foes.',
 encounterTableId: 'glade_depths_encounters',
 connections: ['the_glade'],
 },
 // Add more areas here
];

export class AreaDefinitionService {
 getArea(areaId: string): Area | undefined { return undefined; } // Placeholder
 getAllAreas(): Area[] { return []; } // Placeholder
}
import { EncounterTable } from './EncounterTableManager'; // Assuming EncounterTableManager will define this

export interface Area {
  id: string;
  name: string;
  description: string;
  encounterTableId?: string; // Reference to an EncounterTable
  connections?: string[]; // IDs of connected areas
}

const predefinedAreas: Area[] = [
  {
    id: 'the_glade',
    name: 'The Glade',
    description: 'A peaceful forest clearing, ideal for new Orblings.',
    encounterTableId: 'glade_encounters',
    connections: ['glade_depths'],
  },
  {
    id: 'glade_depths',
    name: 'Glade Depths',
    description: 'The deeper, darker parts of the glade, home to slightly tougher foes.',
    encounterTableId: 'glade_depths_encounters',
    connections: ['the_glade'],
  },
  // Add more areas here
];

export class AreaDefinitionService {
  private areas: Area[];

  constructor() {
    this.areas = predefinedAreas;
  }

  getAreaById(id: string): Area | undefined {
    return this.areas.find(area => area.id === id);
  }

  getAllAreas(): Area[] {
    return this.areas;
  }
}

// Optional: Export an instance of the service
export const areaDefinitionService = new AreaDefinitionService();