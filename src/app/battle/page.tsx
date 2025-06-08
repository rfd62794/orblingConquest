
"use client";

import React from "react";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Icons } from "@/components/icons"; 
import { Separator } from "@/components/ui/separator";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useBattleLogic } from "@/hooks/useBattleLogic";
import type { Orbling as BattleOrbling } from "@/services/BattleStateService"; // Updated import
import { ConditionalImage } from "@/components/ui/conditional-image";
import { OrblingBattleCard } from "@/components/battle/OrblingBattleCard"; // Updated import

export default function BattlePage() {
  const {
    playerParty,
    enemyParty,
    battleLog,
    turnQueue,
    // activePlayerOrbling, // activePlayerOrbling from useBattleLogic might be specific to manual player turn
    selectedTarget,
    isTargeting,
    gameOver,
    showActionButtons,
    roundCount,
    initializeBattle,
    onAttackClick,
    onTargetSelect,
    currentActorForDisplay, // Use currentActorForDisplay for UI
    updateOrblingName,
    isBattleReady, // Added to check if battle logic is ready
  } = useBattleLogic();

  const currentActorName = currentActorForDisplay?.name || "Someone";
  const activePlayerOrblingForUI = currentActorForDisplay?.isPlayer ? currentActorForDisplay : null;


  if (!isBattleReady && !gameOver) { // Check if battle is ready before rendering, unless game over
    return <div className="container mx-auto p-8 text-center">Initializing battle... (Consider using Explore Page for primary gameplay)</div>;
  }

  return (
    <div className="container mx-auto px-4 py-8 sm:py-12 lg:py-16">
      <PageHeader
        title="Battle Arena (Test Page)"
        description="Face-to-face, 3v3 turn-based combat. Primarily for testing. Use Explore Page for gameplay."
      />

      <Card className="mb-8">
        <CardHeader>
            <CardTitle className="font-headline flex items-center gap-2">
                <Icons.Battle className="h-6 w-6 text-destructive" /> Combat Zone
                 {gameOver && (
                    <Badge variant={gameOver === "player_win" ? "default" : "destructive"} className="ml-auto text-lg">
                        {gameOver === "player_win" ? "Victory!" : "Defeat!"}
                    </Badge>
                )}
            </CardTitle>
            <CardDescription>
                {isTargeting && activePlayerOrblingForUI ? `Select a target for ${activePlayerOrblingForUI.name}.` :
                 !gameOver && currentActorForDisplay ? `${currentActorName}'s turn.` :
                 gameOver ? "The battle has concluded." : turnQueue.length === 0 ? "Loading participants..." : "Preparing..."}
            </CardDescription>
        </CardHeader>
        <CardContent className="p-4">
          <div className="relative min-h-[300px] bg-background border-2 border-dashed border-border rounded-lg flex items-center p-4 overflow-hidden">
            <div className="flex flex-col gap-2 sm:gap-3 z-10">
              {playerParty.map((orbling) => (
                <OrblingBattleCard
                  key={`player-${orbling.id}`}
                  orbling={orbling}
                  isDefeated={orbling.currentHp <= 0}
                  isCurrentActor={currentActorForDisplay?.id === orbling.id && !gameOver}
                  updateOrblingName={updateOrblingName}
                />
              ))}
            </div>

            <div className="absolute inset-0 flex flex-col items-center justify-center z-0">
                {!gameOver && turnQueue.length > 0 && (
                  <div className="bg-card/70 p-3 rounded-lg shadow-md text-center">
                      <p className="font-headline text-xl mb-1">Round: {roundCount}</p>
                      <p className="text-xs font-semibold mb-1">Turn Order (Living):</p>
                      <div className="flex flex-col gap-0.5 text-xs">
                          {turnQueue.filter(o => o.currentHp > 0).map((o) => (
                              <span
                                  key={`${o.id}-turnqueue`}
                                  className={`
                                      ${o.id === currentActorForDisplay?.id && !gameOver ? 'font-bold text-primary' : 'text-muted-foreground'}
                                  `}
                              >
                                  {o.name} ({o.isPlayer ? 'P' : 'E'})
                              </span>
                          ))}
                      </div>
                  </div>
                )}
            </div>

            <div className="flex flex-col gap-2 sm:gap-3 z-10 ml-auto">
              {enemyParty.map((orbling) => (
                 <OrblingBattleCard
                    key={`enemy-${orbling.id}`}
                    orbling={orbling}
                    isDefeated={orbling.currentHp <= 0}
                    isTargetable={isTargeting && activePlayerOrblingForUI?.isPlayer === true && orbling.currentHp > 0 && !orbling.isPlayer && !gameOver}
                    isSelected={selectedTarget?.id === orbling.id && !gameOver}
                    onClick={() => onTargetSelect(orbling)}
                    isCurrentActor={currentActorForDisplay?.id === orbling.id && !gameOver}
                    updateOrblingName={updateOrblingName}
                />
              ))}
            </div>
             <ConditionalImage
                src="https://placehold.co/1200x400.png"
                alt="Battle Arena Background"
                fill
                style={{ objectFit: "cover" }}
                className="opacity-20 -z-10"
                data-ai-hint="battle arena fantasy"
              />
          </div>
          <Separator className="my-6" />
           {gameOver && (
            <div className="text-center">
                <Button onClick={initializeBattle} size="lg">Restart Battle</Button>
            </div>
          )}
        </CardContent>
      </Card>

      <div className="grid md:grid-cols-2 gap-8">
        <Card>
          <CardHeader>
            <CardTitle className="font-headline">
                {activePlayerOrblingForUI && !gameOver && !isTargeting ? `Your Turn: ${activePlayerOrblingForUI.name}` :
                 isTargeting && !gameOver && activePlayerOrblingForUI ? `Targeting for ${activePlayerOrblingForUI.name}...` :
                 gameOver ? "Battle Over" :
                 currentActorForDisplay && !currentActorForDisplay.isPlayer && !gameOver ? `Enemy Turn: ${currentActorForDisplay.name}`:
                 "Awaiting Action"}
            </CardTitle>
            <CardDescription>
              {showActionButtons && activePlayerOrblingForUI && !gameOver ? "Select an action for your Orbling." :
               isTargeting && !gameOver && activePlayerOrblingForUI ? `Choose an enemy for ${activePlayerOrblingForUI?.name} to attack.` :
               gameOver ? (gameOver === "player_win" ? "Congratulations! You won!" : "You were defeated. Better luck next time!") :
               currentActorForDisplay && !currentActorForDisplay.isPlayer && !gameOver ? "The enemy is contemplating their move..." :
               turnQueue.length === 0 ? "Loading actions..." : "Select an action."}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
             <Button
                className="w-full"
                onClick={onAttackClick}
                disabled={!showActionButtons || !activePlayerOrblingForUI || gameOver || isTargeting}
             >
                <Icons.Warrior className="mr-2"/>Attack
             </Button>
             <Button variant="outline" className="w-full" disabled={!showActionButtons || !activePlayerOrblingForUI || gameOver || isTargeting}>
                <Icons.Mage className="mr-2"/>Use Skill (Not Implemented)
             </Button>
             <Button variant="outline" className="w-full" disabled={!showActionButtons || !activePlayerOrblingForUI || gameOver || isTargeting}>
                <Icons.Knight className="mr-2"/>Defend (Not Implemented)
            </Button>
             <Button variant="ghost" className="w-full text-muted-foreground" disabled={!showActionButtons || !activePlayerOrblingForUI || gameOver || isTargeting}>Pass Turn / Use Item (Not Implemented)</Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="font-headline">Battle Log</CardTitle>
            <CardDescription>Events of the battle.</CardDescription>
          </CardHeader>
          <CardContent className="h-[150px] overflow-y-auto bg-muted/30 p-3 rounded-md text-sm space-y-1.5">
            {battleLog.map((log, index) => (
              <p key={index} className="leading-tight">{log}</p>
            ))}
          </CardContent>
        </Card>
      </div>

      <section className="mt-12">
        <h3 className="font-headline text-2xl font-semibold mb-4 text-center md:text-left">Core Battle Mechanics (GDD)</h3>
        <ul className="list-disc list-inside space-y-2 text-muted-foreground bg-card p-6 rounded-lg shadow">
          <li>Turn order determined by Speed (SPD) stat. (Implemented)</li>
          <li>Physical damage (ATK vs DEF) and Magical damage (MATK vs MDEF). (Basic ATK vs DEF Implemented)</li>
          <li>Distinct skill sets for Roles. (Foundation laid)</li>
          <li>XP and RP shared equally among all 3 active party members after victory. (Implemented)</li>
          <li>Skills unlocked via RP in Role Core's linear skill tree. (To be implemented)</li>
          <li>Status effects and buffs/debuffs. (To be implemented)</li>
          <li>Enemy Orbling AI with role-specific behaviors and drops. (Basic AI Implemented)</li>
          <li>Victory/Defeat screens and rewards (Gold, Materials). (Victory/Defeat state Implemented, rewards implemented)</li>
        </ul>
      </section>
    </div>
  );
}
