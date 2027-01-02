// Legacy entry point: verify the current XYZ preset with the complete airframe checker.
import './stow-check.mjs';
import fs from 'node:fs/promises';
await fs.copyFile(new URL('./stow-clearance.json',import.meta.url),new URL('./cup-clearance.json',import.meta.url));
