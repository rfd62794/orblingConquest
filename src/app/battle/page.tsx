
"use client";

import Image from "next/image";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Icons } from "@/components/icons";
import { Separator } from "@/components/ui/separator";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Button } from "@/components/ui/button";
import React, { useState, useEffect, useCallback } from "react";

interface OrblingStats {
  hp: number;
  maxHp: number;
  mp: number;
  maxMp: number;
  atk: number;
  def: number;
  matk: number;
  mdef: number;
  spd: number;
}

interface Orbling extends OrblingStats {
  id: number;
  name: string;
  role: string;
  imageUrl: string;
  imageHint: string;
  isPlayer: boolean;
  currentHp: number;
  currentMp: number;
}

const initialPlayerPartyData: Omit<Orbling, 'isPlayer' | 'currentHp' | 'currentMp'>[] = [
  { id: 1, name: "Valiant", role: "Knight", hp: 120, maxHp: 120, mp: 30, maxMp: 30, atk: 25, def: 45, matk: 10, mdef: 25, spd: 15, imageUrl: "https://placehold.co/80x80.png", imageHint: "knight creature sprite" },
  { id: 2, name: "Fury", role: "Warrior", hp: 100, maxHp: 100, mp: 20, maxMp: 20, atk: 50, def: 30, matk: 5, mdef: 15, spd: 25, imageUrl: "https://placehold.co/80x80.png", imageHint: "warrior beast sprite" },
  { id: 3, name: "Hawkeye", role: "Archer", hp: 80, maxHp: 80, mp: 40, maxMp: 40, atk: 35, def: 20, matk: 20, mdef: 20, spd: 40, imageUrl: "https://placehold.co/80x80.png", imageHint: "archer animal sprite" },
];

const initialEnemyPartyData: Omit<Orbling, 'isPlayer' | 'currentHp' | 'currentMp'>[] = [
  { id: 101, name: "Gruntling", role: "Basic Orbling", hp: 70, maxHp: 70, mp: 10, maxMp: 10, atk: 20, def: 10, matk: 5, mdef: 5, spd: 10, imageUrl: "https://placehold.co/80x80.png", imageHint: "basic monster sprite" },
  { id: 102, name: "Rockhide", role: "Knight Orbling", hp: 150, maxHp: 150, mp: 20, maxMp: 20, atk: 30, def: 50, matk: 5, mdef: 30, spd: 5, imageUrl: "https://placehold.co/80x80.png", imageHint: "rock tank sprite" },
  { id: 103, name: "Shadowfang", role: "Warrior Orbling", hp: 90, maxHp: 90, mp: 15, maxMp: 15, atk: 45, def: 25, matk: 10, mdef: 10, spd: 30, imageUrl: "https://placehold.co/80x80.png", imageHint: "shadow wolf sprite" },
];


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
  orbling: Orbling;
  onClick?: () => void;
  isSelected?: boolean;
  isTargetable?: boolean;
  isDefeated?: boolean;
  isCurrentActor?: boolean;
}

