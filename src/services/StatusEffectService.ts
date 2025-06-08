// src/services/StatusEffectService.ts

import { useBattleStateStore } from '../services/BattleStateService'; // Assuming BattleStateService is in the same parent directory

// Define types for status effects if needed
interface StatusEffect {
  id: string;
  name: string;
  duration: number; // or turns
  // other properties like effect type, value, etc.
}

const useStatusEffectService = () => {
  const { updateOrblingInParty } = useBattleStateStore();

  /**
   * Applies a status effect to a target orbling.
   * @param targetId The ID of the target orbling.
   * @param isTargetPlayer True if the target is a player orbling, false otherwise.
   * @param effect The status effect to apply.
   */
  const applyStatusEffect = (targetId: number, isTargetPlayer: boolean, effect: StatusEffect) => {
    console.log(`Applying status effect "${effect.name}" to target ID: ${targetId}`);
    // TODO: Implement logic to add the status effect to the orbling's state in BattleStateService
    // This might involve adding a new property like `statusEffects: StatusEffect[]` to the Orbling type
    // and using updateOrblingInParty to add the effect.
    // Example:
    // updateOrblingInParty(isTargetPlayer ? 'player' : 'enemy', targetId, {
    //   statusEffects: [...(orbling.statusEffects || []), effect]
    // });
  };

  /**
   * Updates the state of all status effects on combatants at the start/end of a turn/round.
   * This might involve decreasing durations, applying periodic effects, etc.
   */
  const updateStatusEffects = () => {
    console.log("Updating status effects for all combatants.");
    // TODO: Implement logic to iterate through combatants in BattleStateService
    // and update/apply/remove status effects based on their state and duration.
  };

  /**
   * Removes a specific status effect from a target orbling.
   * @param targetId The ID of the target orbling.
   * @param isTargetPlayer True if the target is a player orbling, false otherwise.
   * @param effectId The ID of the status effect to remove.
   */
  const removeStatusEffect = (targetId: number, isTargetPlayer: boolean, effectId: string) => {
    console.log(`Removing status effect with ID "${effectId}" from target ID: ${targetId}`);
    // TODO: Implement logic to remove the status effect from the orbling's state in BattleStateService
    // using updateOrblingInParty to filter out the effect.
    // Example:
    // updateOrblingInParty(isTargetPlayer ? 'player' : 'enemy', targetId, {
    //   statusEffects: (orbling.statusEffects || []).filter(effect => effect.id !== effectId)
    // });
  };

  return {
    applyStatusEffect,
    updateStatusEffects,
    removeStatusEffect,
  };
};

export default useStatusEffectService;