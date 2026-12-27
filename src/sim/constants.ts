/** Every number that shapes how a wick moves. Distances are in cells, times in ticks. */
export const TPS = 30;

export const BODY_H = 12;
/** Tallest ledge a walker steps onto without turning round. */
export const STEP_UP = 5;
/** Deepest ledge a walker steps down without starting to fall. */
export const STEP_DOWN = 4;

export const FALL_SPEED = 3;
export const DRIFT_SPEED = 1;
/** A longer drop than this puts a wick out, unless it drifts or lands on a bouncer. */
export const SAFE_FALL = 72;
/** A drifter opens after falling this far. */
export const DRIFT_AFTER = 14;

export const HATCH_OPENS = 40;
export const RUSH_INTERVAL = 7;

export const PLANKS = 12;
export const PLANK_TICKS = 14;
export const PLANK_LEN = 8;
export const PLANK_RUN = 4;
export const PLANK_RISE = 2;

export const TUNNEL_H = 14;
export const TUNNEL_REACH = 8;
export const DELVE_HALF_W = 5;
export const DIG_TICKS = 2;
export const CARVE_TICKS = 5;

export const POP_FUSE = 24;
export const POP_RADIUS = 19;

export const LAUNCH_VY = -5;
export const LAUNCH_VX = 2;
export const GRAVITY = 0.25;

/** How far a bright light reaches: a beacon, a lamp or an echo of a beacon. Glimmerstone is solid only inside it, and the dark gives way. */
export const LIGHT_RADIUS = 80;
