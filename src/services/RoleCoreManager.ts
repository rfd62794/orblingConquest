import { RoleCore, roleCoreData } from '../data/roleCoreData'; // Assuming RoleCore type is exported from here

class RoleCoreManager {
  private roleCores: RoleCore[];

  constructor() {
    // Initialize with data from roleCoreData.ts
    this.roleCores = Object.values(roleCoreData);
  }

  /**
   * Retrieves a Role Core by its unique ID.
   * @param id The ID of the Role Core to retrieve.
   * @returns The Role Core object or undefined if not found.
   */
  getRoleCoreById(id: string): RoleCore | undefined {
    return this.roleCores.find(role => role.id === id);
  }

  /**
   * Retrieves all available Role Cores.
   * @returns An array of all Role Core objects.
   */
  getAllRoleCores(): RoleCore[] {
    return this.roleCores;
  }

  // Potentially add methods here later for getting skills associated with a Role Core
}

export const roleCoreManager = new RoleCoreManager();

// You might want to define a more specific type for RoleCore if needed,
// but for now, we assume it's correctly imported from ../data/roleCoreData.ts
// Example (if needed):
// interface RoleCore {
//   id: string;
//   name: string;
//   statModifiers: {
//     hp?: number;
//     mp?: number;
//     atk?: number;
//     def?: number;
//     spd?: number;
//   };
//   skills: string[]; // Assuming skills are referenced by ID
//   // Add other properties as needed
// }