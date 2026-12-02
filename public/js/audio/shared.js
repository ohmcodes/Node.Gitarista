// One shared Synth (one AudioContext) for the whole app, so a chosen SoundFont applies everywhere.
import { Synth } from './synth.js';
export const synth = new Synth();
