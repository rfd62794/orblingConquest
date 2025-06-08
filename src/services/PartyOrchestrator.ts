import { Orbling } from "../types/Orbling"; // Assuming a types file exists

// In a real application, you would likely inject or pass the OrblingDataRepository instance
// to this service, rather than accessing it directly or having it as a global.
// For this example, we'll assume interaction with a repository is possible.

class PartyOrchestrator {
  private activeParty: Orbling[] = [];
  private maxPartySize: number = 3; // Example party size limit

  // In a real implementation, this might take an array of Orbling IDs
  // and fetch the full Orbling data from OrblingDataRepository.
  setActiveParty(partyOrblings: Orbling[]): boolean {
    if (!this.validateParty(partyOrblings)) {
      console.error("Invalid party provided.");
      return false;
    }
    this.activeParty = partyOrblings;
    return true;
  }

  private validateParty(partyOrblings: Orbling[]): boolean {
    // Example validation: check party size and if Orblings are valid
    if (partyOrblings.length > this.maxPartySize) {
      console.error(`Party size exceeds maximum of ${this.maxPartySize}.`);
      return false;
    }
    // Add more validation here, e.g., checking if Orblings exist in the repository,
    // checking for duplicates, etc.
    return true;
  }

  getActiveParty(): Orbling[] {
    return this.activeParty;
  }

  // Example: Add a method to swap an Orbling in the party
  swapOrbling(oldOrblingId: string, newOrblingId: string): boolean {
    const oldIndex = this.activeParty.findIndex(orb => orb.id === oldOrblingId);
    if (oldIndex === -1) {
      console.error(`Orbling with ID ${oldOrblingId} not found in active party.`);
      return false;
    }

    // In a real implementation, fetch newOrbling from OrblingDataRepository
    // const newOrbling = OrblingDataRepository.getOrbling(newOrblingId);
    // if (!newOrbling) {
    //   console.error(`Orbling with ID ${newOrblingId} not found in repository.`);
    //   return false;
    // }

    // For now, a placeholder:
    const newOrbling: Orbling | undefined = undefined; // Replace with actual fetch

    if (!newOrbling) {
         console.error(`Failed to retrieve new Orbling with ID ${newOrblingId}.`);
         return false;
    }


    const newParty = [...this.activeParty];
    newParty[oldIndex] = newOrbling; // Replace the old Orbling

    if (!this.validateParty(newParty)) {
         console.error("Swapping resulted in an invalid party.");
         return false;
    }

    this.activeParty = newParty;
    return true;
  }

  // You might add other methods like addOrblingToParty (if not full), removeOrblingFromParty, etc.
}

export const partyOrchestrator = new PartyOrchestrator();