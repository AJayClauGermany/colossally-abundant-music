import type { PortType } from '../core/types';

export const wireColor = (t: PortType) => `var(--w-${t})`;
/** One colour per track, picked to stay apart in both themes. */
export const TRACKS = {
  light: ['#dd9b00', '#4351d3', '#c22a60', '#0b7d89', '#d4521d', '#2a8a4b', '#7d41b5', '#8a5b2c', '#3b84c4', '#a68a00', '#b04790', '#557a1c', '#5d6d7e'],
  dark: ['#ffc832', '#8e9bff', '#ff739f', '#46cfda', '#ff8a58', '#5fd88f', '#c08cf5', '#d8a778', '#76b9f2', '#e4d04a', '#ee8fd0', '#a5cf62', '#a9b8c6'],
};
export const trackColor = (i: number, dark: boolean) => TRACKS[dark ? 'dark' : 'light'][i % 13];
