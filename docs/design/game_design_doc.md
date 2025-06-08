
# Orbling Conquest - MVP Game Design Document

## 1. Game Overview
*   **Title:** Orbling Conquest
*   **Genre:** Turn-Based Role-Playing Game (RPG)
*   **Platform:** Platform-agnostic (focus on Web/Desktop for MVP)
*   **Target Audience:** Fans of classic JRPGs (e.g., Dragon Quest), monster-collecting games, and strategic team-building.
*   **Game Concept:** The player's vessel crash-lands on an uncharted planet. The central, surviving section of the ship becomes wedged in the only entrance to a natural sanctuary, transforming it into a traversable barrier. The player repurposes a section of this wreckage (e.g., an advanced fabrication bay) into their initial base of operations – the "Synthesis Lab." The player must research, train, and breed the native Orblings encountered in the sanctuary to survive and thrive. The MVP is centered on a tight, satisfying core loop of Battle -> Train -> Breed. (See `docs/design/lore_design_doc.md` for broader world details and `docs/design/crash_and_sanctuary_lore.md` for a detailed account of the crash.)

## 2. Core Gameplay Mechanics
### 2.1 Battle System
*   **Format:** Face-to-face, turn-based combat, similar to the classic Dragon Quest series. No grid or character positioning.
*   **Party Size:** The player controls a party of up to 3 Orblings against enemy groups, which also consist of up to 3 combatants.
*   **Turn Order:** Determined by each character's SPD (Speed) stat. At the start of each round, a turn queue is displayed.

### 2.2 The Role Trinity (Team Balance)
Balance is achieved through a classic Tank/Striker/Support trinity.
*   **Tank (The Shield):** Absorbs damage and protects the team (High HP/DEF).
*   **Striker (The Sword):** Deals damage and eliminates threats (High ATK/MATK).
*   **Support (The Strategist):** Enables the team through healing, buffs, and debuffs (High MP/MDEF).

### 2.3 Orbling Stats & Attributes
*   **Core Stats:** HP, MP, ATK, DEF, MATK, MDEF, SPD.
*   **The Orbling:** The player's creature. It is an elemental "blank slate." Its stats grow upon leveling up. The player's goal is to create stronger Orblings through generational breeding, not hidden random values. All potential is clear and visible.
    *   **Potential Display:** When viewing an Orbling's stats, key stat growth potentials (e.g., HP Growth, ATK Potential) are shown with simple ratings (Low, Average, High). These potentials are derived directly from the parents' averaged potential and indicate the likely stat range at higher levels.
*   **The Role Core:** A crafted, equippable item that defines an Orbling's role, stat modifications, and available skill tree.
    *   **Stat Modifications:** Role Cores provide percentage-based bonuses or penalties to an Orbling's base stats *after* leveling is applied.

### 2.4 Balance Layer 1: Physical vs. Magical Damage
*   **Physical Attacks:** Use ATK vs. DEF.
*   **Magical Attacks:** Use MATK vs. MDEF.
*   **Purpose:** Creates a clear need for both physical and magical Strikers to overcome varied enemy defenses.

### 2.5 Balance Layer 2: Unique Skill Design
Variety comes from mechanically distinct skills, not complex damage types.
*   **Melee Striker Skills:** Focus on high-power, single-target physical hits.
*   **Ranged Striker Skills:** Focus on multi-hit physical attacks, critical hits, and applying status effects.
*   **Magical Striker Skills:** Offer Area-of-Effect (AoE) damage and unmatched party-wide utility.

## 3. Core Progression Systems
### 3.1 Training & Leveling
*   **Experience (XP):** Orblings gain XP from battles to Level Up, increasing base stats.
*   **Role Points (RP):** Orblings gain RP to unlock new skills from their equipped Role Core's skill tree.
    *   **Distribution:** Both XP and RP are shared equally among all 3 Orblings in the active battle party at the end of combat.

### 3.2 Role Cores, Stats, & Skill Trees
A Role Core is a crafted item that grants access to a linear Skill Tree and modifies stats.

**Stat Modifier Table:**

| Stat  | Knight Core (Tank) | Warrior Core (Melee) | Archer Core (Ranged) | Mage Core (Magic) | Cleric Core (Support) |
| :---- | :----------------- | :------------------- | :------------------- | :---------------- | :-------------------- | :---------------- |
| HP    | ++ (+20%)          | + (+10%)             | - (-10%)             | -- (-20%)         |                       |
| MP    | - (-10%)           | -- (-20%)            |                      | ++ (+20%)         | ++ (+20%)             |
| ATK   |                    | ++ (+20%)            |                      | -- (-20%)         | -- (-20%)             |
| DEF   | ++ (+20%)          |                      | - (-10%)             | - (-10%)          |                       |
| MATK  | -- (-20%)          | -- (-20%)            | - (-10%)             | ++ (+20%)         | + (+10%)              |
| MDEF  | + (+10%)           | - (-10%)             |                      | + (+10%)          | ++ (+20%)             |
| SPD   | -- (-20%)          | - (-10%)             | ++ (+20%)            |                   | - (-10%)              |


