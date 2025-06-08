
import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"
// Removed: import { getBaseOrblingSvgString } from '@/actions/imageActions';
// Removed: import React from 'react';
// Removed: import ReactDOMServer from 'react-dom/server'; -> This was an error from previous attempts
// Removed: import { BaseOrblingSvg } from '@/components/orbling/BaseOrblingSvg'; -> This was an error from previous attempts

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export async function downloadBaseOrblingAsPng(filename: string = 'base_orbling.png', width: number = 256, height: number = 256) {
  let svgString: string;
  try {
    const response = await fetch(`/api/get-orbling-svg?width=${width}&height=${height}`);
    if (!response.ok) {
      const errorText = await response.text();
      console.error("API error response:", errorText);
      throw new Error(`Failed to fetch SVG: ${response.status} ${response.statusText}`);
    }
    svgString = await response.text();
  } catch (error) {
    console.error("Failed to retrieve SVG string from API:", error);
    alert("Error: Could not get SVG data. Please check the console for details.");
    return;
  }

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

  // Create a blob from the SVG string. Browsers are generally good at handling this.
  const svgBlob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(svgBlob);

  try {
    await new Promise<void>((resolve, reject) => {
      img.onload = () => {
        ctx.drawImage(img, 0, 0, width, height);
        URL.revokeObjectURL(url); // Clean up the blob URL

        const pngUrl = canvas.toDataURL('image/png');
        const a = document.createElement('a');
        a.href = pngUrl;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        resolve();
      };

      img.onerror = (e) => {
        console.error("Error loading SVG into image element for PNG conversion:", e);
        URL.revokeObjectURL(url); // Clean up the blob URL
        reject(new Error("Could not load SVG for image conversion. Check console for more details on SVG validity."));
      };
      img.src = url;
    });
  } catch (error) {
    console.error("Error during PNG generation or download:", error);
    alert(`Error during image processing: ${error instanceof Error ? error.message : "Unknown error"}`);
  }
}
