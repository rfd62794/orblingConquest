
"use client";

import React, { useState, useEffect, useRef, useCallback } from "react"; 
import Link from "next/link";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from "@/components/ui/card";
import { Icons } from "@/components/icons";
import { Separator } from "@/components/ui/separator";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Button } from "@/components/ui/button";
import { useBattleLogic, Orbling as BattleOrbling } from "@/hooks/useBattleLogic"; 
import { EditableName, EditableNameHandles } from "@/components/ui/editable-name";
import { ConditionalImage } from "@/components/ui/conditional-image"; 
import { useGameData } from "@/contexts/GameDataContext";
import { useToast } from "@/hooks/use-toast";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Terminal } from "lucide-react";


const getRoleIcon = (role: string) => {
  const orblingRole = role.split(" ")[0];
  switch (orblingRole) {
    case "Knight": return <Icons.Knight className="h-4 w-4" />;
    case "Warrior": return <Icons.Warrior className="h-4 w-4" />;
    case "Archer": return <Icons.Archer className="h-4 w-4" />;
    case "Mage": return <Icons.Mage className="h-4 w-4" />;
    case "Cleric": return <Icons.Cleric className="h-4 w-4" />;
    default: return <Icons.Orblings className="h-4 w-4" />;
  }
};

interface OrblingBattleCardProps {
  orbling: BattleOrbling; 
  onClick?: () => void;
  isSelected?: boolean;
  isTargetable?: boolean;
  isDefeated?: boolean;
  isCurrentActor?: boolean;
  updateOrblingName: (orblingId: number, newName: string) => void; 
}

function OrblingBattleCard({ orbling, onClick, isSelected, isTargetable, isDefeated, isCurrentActor, updateOrblingName }: OrblingBattleCardProps) {
  const cardClasses = `flex items-center p-2 bg-card/80 shadow-md transition-all w-64 md:w-72
    ${isDefeated ? 'opacity-50 grayscale' : ''}
    ${isTargetable ? 'cursor-pointer ring-2 ring-accent hover:ring-primary' : ''}
    ${isSelected ? 'ring-2 ring-primary scale-105' : ''}
    ${isCurrentActor && !isDefeated ? 'ring-2 ring-yellow-400 border-yellow-400' : ''}
  `;

  const editableNameRef = useRef<EditableNameHandles>(null);

  const handleEditIconClick = (event: React.MouseEvent) => {
    event.stopPropagation(); 
    editableNameRef.current?.startEditing();
  };

  return (
    <Card className={cardClasses} onClick={isDefeated || !isTargetable ? undefined : onClick}>
      <ConditionalImage 
        src={orbling.imageUrl} 
        alt={orbling.name} 
        width={56} 
        height={56} 
        className="rounded-md mr-2 flex-shrink-0" 
        data-ai-hint={orbling.imageHint} 
      />
      <div className="flex-grow space-y-1">
        <div className="font-semibold text-sm flex items-center gap-1">
          {getRoleIcon(orbling.role)}
          <EditableName
            initialName={orbling.name}
            onSave={(newName) => updateOrblingName(orbling.id, newName)}
            textClassName="text-sm"
            inputClassName="text-sm"
            disabled={!orbling.isPlayer || isDefeated}
            externalTriggerRef={orbling.isPlayer ? editableNameRef : undefined}
          />
          {orbling.isPlayer && !isDefeated && (
            <Icons.PencilIcon
              className="h-3 w-3 text-muted-foreground hover:text-primary cursor-pointer ml-1"
              onClick={handleEditIconClick}
            />
          )}
        </div>
        <Badge variant={orbling.isPlayer ? "default" : "destructive"} className="text-xs mb-0.5">{orbling.role}</Badge>
        <div className="w-full text-xs space-y-0.5">
          <div className="flex items-center justify-between"><span>HP:</span><span>{orbling.currentHp}/{orbling.maxHp}</span></div>
          <Progress value={(orbling.currentHp/orbling.maxHp)*100} className="h-1" indicatorClassName={orbling.isPlayer ? "bg-green-500" : "bg-red-500"} />
          <div className="flex items-center justify-between"><span>MP:</span><span>{orbling.currentMp}/{orbling.maxMp}</span></div>
          <Progress value={(orbling.currentMp/orbling.maxMp)*100} className="h-1 bg-blue-500/50" indicatorClassName="bg-blue-500"/>
        </div>
        {isDefeated && <p className="text-xs text-destructive-foreground mt-1 bg-destructive/80 px-1 rounded-sm">Defeated</p>}
      </div>
    </Card>
  )
}