function OrblingBattleCard({ orbling, onClick, isSelected, isTargetable, isDefeated, isCurrentActor }: OrblingBattleCardProps) {
  const cardClasses = `flex items-center p-2 bg-card/80 shadow-md transition-all w-64 md:w-72
    ${isDefeated ? 'opacity-50 grayscale' : ''}
    ${isTargetable ? 'cursor-pointer ring-2 ring-accent hover:ring-primary' : ''}
    ${isSelected ? 'ring-2 ring-primary scale-105' : ''}
    ${isCurrentActor && !isDefeated ? 'ring-2 ring-yellow-400 border-yellow-400' : ''}
  `;

  return (
    <Card className={cardClasses} onClick={isDefeated || !isTargetable ? undefined : onClick}>
      <Image src={orbling.imageUrl} alt={orbling.name} width={56} height={56} className="rounded-md mr-2 flex-shrink-0" data-ai-hint={orbling.imageHint} />
      <div className="flex-grow space-y-1">
        <p className="font-semibold text-sm flex items-center gap-1">{getRoleIcon(orbling.role)} {orbling.name}</p>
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

export default function BattlePage() {
  const [playerParty, setPlayerParty] = useState<Orbling[]>([]);
  const [enemyParty, setEnemyParty] = useState<Orbling[]>([]);
  const [battleLog, setBattleLog] = useState<string[]>([]);
  const [turnQueue, setTurnQueue] = useState<Orbling[]>([]);
  const [currentTurnIndex, setCurrentTurnIndex] = useState(0);
  const [activePlayerOrbling, setActivePlayerOrbling] = useState<Orbling | null>(null);
  const [selectedTarget, setSelectedTarget] = useState<Orbling | null>(null);
  const [isTargeting, setIsTargeting] = useState(false);
  const [gameOver, setGameOver] = useState<"player_win" | "enemy_win" | null>(null);
  const [showActionButtons, setShowActionButtons] = useState(false);
  const [roundCount, setRoundCount] = useState(1);

  const initializeBattle = useCallback(() => {
    const pParty = initialPlayerPartyData.map(o => ({ ...o, currentHp: o.hp, currentMp: o.mp, isPlayer: true }));
    const eParty = initialEnemyPartyData.map(o => ({ ...o, currentHp: o.hp, currentMp: o.mp, isPlayer: false }));
    
    setPlayerParty(pParty);
    setEnemyParty(eParty);
    // turnQueue will be set by useEffect watching playerParty and enemyParty

    setCurrentTurnIndex(0);
    setBattleLog(["Battle started!"]);
    setActivePlayerOrbling(null);
    setSelectedTarget(null);
    setIsTargeting(false);
    setGameOver(null);
    setShowActionButtons(false);
    setRoundCount(1);
  }, []);

  useEffect(() => {
    initializeBattle();
  }, [initializeBattle]);

  useEffect(() => {
    if (playerParty.length > 0 || enemyParty.length > 0) {
      const allOrblings = [...playerParty, ...enemyParty]
        .filter(o => o.currentHp > 0) // Rebuild with living orblings to handle mid-round defeats gracefully for queue
        .sort((a, b) => b.spd - a.spd);
      setTurnQueue(allOrblings);
    } else {
      setTurnQueue([]);
    }
  }, [playerParty, enemyParty, gameOver]); // Added gameOver dependency


  const addLogMessage = useCallback((message: string) => {
    setBattleLog(prev => [message, ...prev.slice(0, 19)]); 
  }, []);

  const updateOrblingHP = useCallback((targetId: number, damage: number, isTargetInPlayerParty: boolean) => {
    const partyUpdater = isTargetInPlayerParty ? setPlayerParty : setEnemyParty;
    partyUpdater(prevParty => prevParty.map(o => {
      if (o.id === targetId) {
        const newHp = Math.max(0, o.currentHp - damage);
        if (newHp === 0 && o.currentHp > 0) addLogMessage(`${o.name} has been defeated!`);
        return { ...o, currentHp: newHp };
      }
      return o;
    }));
  }, [addLogMessage]);


  const handleNextTurn = useCallback(() => {
    setSelectedTarget(null);
    setIsTargeting(false);
    setShowActionButtons(false);

    const livingPlayerOrblings = playerParty.filter(o => o.currentHp > 0);
    const livingEnemyOrblings = enemyParty.filter(o => o.currentHp > 0);

    if (livingPlayerOrblings.length === 0 && livingEnemyOrblings.length > 0 && !gameOver) {
      setGameOver("enemy_win");
      addLogMessage("All player Orblings defeated! Enemy wins!");
      return;
    }
    if (livingEnemyOrblings.length === 0 && livingPlayerOrblings.length > 0 && !gameOver) {
      setGameOver("player_win");
      addLogMessage("All enemy Orblings defeated! Player wins!");
      return;
    }
    if(gameOver) return; 
    
    // Rebuild turn queue with currently living orblings before selecting next turn
    const currentLivingQueue = [...playerParty, ...enemyParty]
        .filter(o => o.currentHp > 0)
        .sort((a, b) => b.spd - a.spd);

    if (currentLivingQueue.length === 0) {
        // This case should ideally be caught by game over checks earlier.
        // If somehow missed, re-check game over.
        if (livingPlayerOrblings.length === 0 && !gameOver) setGameOver("enemy_win");
        else if (livingEnemyOrblings.length === 0 && !gameOver) setGameOver("player_win");
        return;
    }
    
    const currentActorId = turnQueue[currentTurnIndex]?.id;
    let currentActorIndexInLivingQueue = -1;
    if(currentActorId) {
        currentActorIndexInLivingQueue = currentLivingQueue.findIndex(o => o.id === currentActorId);
    }


    let nextActorInLivingQueueIndex = 0;
    if(currentLivingQueue.length > 0) {
        if(currentActorIndexInLivingQueue !== -1) {
             nextActorInLivingQueueIndex = (currentActorIndexInLivingQueue + 1) % currentLivingQueue.length;
        } else {
            // If current actor wasn't found (e.g. defeated), start from beginning of living queue
            nextActorInLivingQueueIndex = 0;
        }
    } else {
        return; // No living orblings to act
    }
    
    const nextActor = currentLivingQueue[nextActorInLivingQueueIndex];

    // Find the index of this nextActor in the original full turnQueue (used for global turn index)
    // For simplicity, we will now derive currentTurnIndex from the actor in currentLivingQueue
    const globalIndexOfNextActor = turnQueue.findIndex(o => o.id === nextActor.id);


    if (globalIndexOfNextActor !== -1) {
      // Check if we've wrapped around to determine round increment
      // This logic needs to be robust: if the current turn index was for an orbling that is now
      // not in the currentLivingQueue, or if the next actor is earlier in the sorted list.
      // A simpler approach: if the next chosen actor is earlier in the *original sorted full list*
      // than the *previous* actor was, it's a new round.
      // Or, if the number of living orblings means the queue effectively "restarted".
      const previousActorGlobalIndex = currentTurnIndex; // Index in the potentially stale full turnQueue
      
      if (nextActorInLivingQueueIndex < currentActorIndexInLivingQueue || (currentActorIndexInLivingQueue === currentLivingQueue.length - 1 && nextActorInLivingQueueIndex === 0 && currentLivingQueue.length > 1) || currentLivingQueue.length < turnQueue.filter(o=>o.currentHp > 0).length) {
         // If the index in the *living queue* has wrapped, or if the living queue has shrunk significantly (implying a round reset might be intuitive)
         // Or, if the original global index of the next actor is less than the previous one.
         if (globalIndexOfNextActor < previousActorGlobalIndex && turnQueue.length > 1 && currentLivingQueue.length > 0) {
            setRoundCount(prev => prev + 1);
         } else if (currentLivingQueue.length === 1 && turnQueue.filter(o => o.currentHp > 0).length === 1 && previousActorGlobalIndex !== -1){
            // Special case: only one orbling left, each turn is a new round for them.
            setRoundCount(prev => prev + 1);
         } else if (currentLivingQueue.length > 0 && previousActorGlobalIndex === turnQueue.length -1 && globalIndexOfNextActor === 0) {
            setRoundCount(prev => prev + 1);
         }
      }
      setCurrentTurnIndex(globalIndexOfNextActor); // Set to index in original turnQueue
    } else {
      // Fallback: If next actor not found in original queue (shouldn't happen if derived correctly)
      // This indicates a deeper state inconsistency. For now, try to reset or log.
      console.error("Critical error: Next actor from living queue not found in global turn queue. Resetting turn index.");
      if (currentLivingQueue.length > 0) {
          const fallbackGlobalIndex = turnQueue.findIndex(o => o.id === currentLivingQueue[0].id);
          if(fallbackGlobalIndex !== -1) setCurrentTurnIndex(fallbackGlobalIndex);
          else initializeBattle(); // Drastic, but prevents infinite loops
      } else {
        // No one living, should be game over.
      }
    }

  }, [currentTurnIndex, turnQueue, playerParty, enemyParty, addLogMessage, gameOver, initializeBattle]);


  const handlePlayerAttack = useCallback((attacker: Orbling, target: Orbling) => {
    if (!attacker || !target || gameOver) return;

    const damage = Math.max(1, attacker.atk - target.def);
    addLogMessage(`${attacker.name} attacks ${target.name} for ${damage} damage!`);
    updateOrblingHP(target.id, damage, target.isPlayer); 
        
    setTimeout(handleNextTurn, 1000);
  }, [gameOver, addLogMessage, updateOrblingHP, handleNextTurn]);
  

  const handleEnemyTurn = useCallback((enemy: Orbling) => {
    if (gameOver || enemy.currentHp <= 0) {
      handleNextTurn();
      return;
    }

    const livingPlayerOrblings = playerParty.filter(o => o.currentHp > 0);
    if (livingPlayerOrblings.length === 0) {
      handleNextTurn(); 
      return;
    }

    const randomTarget = livingPlayerOrblings[Math.floor(Math.random() * livingPlayerOrblings.length)];
    const damage = Math.max(1, enemy.atk - randomTarget.def);
    
    addLogMessage(`${enemy.name} attacks ${randomTarget.name} for ${damage} damage!`);
    updateOrblingHP(randomTarget.id, damage, randomTarget.isPlayer);

    setTimeout(handleNextTurn, 1200); 
  }, [gameOver, playerParty, addLogMessage, updateOrblingHP, handleNextTurn]);


  useEffect(() => {
    if (gameOver || turnQueue.length === 0) {
      setShowActionButtons(false);
      setActivePlayerOrbling(null); // Clear active orbling on game over
      return;
    }

    const currentOrblingActor = turnQueue[currentTurnIndex];

    // This is the new prioritized block for an active player's turn before action selection
    if (currentOrblingActor && currentOrblingActor.isPlayer && currentOrblingActor.currentHp > 0 && !isTargeting) {
      if (activePlayerOrbling?.id !== currentOrblingActor.id) { // Only log if actor changed
          addLogMessage(`It's ${currentOrblingActor.name}'s turn.`);
      }
      setActivePlayerOrbling(currentOrblingActor);
      setShowActionButtons(true);
      return; // Exit effect early, player needs to choose an action
    }
    
    // Guards for invalid states, potentially calling handleNextTurn
    if (currentTurnIndex >= turnQueue.length && turnQueue.length > 0) {
        console.warn(`currentTurnIndex ${currentTurnIndex} is out of bounds for turnQueue ${turnQueue.length}. Finding next valid actor.`);
        handleNextTurn(); 
        return;
    }
    if (!currentOrblingActor && turnQueue.length > 0) { // Check turnQueue.length > 0 to avoid issues during init
      console.error("Current Orbling is undefined in turn effect. TurnQueue:", turnQueue, "Index:", currentTurnIndex, "Finding next valid actor.");
      handleNextTurn(); 
      return;
    }
     if (!currentOrblingActor && turnQueue.length === 0 && !gameOver) { // Initializing or empty queue not game over
        return;
    }


    if (currentOrblingActor && currentOrblingActor.currentHp <= 0) { // Actor is defined but defeated
      handleNextTurn(); 
      return;
    }
    
    // If we reach here, currentOrblingActor is defined and alive.
    // It's either:
    // 1. Player's turn AND they ARE targeting (isTargeting = true)
    // 2. Enemy's turn
    // Log turn if it hasn't been logged by the player block above or if it's a new enemy
    if (currentOrblingActor && (!currentOrblingActor.isPlayer || (currentOrblingActor.isPlayer && isTargeting))) {
         // Avoid double logging if player's turn was just announced
        if (!activePlayerOrbling || activePlayerOrbling.id !== currentOrblingActor.id || !currentOrblingActor.isPlayer) {
            // addLogMessage(`It's ${currentOrblingActor.name}'s turn (processing action/enemy).`);
        }
    }


    if (currentOrblingActor.isPlayer) { // Player is targeting
      setActivePlayerOrbling(currentOrblingActor);
      setShowActionButtons(false); // Hide buttons while targeting
    } else { // Enemy's turn
      setActivePlayerOrbling(null);
      setShowActionButtons(false);
      // Log enemy turn here as the player-specific log won't catch it
      addLogMessage(`It's ${currentOrblingActor.name}'s turn.`);
      
      const enemyActionTimeout = setTimeout(() => {
        const potentiallyRefreshedEnemyActor = turnQueue.find(o => o.id === currentOrblingActor.id); // Find by ID from fresh queue
        
        if (
            !gameOver && 
            potentiallyRefreshedEnemyActor && 
            potentiallyRefreshedEnemyActor.currentHp > 0 
        ) {
            handleEnemyTurn(potentiallyRefreshedEnemyActor);
        } else if (!gameOver) {
            handleNextTurn();
        }
      }, 1200); 
      return () => clearTimeout(enemyActionTimeout);
    }
  }, [currentTurnIndex, turnQueue, gameOver, addLogMessage, handleEnemyTurn, handleNextTurn, isTargeting, activePlayerOrbling]);


  const onAttackClick = () => {
    if (!activePlayerOrbling || gameOver || isTargeting) return;
    setIsTargeting(true);
    setShowActionButtons(false);
    addLogMessage(`${activePlayerOrbling.name}, select a target to attack.`);
  };

  const onTargetSelect = (target: Orbling) => {
    if (!activePlayerOrbling || !isTargeting || target.currentHp <= 0 || gameOver || target.isPlayer) return;
    setSelectedTarget(target);
    handlePlayerAttack(activePlayerOrbling, target);
  };
  
  const currentActorForDisplay = !gameOver && turnQueue.length > 0 && currentTurnIndex < turnQueue.length ? turnQueue[currentTurnIndex] : null;
  const currentActorName = currentActorForDisplay?.name || "Someone";

  if (playerParty.length === 0 && enemyParty.length === 0 && !gameOver) { 
    return <div className="container mx-auto p-8 text-center">Initializing battle...</div>;
  }


  return (
    <div className="container mx-auto px-4 py-8 sm:py-12 lg:py-16">
      <PageHeader
        title="Battle Arena"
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
          <div className="relative min-h-[300px] bg-background border-2 border-dashed border-border rounded-lg flex items-center justify-between p-4 overflow-hidden">
            <div className="flex flex-col gap-2 sm:gap-3 z-10">
              {playerParty.map((orbling) => (
                <OrblingBattleCard 
                  key={`player-${orbling.id}`} 
                  orbling={orbling} 
                  isDefeated={orbling.currentHp <= 0}
                  isCurrentActor={currentActorForDisplay?.id === orbling.id && !gameOver}
                />
              ))}
            </div>
            
            <div className="absolute inset-0 flex flex-col items-center justify-center z-0">
                <div className="bg-card/70 p-3 rounded-lg shadow-md text-center">
                    <p className="font-headline text-xl mb-1">Round: {roundCount}</p>
                    <p className="text-xs font-semibold mb-1">Turn Order (Living):</p>
                    <div className="flex flex-col gap-0.5 text-xs">
                        {turnQueue.filter(o => o.currentHp > 0).map((o) => ( // Display only living orblings in turn order preview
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

            <div className="flex flex-col gap-2 sm:gap-3 z-10">
              {enemyParty.map((orbling) => (
                 <OrblingBattleCard 
                    key={`enemy-${orbling.id}`} 
                    orbling={orbling} 
                    isDefeated={orbling.currentHp <= 0}
                    isTargetable={isTargeting && activePlayerOrbling?.isPlayer === true && orbling.currentHp > 0 && !orbling.isPlayer && !gameOver}
                    isSelected={selectedTarget?.id === orbling.id && !gameOver}
                    onClick={() => onTargetSelect(orbling)}
                    isCurrentActor={currentActorForDisplay?.id === orbling.id && !gameOver}
                />
              ))}
            </div>
             <Image src="https://placehold.co/1200x400.png" alt="Battle Arena Background" layout="fill" objectFit="cover" className="opacity-20 -z-10" data-ai-hint="battle arena fantasy" />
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
                {activePlayerOrbling && !gameOver && !isTargeting ? `Your Turn: ${activePlayerOrbling.name}` : 
                 isTargeting && !gameOver && activePlayerOrbling ? `Targeting for ${activePlayerOrbling.name}...` : 
                 gameOver ? "Battle Over" : 
                 currentActorForDisplay && !currentActorForDisplay.isPlayer && !gameOver ? `Enemy Turn: ${currentActorForDisplay.name}`:
                 "Awaiting Action"}
            </CardTitle>
            <CardDescription>
              {showActionButtons && activePlayerOrbling && !gameOver ? "Select an action for your Orbling." : 
               isTargeting && !gameOver && activePlayerOrbling ? `Choose an enemy for ${activePlayerOrbling?.name} to attack.` :
               gameOver ? (gameOver === "player_win" ? "Congratulations!" : "Better luck next time!") :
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

      <section className="mt-12">
        <h3 className="font-headline text-2xl font-semibold mb-4 text-center md:text-left">Core Battle Mechanics (GDD)</h3>
        <ul className="list-disc list-inside space-y-2 text-muted-foreground bg-card p-6 rounded-lg shadow">
          <li>Turn order determined by Speed (SPD) stat. (Implemented)</li>
          <li>Physical damage (ATK vs DEF) and Magical damage (MATK vs MDEF). (Basic ATK vs DEF Implemented)</li>
          <li>Distinct skill sets for Roles (e.g., Melee Striker: high single-target; Ranged Striker: multi-hit, status; Magical Striker: AoE, utility). (Foundation laid)</li>
          <li>XP and RP shared equally among all 3 active party members after victory. (To be implemented)</li>
          <li>Skills unlocked via RP in Role Core's linear skill tree. (To be implemented)</li>
          <li>Status effects and buffs/debuffs. (To be implemented)</li>
          <li>Enemy Orbling AI with role-specific behaviors and drops. (Basic AI Implemented)</li>
          <li>Victory/Defeat screens and rewards (Gold, Materials). (Victory/Defeat state Implemented)</li>
        </ul>
      </section>
    </div>
  );
}
    

    