**Example Skill Trees (Linear Path):**
*   **Knight Core:** 2 RP: Taunt, 5 RP: Shield Bash, 10 RP: Passive: +10% DEF, 20 RP: Guard Ally, 35 RP: Iron Wall.
*   **Warrior Core:** 2 RP: Power Strike, 6 RP: Armor Break, 12 RP: Passive: +10% ATK, 22 RP: Mighty Cleave, 40 RP: Passive: ATK Up at start of battle.
    *(Note: Skill trees for other MVP roles will follow a similar linear structure.)*

### 3.3 Breeding System (MVP Version)
*   **Synthesis:** Players can pair two Orblings in the Synthesis Lab to produce a new Level 1 Orbling.
*   **Parents:** Both parent Orblings remain after synthesis.
*   **Inheritance:** The child's starting base stats and stat growth potential are derived from an average of its parents.
*   **RP Inheritance:** The child inherits 25% of the sum of the highest RP achieved by each parent in *any* single Role Core tree. This inherited RP is applied to the child's *first* equipped Role Core tree, giving it a small head start.
*   **Compatibility Bonus:** If both parent Orblings have spent at least 20 RP in the same Role, the child receives a small bonus (+5-10%) to its starting stats.
    *   **Clarity:** Inherited stats, growth potential, and potential inherited RP are clearly displayed in the Synthesis Lab interface before the player confirms breeding.

### 3.4 Crafting & Economy (MVP)
*   **Recipes:** A new crafting recipe for a Role Core is unlocked automatically when any of the player's Orblings reaches a certain level in a precursor role (e.g., reaching Level 10 with the basic "Fighter" Core unlocks the recipes for "Knight" and "Warrior").
*   **Materials & Drops:** Key materials for crafting a specific Role Core are dropped by enemy Orblings of that same role. This creates a natural "hunt-and-craft" loop.
    *   **Example:** To craft a Warrior Core, the player needs Slime Goo (common drop) and a Chipped Blade Fragment (uncommon drop from enemy Warrior Orblings).
*   **Gold:** Used for Synthesis fees and buying basic consumables (Health Potions). Earned from winning battles.

### 3.5 Enemy Design (MVP)
Enemy Orblings mirror the roles available to the player, allowing for asset re-use and intuitive crafting loops.
*   **Basic Orbling:** A "role-less" enemy with balanced stats. Found in the starting area. (These can be flavored as "Slimes" or other basic creatures in early Glade encounters).
*   **Warrior Orbling:**
    *   **Behavior:** A high-ATK, slow-moving threat. Uses Power Strike.
    *   **Drops:** Chipped Blade Fragment (for Warrior Core crafting).
*   **Knight Orbling:**
    *   **Behavior:** A high-DEF tank. Uses Taunt to draw attacks and Defend to reduce damage.
    *   **Drops:** Dented Shield Plate (for Knight Core crafting).
*   **Archer Orbling:**
    *   **Behavior:** A high-SPD, fragile damage dealer. Uses multi-hit attacks.
    *   **Drops:** Frayed Bowstring (for Archer Core crafting).
*   **Mage Orbling:**
    *   **Behavior:** A high-MATK glass cannon. Uses a basic AoE spell.
    *   **Drops:** Charged Crystal Shard (for Mage Core crafting).

