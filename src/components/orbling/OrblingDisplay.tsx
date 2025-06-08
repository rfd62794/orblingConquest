
import React from 'react';
import { BaseOrblingSvg } from './BaseOrblingSvg';
import { Icons } from '@/components/icons';
import { cn } from '@/lib/utils';
import type { PlayerOrbling } from '@/contexts/GameDataContext'; // For role prop typing

interface OrblingDisplayProps {
  orbling: Pick<PlayerOrbling, 'role' | 'name'>; // Pass role and name for accessibility
  className?: string;
  width?: number | string;
  height?: number | string;
  iconSize?: number | string;
}

const getRoleIconComponent = (role: string): React.ElementType | null => {
  const orblingRole = role.split(" ")[0];
  switch (orblingRole) {
    case "Knight": return Icons.Knight;
    case "Warrior": return Icons.Warrior;
    case "Archer": return Icons.Archer;
    case "Mage": return Icons.Mage;
    case "Cleric": return Icons.Cleric;
    case "Basic": return Icons.Orblings;
    default: return Icons.Orblings; // Fallback
  }
};

export const OrblingDisplay: React.FC<OrblingDisplayProps> = ({
  orbling,
  className,
  width = 64,
  height = 64,
  iconSize = "33%", // Percentage of the container width/height
}) => {
  const RoleIcon = getRoleIconComponent(orbling.role);

  // Calculate actual icon pixel size if iconSize is a percentage string
  let actualIconPixelSize = 16; // Default
  if (typeof iconSize === 'string' && iconSize.endsWith('%')) {
    const percentage = parseFloat(iconSize) / 100;
    actualIconPixelSize = Math.min(Number(width) * percentage, Number(height) * percentage);
  } else if (typeof iconSize === 'number') {
    actualIconPixelSize = iconSize;
  }


  return (
    <div
      className={cn(
        "relative rounded-md flex items-center justify-center group",
        className
      )}
      style={{ width, height }}
      aria-label={`${orbling.name} the ${orbling.role}`}
    >
      <BaseOrblingSvg width="100%" height="100%" />
      {RoleIcon && (
        <div className="absolute bottom-0 right-0 p-[2px] bg-card/80 rounded-tl-md shadow-md backdrop-blur-sm">
          <RoleIcon style={{ width: actualIconPixelSize, height: actualIconPixelSize }} className="text-foreground" />
        </div>
      )}
    </div>
  );
};
