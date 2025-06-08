// src/services/AIControllerService.ts
import { useBattleStateStore, Orbling } from '../services/BattleStateService';
import { useBattleStateStore } from '../services/BattleStateService';
import { ActionExecutionService } from '../services/ActionExecutionService'; // Assuming this exists
import { SkillExecutionService } from '../services/SkillExecutionService'; // Assuming this exists
import { Orbling } from './BattleStateService'; // Assuming Orbling type is exported

/**
 * Service responsible for determining and executing actions for AI-controlled combatants.
 * This includes enemy NPCs and potentially player Orblings in auto-battle.
 */
export class AIControllerService {
  private actionExecutionService: ActionExecutionService;
  private skillExecutionService: SkillExecutionService;

  constructor(
    actionExecutionService: ActionExecutionService,
    skillExecutionService: SkillExecutionService
  ) {
    this.actionExecutionService = actionExecutionService;
    this.skillExecutionService = skillExecutionService;
  }

  /**
   * Determines the action for a given combatant and executes it.
   * This is a placeholder and will contain AI logic later.
   * @param combatant The orbling whose turn it is.
   */
  determineAndExecuteAction(combatant: Orbling): void {
    const battleState = useBattleStateStore.getState();
    const isPlayer = combatant.isPlayer;

    console.log(`AIControllerService: Determining action for ${combatant.name}`);

    // Basic AI logic placeholder:
    // If enemy, target a random living player orbling.
    // If player in auto-battle, target a random living enemy orbling.
    // Use basic attack for now.

    const targetParty = isPlayer ? battleState.enemyParty : battleState.playerParty;
    const livingTargets = targetParty.filter(o => o.currentHp > 0);

    if (livingTargets.length > 0) {
      const randomTarget = livingTargets[Math.floor(Math.random() * livingTargets.length)];

      console.log(`AIControllerService: ${combatant.name} is targeting ${randomTarget.name}`);

      // Placeholder for executing action (e.g., basic attack)
      // This will be replaced with actual logic to choose between basic attack and skills
      this.actionExecutionService.executeBasicAttack(combatant, randomTarget);

    } else {
      console.log(`AIControllerService: No living targets found for ${combatant.name}.`);
      // Handle cases where no targets are available (e.g., end turn, wait)
    }

    // TODO: Implement more sophisticated AI logic:
    // - Choose between basic attack and skills
    // - Select targets based on criteria (lowest HP, specific roles, etc.)
    // - Consider status effects, cooldowns, MP costs
    // - Handle auto-battle logic for player orblings
  }

  // TODO: Add other helper methods for AI decision making if needed
}

// Note: In a real application, you might instantiate this service
// and pass it dependencies (ActionExecutionService, SkillExecutionService)
// in a higher-level orchestration layer (like the main battle hook or service).