## 4. World, Lore & Exploration (MVP Focus)
*   **The Crash & The Lab:** The player's spacecraft experiences a catastrophic failure, crash-landing on an uncharted alien planet. The central, most durable section of the ship becomes wedged into the sole entrance of a natural, amphitheater-like sanctuary. This wreckage, while a barrier, also becomes a forced passage. The player repurposes a functional area within the ship's remains (e.g., its fabrication bay) into the "Synthesis Lab," their initial base of operations.
*   **Genus Orbus & Orblings:** The scientific classification for all orb-like beings is "Genus Orbus." The specific adaptable species the player raises is the "Orbling."
*   **The Rumor:** NPCs (potentially the ship's computer or recovered data logs) might mention anomalies suggesting other Orbus species (e.g., "Magma," "Primal") in distant regions, setting up future content.
*   **First Exploration Zone: The Glade:** The initial explorable zone accessible from the Synthesis Lab is "The Glade." This area is a relatively sheltered part of the larger sanctuary, featuring a series of distinct battle encounters.
    *   **Initial Encounters:** The very first encounters in The Glade will feature weak, low-level enemies (e.g., Level 1-2 Basic Orblings, which can be conceptually referred to as "Wild Slimes" or similar basic fauna).
    *   **Progression & Difficulty:** Players progress through The Glade by winning battles. After achieving 10 victories within The Glade, they are considered to have mastered its initial challenges. Subsequent explorations will feature more formidable enemy groups, simulating progression to a tougher part of The Glade or the unlocking of a new tier of encounters. This is tracked by a 'current area wins' counter. The Glade will feature approximately 10 distinct battle encounters of increasing difficulty, introducing more varied enemy types (Warrior Orblings, Knight Orblings, etc.) and more complex enemy party compositions as the player progresses their 'current area wins'.
*   **Further Details:** For a comprehensive understanding of the game's backstory, world, and the events of the crash, refer to the main **`docs/design/lore_design_doc.md`** and the detailed **`docs/design/crash_and_sanctuary_lore.md`**.


## 5. MVP Feature Scope
**Features to INCLUDE:**
*   **Core Systems:** Turn-based combat, XP/RP progression, 3v3 party battles.
*   **Orblings:** A single "blank slate" Orbling species.
*   **Roles:** 5 basic Role Cores (Knight, Warrior, Archer, Mage, Cleric).
*   **Skills:** Simple linear skill trees (5-7 skills each) for the initial Roles.
*   **Breeding:** Basic system with stat averaging and the defined RP/Compatibility inheritance.
*   **Crafting & Economy:** Simple gold and material system tied to enemy drops.
*   **Enemies:** A small variety of 5-8 enemy types mirroring player roles, including low-level Basic Orblings for initial encounters.
*   **First Area ("The Glade"):** Basic implementation with initial encounters featuring weak enemies, progressing towards ~10 total encounters of increasing difficulty based on 'current area wins'.

**Features to EXCLUDE from MVP:**
*   The "Orbus/Ascension" System
*   Elements & Damage Types
*   Grid-Based Movement
*   Complex Crafting/Base Building
*   Dispatch Missions
*   Advanced Enemy AI (beyond basic role-specific attacks)
*   Multiple distinct explorable areas or biomes beyond "The Glade"
*   Complex encounter selection or map-based exploration system within The Glade (MVP will use a simplified progression based on wins).

## 6. MVP Milestones & Future Scope

### 6.1 MVP Milestones
1.  **M1: Core Combat Loop Finalized:**
    *   Reliable turn-based combat actions (Attack implemented, basic skill framework).
    *   Accurate HP/MP tracking and application of damage/healing.
    *   Clear victory/defeat conditions and outcomes.
    *   Battle log reflects events accurately.
    *   Player Orbling stat gains on level-up fully implemented.
2.  **M2: Orbling Progression Fundamentals:**
    *   XP/RP gain mechanics functional and balanced for early game.
    *   Orblings level up based on XP, stats increase according to their Role.
    *   Role Core stat modifications correctly applied to Orbling stats (initial implementation).
    *   Skill tree viewing functional, showing RP-based unlocks.
3.  **M3: Complete Crafting & Material Loop (Initial Version):**
    *   Enemies drop specified materials upon defeat (starting with Basic Orblings and one other type).
    *   Player can craft at least 2 MVP Role Cores using gathered materials.
    *   Basic UI for equipping Role Cores onto Orblings (modifying their role and stats).
4.  **M4: "The Glade" - First Exploration Zone (Initial Implementation):**
    *   Implement progression through the first 2-3 encounter difficulties in "The Glade" based on 'current area wins'.
    *   First encounter set (wins < 10): Very weak "Basic Orbling" enemies (e.g., "Wild Slimes").
    *   Second encounter set (wins >= 10): Slightly stronger/more varied enemies (e.g., L3 mixed roles).
    *   Player can successfully complete or be defeated within these initial Glade encounter sets.
5.  **M5: Basic Breeding System (Core Functionality):**
    *   UI for selecting two parent Orblings.
    *   Child Orbling generated with averaged base stats and growth potentials.
    *   Child Orbling inherits RP as per GDD (25% of sum of highest parent RP in any core).
    *   Compatibility bonus applied if parents meet criteria.
6.  **M6: UI/UX Polish & Stability:**
    *   Functional and intuitive UI for all core systems implemented in MVP.
    *   Robust save/load functionality.
    *   Error handling and bug fixing across the application.
    *   Initial pass on game balance (XP/RP rates, enemy stats for Glade tiers, core power).

### 6.2 Key Features Excluded from MVP (Reiteration)
*   The "Orbus/Ascension" System
*   Elemental affinities and weaknesses/resistances
*   Grid-based tactical movement in combat
*   Advanced crafting, base building, or resource management beyond Role Cores
*   Dispatch missions or asynchronous gameplay elements
*   Complex enemy AI or varied skill usage by enemies
*   Full implementation of all 10 distinct encounter variations in "The Glade".
*   Multiple distinct explorable areas or biomes beyond "The Glade"

### 6.3 Potential Post-MVP Features
*   Expanded Orbling species and elemental types.
*   Advanced skill trees and more complex abilities.
*   Deeper crafting systems (consumables, equipment, augments).
*   New explorable zones with unique enemies and challenges.
*   Full implementation of all encounters in "The Glade" and new zones with more granular progression.
*   Story progression and quests.
*   The Orbus/Ascension system for advanced Orbling evolution.
*   PvP or asynchronous multiplayer features.
*   Scaling XP requirements for leveling and XP rewards based on level differences.
*   More sophisticated encounter generation and map-based exploration.

