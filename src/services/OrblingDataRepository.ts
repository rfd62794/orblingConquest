import { Orbling } from '../types/Orbling'; // Assuming Orbling type is defined here

class OrblingDataRepository {
  private orblings: Map<string, Orbling> = new Map();

  addOrbling(orbling: Orbling): void {
    if (!orbling.id) {
      // Basic ID generation if none exists
      orbling.id = Date.now().toString() + Math.random().toString(36).substring(2, 15);
    }
    this.orblings.set(orbling.id, orbling);
  }

  removeOrbling(id: string): boolean {
    return this.orblings.delete(id);
  }

  updateOrbling(updatedOrbling: Orbling): boolean {
    if (updatedOrbling.id && this.orblings.has(updatedOrbling.id)) {
      this.orblings.set(updatedOrbling.id, updatedOrbling);
      return true;
    }
    return false;
  }

  getOrblingById(id: string): Orbling | undefined {
    return this.orblings.get(id);
  }

  getAllOrblings(): Orbling[] {
    return Array.from(this.orblings.values());
  }
}

export const orblingDataRepository = new OrblingDataRepository();