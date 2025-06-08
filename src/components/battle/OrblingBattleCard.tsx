
"use client";

import React, { useRef } from "react";
import { Card } from "@/components/ui/card";
import { Icons } from "@/components/icons";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { EditableName, type EditableNameHandles } from "@/components/ui/editable-name";
import { ConditionalImage } from "@/components/ui/conditional-image";
import type { Orbling as BattleOrbling } from "@/hooks/useBattleLogic";

// Helper to get role icon
const getRoleIcon = (role: string) => {
  const orblingRole = role.split(" ")[0]; // Handles "Basic Orbling"
  switch (orblingRole) {
    case "Knight": return <Icons.Knight className="h-4 w-4" />;
    case "Warrior": return <Icons.Warrior className="h-4 w-4" />;
    case "Archer": return <Icons.Archer className="h-4 w-4" />;
    case "Mage": return <Icons.Mage className="h-4 w-4" />;
    case "Cleric": return <Icons.Cleric className="h-4 w-4" />;
    case "Basic": return <Icons.Orblings className="h-4 w-4" />; // For "Basic Orbling"
    default: return <Icons.Orblings className="h-4 w-4" />; // Fallback
  }
};

export interface OrblingBattleCardProps {
  orbling: BattleOrbling;
  onClick?: () => void;
  isSelected?: boolean;
  isTargetable?: boolean;
  isDefeated?: boolean;
  isCurrentActor?: boolean;
  updateOrblingName: (orblingId: number, newName: string) => void;
}

export function OrblingBattleCard({ orbling, onClick, isSelected, isTargetable, isDefeated, isCurrentActor, updateOrblingName }: OrblingBattleCardProps) {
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
          <Progress value={(orbling.currentHp / orbling.maxHp) * 100} className="h-1" indicatorClassName={orbling.isPlayer ? "bg-green-500" : "bg-red-500"} />
          <div className="flex items-center justify-between"><span>MP:</span><span>{orbling.currentMp}/{orbling.maxMp}</span></div>
          <Progress value={(orbling.currentMp / orbling.maxMp) * 100} className="h-1 bg-blue-500/50" indicatorClassName="bg-blue-500" />
        </div>
        {isDefeated && <p className="text-xs text-destructive-foreground mt-1 bg-destructive/80 px-1 rounded-sm">Defeated</p>}
      </div>
    </Card>
  )
}

