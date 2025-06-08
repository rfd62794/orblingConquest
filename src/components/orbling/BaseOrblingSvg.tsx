
import React from 'react';

interface BaseOrblingSvgProps extends React.SVGProps<SVGSVGElement> {
  baseFillColor?: string;
  baseStrokeColor?: string;
  eyeWhiteColor?: string;
  pupilColor?: string;
  mouthColor?: string;
}

export const BaseOrblingSvg: React.FC<BaseOrblingSvgProps> = ({
  baseFillColor = "#FFC1CC", // Light pink, as per user image
  baseStrokeColor = "#E7ADC0", // Darker pink stroke, as per user image
  eyeWhiteColor = "white",
  pupilColor = "black",
  mouthColor = "black",
  width = "64",
  height = "64",
  ...props
}) => (
  <svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg" width={width} height={height} {...props}>
    <title>Base Orbling</title>
    <desc>A pink circular creature with a single large eye and a small smile.</desc>
    <circle cx="32" cy="32" r="28" fill={baseFillColor} stroke={baseStrokeColor} strokeWidth="3" />
    <ellipse cx="32" cy="28" rx="12" ry="18" fill={eyeWhiteColor} />
    {/* Pupil slightly off-center to the left and down, like in the image */}
    <circle cx="29" cy="31" r="8" fill={pupilColor} /> 
    {/* Simple curve for mouth */}
    <path d="M26 48 Q32 52 38 48" stroke={mouthColor} strokeWidth="2.5" fill="none" strokeLinecap="round" />
  </svg>
);
