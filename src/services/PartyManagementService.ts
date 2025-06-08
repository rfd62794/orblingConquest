import { Orbling, OrblingDataService } from "./OrblingDataService"; // Assuming Orbling type is defined or re-exported here

/**
 * Service responsible for managing the player's Orbling collection and active battle party.
 */
export class PartyManagementService {
  private orblingDataService: OrblingDataService;

  constructor(orblingDataService: OrblingDataService) {
    this.orblingDataService = orblingDataService;
  }

  /**
   * Retrieves all player-owned Orblings.
   * @returns An array of all player Orblings.
   */
  getPlayerOrblings(): Orbling[] {
    // TODO: Implement logic to fetch all player Orblings from OrblingDataService
    console.log("PartyManagementService: getPlayerOrblings placeholder");
    return this.orblingDataService.getAllOrblings();
  }

  /**
   * Retrieves the currently active battle party.
   * @returns An array of Orblings in the active party.
   */
  getActiveParty(): Orbling[] {
    // TODO: Implement logic to retrieve the active party IDs (e.g., from persistent storage/state)
    // and then fetch the corresponding Orbling data from OrblingDataService.
    console.log("PartyManagementService: getActiveParty placeholder");
    const activePartyIds: number[] = []; // Placeholder for actual active party IDs
    return activePartyIds.map(id => this.orblingDataService.getOrbling(id)).filter((o): o is Orbling => o !== undefined);
  }

  /**
   * Sets the active battle party based on the provided Orbling IDs.
   * Performs validation before setting the party.
   * @param orblingIds - An array of Orbling IDs for the new active party.
   * @returns True if the party was set successfully, false otherwise.
   */
  setActiveParty(orblingIds: number[]): boolean {
    // TODO: Implement logic to validate the party composition using validateParty
    // If valid, update the stored active party IDs (e.g., in persistent storage/state).
    console.log("PartyManagementService: setActiveParty placeholder with IDs:", orblingIds);
    if (this.validateParty(orblingIds)) {
      // Logic to save active party IDs goes here
      console.log("PartyManagementService: Active party set successfully.");
      return true;
    } else {
      console.log("PartyManagementService: Failed to set active party due to validation errors.");
      return false;
    }
  }

  /**
   * Validates a potential battle party composition.
   * Checks for things like party size, Orbling existence, etc.
   * @param orblingIds - An array of Orbling IDs to validate.
   * @returns True if the party is valid, false otherwise.
   */
  validateParty(orblingIds: number[]): boolean {
    // TODO: Implement actual validation logic (e.g., max party size, all IDs exist and are player orblings)
    console.log("PartyManagementService: validateParty placeholder with IDs:", orblingIds);
    const maxPartySize = 3; // Consider making this a constant
    if (orblingIds.length > maxPartySize) {
      console.warn(`Party validation failed: Exceeds max party size of ${maxPartySize}.`);
      return false;
    }
    // Check if all IDs are valid and correspond to existing player orblings
    const allValidOrblings = orblingIds.every(id => {
      const orbling = this.orblingDataService.getOrbling(id);
      return orbling !== undefined && orbling.isPlayer; // Assuming isPlayer flag or similar exists
    });

    if (!allValidOrblings) {
        console.warn("Party validation failed: Contains invalid or non-player Orbling IDs.");
        return false;
    }

    console.log("PartyManagementService: Party validated successfully.");
    return true; // Placeholder: Assume valid for now
  }

  /**
   * Toggles an Orbling's active party member status.
   * Enforces the maximum party size limit.
   * @param orblingId - The ID of the Orbling to toggle.
   * @returns True if the toggle was successful, false otherwise (e.g., party is full).
   */
  toggleActivePartyMember(orblingId: number): boolean {
    const orbling = this.orblingDataService.getOrbling(orblingId);
    if (!orbling) {
      console.warn(`PartyManagementService: Orbling with ID ${orblingId} not found.`);
      return false;
    }

    const currentActiveParty = this.getActiveParty();
    const isCurrentlyActive = currentActiveParty.some(o => o.id === orblingId);

    if (isCurrentlyActive) {
      // Remove from party
      this.orblingDataService.updateOrbling(orblingId, { isActivePartyMember: false });
      return true;
    } else {
      // Add to party, if not full
      if (currentActiveParty.length < 3) { // Consider making 3 a constant
        this.orblingDataService.updateOrbling(orblingId, { isActivePartyMember: true });
        return true;
      } else {
        console.warn("PartyManagementService: Cannot add Orbling. Active party is full (max 3).");
        return false;
      }
    }
  }

  // TODO: Add functions for adding/removing Orblings from the player\'s collection (these might also be in OrblingDataService)
}