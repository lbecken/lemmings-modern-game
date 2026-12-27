import type { Job, WorldId } from '../sim/types';

export type RGB = [number, number, number];
export const hex = (s: string): RGB => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16) / 255) as RGB;

/** Each job has its own lantern colour. Icons carry the same meaning for anyone who can't rely on colour. */
export const JOB_COLOR: Record<Job, string> = {
  climber: '#a9e25c',
  drifter: '#7ed4ff',
  beacon: '#ff7657',
  bridger: '#ffb52e',
  tunneler: '#c39bff',
  carver: '#ff8ccb',
  delver: '#4fe0bd',
  bouncer: '#f3ee62',
  popper: '#f4f4ff',
};
export const PLAIN = '#ffd08a';

export interface Theme {
  /** Backlight, then paper layers from far to near. */
  glow: string;
  sky: string;
  layers: [string, string, string];
  /** Terrain sheets from the cut edge inwards. */
  sheets: [string, string, string, string];
  top: string;
  rock: string;
  plank: string;
  water: string;
  scraps: string[];
  /** 0..1: how much darker than usual it is before anyone gets home. */
  night?: number;
}

export const THEMES: Record<WorldId, Theme> = {
  fern: {
    glow: '#f6f3c0',
    sky: '#a5dcb2',
    layers: ['#7cc5a2', '#4a9d88', '#2a7470'],
    sheets: ['#2f7d63', '#22655a', '#1a5051', '#133e44'],
    top: '#a0dd6c',
    rock: '#5b6b86',
    plank: '#f0c27a',
    water: '#2f8fb0',
    scraps: ['#2b6a5c', '#8ed16a', '#4a9d88', '#1f5450'],
  },
  kiln: {
    glow: '#fff0b8',
    sky: '#ffc389',
    layers: ['#f79a72', '#dc6a62', '#a94560'],
    sheets: ['#a23c58', '#823052', '#66254a', '#4d1b40'],
    top: '#ffab5e',
    rock: '#6f6a8e',
    plank: '#ffe0a3',
    water: '#d8433f',
    scraps: ['#8c3556', '#ffab5e', '#dc6a62', '#6d284d'],
  },
  glimmer: {
    glow: '#f3dcff',
    sky: '#b7a5f0',
    layers: ['#9180dd', '#6a5ac0', '#4b3f9c'],
    sheets: ['#4c3fa6', '#3d318b', '#302672', '#251d5b'],
    top: '#6fe0dc',
    rock: '#8a8fa8',
    plank: '#ffd9b0',
    water: '#1d9c9c',
    scraps: ['#40358c', '#6fe0dc', '#6a5ac0', '#322873'],
  },
  yester: {
    glow: '#ffeec2',
    sky: '#8fbbe6',
    layers: ['#6c9bd0', '#4672b0', '#2e5088'],
    sheets: ['#34588f', '#284678', '#1f3763', '#172a4f'],
    top: '#f2c868',
    rock: '#8790a6',
    plank: '#ffe2ad',
    water: '#2f7fb8',
    scraps: ['#2b4a7e', '#f2c868', '#4672b0', '#1f3763'],
    night: 0.42,
  },
};