export default function ExplorePage() {
  const { gameData, isGameLoaded, saveGame } = useGameData(); // Added saveGame
  const { toast } = useToast();
  const {
    playerParty: battlePlayerParty,
    enemyParty: battleEnemyParty,
    battleLog,
    turnQueue,
    activePlayerOrbling,
    selectedTarget,
    isTargeting,
    gameOver,
    showActionButtons,
    roundCount,
    initializeBattle,
    onAttackClick,
    onTargetSelect,
    currentActorForDisplay,
    updateOrblingName, 
  } = useBattleLogic();
  
  const [isActivelyExploring, setIsActivelyExploring] = useState(false);
  const [postBattleMessage, setPostBattleMessage] = useState<string | null>(null);

  const activePartyFromContext = gameData.playerOrblings.filter(o => o.isActivePartyMember);
  const isTeamWiped = activePartyFromContext.length > 0 && activePartyFromContext.every(o => o.currentHp <= 0);
  const hasAnyHealthyOrblingInActiveParty = activePartyFromContext.some(o => o.currentHp > 0);

  const handleStartExploring = () => {
    if (!isGameLoaded) {
      toast({ title: "Game Not Ready", description: "Game data is still loading. Please wait a moment.", variant: "destructive" });
      return;
    }
    if (isTeamWiped) {
      toast({ title: "Party Defeated", description: "Your active Orblings are all defeated. Rest them at the Sanctuary.", variant: "destructive" });
      return;
    }
    if (activePartyFromContext.length === 0) {
       toast({ title: "No Active Party", description: "Please select an active party in the Orbling Sanctuary.", variant: "destructive" });
      return;
    }
    if (!hasAnyHealthyOrblingInActiveParty) {
       toast({ title: "Party Exhausted", description: "All active Orblings have 0 HP. Rest them before exploring.", variant: "destructive" });
      return;
    }

    const battleInitializedSuccessfully = initializeBattle(); 
    if (battleInitializedSuccessfully) {
      setIsActivelyExploring(true);
      setPostBattleMessage(null); 
    } else {
       // This case implies initializeBattle found no healthy party members, which should be caught by above checks
       // but as a safeguard:
       toast({ title: "Exploration Failed", description: "Could not start exploration. Ensure party is healthy and selected.", variant: "destructive" });
       setIsActivelyExploring(false);
    }
  };

  useEffect(() => {
    if (gameOver) {
      setIsActivelyExploring(false);
      if (gameOver === "player_win") {
        setPostBattleMessage("Victory! You have successfully cleared the area.");
        toast({ title: "Victory!", description: "You defeated all enemies!" });
        // Potentially add rewards and save game here
        saveGame(); // Save game on victory
      } else if (gameOver === "enemy_win") {
        setPostBattleMessage("Defeat! Your party has been wiped out. Rest your Orblings before trying again.");
        toast({ title: "Defeat!", description: "Your party was overcome. Rest and try again.", variant: "destructive" });
        // Save game on defeat to persist HP loss
        saveGame();
      }
    }
  }, [gameOver, toast, saveGame]);


  const currentActorName = currentActorForDisplay?.name || "Someone";

  if (!isGameLoaded && !isActivelyExploring) { 
    return <div className="container mx-auto p-8 text-center">Loading exploration data...</div>;
  }

  if (!isActivelyExploring) {
    return (
      <div className="container mx-auto px-4 py-8 sm:py-12 lg:py-16">
        <PageHeader
          title="Venture into the Wilds"
          description="Prepare your Orblings and explore dangerous territories. Who knows what you'll encounter?"
        />
        <Card className="mb-8 text-center">
          <CardHeader>
            <CardTitle className="font-headline">Expedition Nexus</CardTitle>
            <CardDescription>
              {isTeamWiped 
                ? "Your active party is defeated. Visit the Orbling Sanctuary to rest them." 
                : "Ready to explore?"}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {postBattleMessage && (
              <Alert variant={gameOver === "enemy_win" ? "destructive" : "default"} className="text-left">
                <Terminal className="h-4 w-4" />
                <AlertTitle>{gameOver === "enemy_win" ? "Expedition Failed" : "Expedition Successful"}</AlertTitle>
                <AlertDescription>{postBattleMessage}</AlertDescription>
              </Alert>
            )}
            <Button 
              onClick={handleStartExploring} 
              size="lg" 
              className="font-headline text-xl py-8 px-10"
              disabled={!isGameLoaded || isTeamWiped || activePartyFromContext.length === 0 || !hasAnyHealthyOrblingInActiveParty}
            >
              <Icons.Battle className="mr-3 h-6 w-6" /> Explore Area
            </Button>
            {(isTeamWiped || (activePartyFromContext.length > 0 && !hasAnyHealthyOrblingInActiveParty)) && (
              <Button variant="secondary" asChild>
                <Link href="/orblings">
                  <Icons.Orblings className="mr-2" /> Go to Sanctuary to Rest
                </Link>
              </Button>
            )}
             {activePartyFromContext.length === 0 && !isTeamWiped && (
               <p className="text-sm text-muted-foreground">You need to select an active party in the Orbling Sanctuary first!</p>
             )}
          </CardContent>
           <CardFooter>
            <p className="text-xs text-muted-foreground mx-auto">Ensure your active party is set and healthy before exploring.</p>
          </CardFooter>
        </Card>
         <section className="mt-12">
            <h3 className="font-headline text-2xl font-semibold mb-4 text-center md:text-left">Exploration Tips</h3>
            <ul className="list-disc list-inside space-y-2 text-muted-foreground bg-card p-6 rounded-lg shadow">
            <li>Assemble an active party of up to 3 Orblings in the Sanctuary.</li>
            <li>Ensure your Orblings are rested (HP & MP full) before venturing out.</li>
            <li>Defeated Orblings in battle will retain their low HP until rested.</li>
            <li>Collect materials by defeating enemy Orblings to craft powerful Role Cores.</li>
            </ul>
        </section>
      </div>
    );
  }

  return (
    <div className="container mx-auto px-4 py-8 sm:py-12 lg:py-16">
      <PageHeader
        title="Combat Encounter!"
        description="Face-to-face, 3v3 turn-based combat. Turn order is determined by Speed (SPD). Master the Role Trinity: Tank, Striker, Support."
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
                {isTargeting && activePlayerOrbling ? `Select a target for ${activePlayerOrbling.name}.` : 
                 !gameOver && currentActorForDisplay ? `${currentActorName}'s turn.` : 
                 gameOver ? "The battle has concluded." : turnQueue.length === 0 ? "Loading participants..." : "Preparing..."}
            </CardDescription>
        </CardHeader>
        <CardContent className="p-4">
          <div className="relative min-h-[300px] bg-background border-2 border-dashed border-border rounded-lg p-4 overflow-hidden">
            
            <div className="flex justify-between items-start h-full w-full">
              {/* Player Party */}
              <div className="flex flex-col gap-2 sm:gap-3 z-10">
                {battlePlayerParty.map((orbling) => (
                  <OrblingBattleCard 
                    key={`player-${orbling.id}`} 
                    orbling={orbling} 
                    isDefeated={orbling.currentHp <= 0}
                    isCurrentActor={currentActorForDisplay?.id === orbling.id && !gameOver}
                    updateOrblingName={updateOrblingName} 
                  />
                ))}
              </div>
              
              {/* Enemy Party */}
              <div className="flex flex-col gap-2 sm:gap-3 z-10">
                {battleEnemyParty.map((orbling) => (
                  <OrblingBattleCard 
                      key={`enemy-${orbling.id}`} 
                      orbling={orbling} 
                      isDefeated={orbling.currentHp <= 0}
                      isTargetable={isTargeting && activePlayerOrbling?.isPlayer === true && orbling.currentHp > 0 && !orbling.isPlayer && !gameOver}
                      isSelected={selectedTarget?.id === orbling.id && !gameOver}
                      onClick={() => onTargetSelect(orbling)}
                      isCurrentActor={currentActorForDisplay?.id === orbling.id && !gameOver}
                      updateOrblingName={updateOrblingName} 
                  />
                ))}
              </div>
            </div>

            {/* Turn Order Display - Absolutely positioned */}
            {!gameOver && turnQueue.length > 0 && (
              <div className="absolute inset-0 flex flex-col items-center justify-center z-0">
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
              </div>
            )}
            
            {/* Background Image - Absolutely positioned */}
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
                <Button onClick={() => setIsActivelyExploring(false)} size="lg">Return to Expedition Nexus</Button>
            </div>
          )}
        </CardContent>
      </Card>
      
      <div className="grid md:grid-cols-2 gap-8">
        <Card>
          <CardHeader>
            <CardTitle className="font-headline">
                {activePlayerOrbling && !gameOver && !isTargeting ? `Your Turn: ${activePlayerOrbling.name}` : 
                 isTargeting && !gameOver && activePlayerOrbling ? `Targeting for ${activePlayerOrbling.name}...` : 
                 gameOver ? "Battle Over" : 
                 currentActorForDisplay && !currentActorForDisplay.isPlayer && !gameOver ? `Enemy Turn: ${currentActorForDisplay.name}`:
                 "Awaiting Action"}
            </CardTitle>
            <CardDescription>
              {showActionButtons && activePlayerOrbling && !gameOver ? "Select an action for your Orbling." : 
               isTargeting && !gameOver && activePlayerOrbling ? `Choose an enemy for ${activePlayerOrbling?.name} to attack.` :
               gameOver ? (gameOver === "player_win" ? "Congratulations! You won!" : "You were defeated. Better luck next time!") :
               currentActorForDisplay && !currentActorForDisplay.isPlayer && !gameOver ? "The enemy is contemplating their move..." :
               turnQueue.length === 0 ? "Loading actions..." : "Select an action."}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
             <Button 
                className="w-full" 
                onClick={onAttackClick}
                disabled={!showActionButtons || !activePlayerOrbling || gameOver || isTargeting}
             >
                <Icons.Warrior className="mr-2"/>Attack
             </Button>
             <Button variant="outline" className="w-full" disabled={!showActionButtons || !activePlayerOrbling || gameOver || isTargeting}>
                <Icons.Mage className="mr-2"/>Use Skill (Not Implemented)
             </Button>
             <Button variant="outline" className="w-full" disabled={!showActionButtons || !activePlayerOrbling || gameOver || isTargeting}>
                <Icons.Knight className="mr-2"/>Defend (Not Implemented)
            </Button>
             <Button variant="ghost" className="w-full text-muted-foreground" disabled={!showActionButtons || !activePlayerOrbling || gameOver || isTargeting}>Pass Turn / Use Item (Not Implemented)</Button>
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
    </div>
  );
}

