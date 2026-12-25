export const TEXT_MAX_LENGTH = 5000;
/** At 0.3 and lower the model can speak nonsense. The servers in `scripts/` hold the same minimum. */
export const TEMPERATURE_MIN = 0.5;
/** Price in euros per character; must match the Polar meter price. */
export const COST_PER_UNIT = 0.0003;
/** Generations an Organization may start per minute. */
export const GENERATIONS_PER_MINUTE = 20;
export const GENERATIONS_PAGE_SIZE = 30;
