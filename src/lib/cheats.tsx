import { createContext } from 'react';
import type { Cheat } from './catalogueStatic';

// Null means client navigation still needs to load the catalogue; [] is loaded.
export const CheatsContext = createContext<Cheat[] | null>(null);
