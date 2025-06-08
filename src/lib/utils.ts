
import React from 'react';
import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"
import ReactDOMServer from 'react-dom/server';
import { BaseOrblingSvg } from '@/components/orbling/BaseOrblingSvg';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function downloadBaseOrblingAsPng(filename: string = 'base_orbling.png', width: number = 256, height: number = 256) {
  const svgString = ReactDOMServer.renderToStaticMarkup(
    React.createElement(BaseOrblingSvg, { width: width, height: height })
  );

  const img = new Image();
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  if (!ctx) {
    console.error("Could not get canvas context for PNG generation.");
    alert("Error: Could not prepare image for download.");
    return;
  }

  const svgBlob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(svgBlob);

  img.onload = () => {
    ctx.drawImage(img, 0, 0, width, height);
    URL.revokeObjectURL(url); 

    const pngUrl = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = pngUrl;
    a.download = filename;
    document.body.appendChild(a); 
    a.click();
    document.body.removeChild(a);
  };

  img.onerror = (e) => {
    console.error("Error loading SVG into image element for PNG conversion:", e);
    alert("Error: Could not load SVG for image conversion.");
    URL.revokeObjectURL(url);
  };

  img.src = url;
}
