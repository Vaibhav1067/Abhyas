/** The five sizes of the streak flame: spark, small, steady, tall, blaze (spec §10.1). */
const FROM = [3, 7, 14, 30];

/** 0 = spark … 4 = blaze. */
export const emberStage = (days: number) => FROM.filter((from) => days >= from).length;

/** [days, height of the fire] */
const HEAT: [number, number][] = [
  [0, 0.04],
  [1, 0.2],
  [3, 0.32],
  [7, 0.5],
  [14, 0.74],
  [30, 1],
];

/** How high the fire on Today burns (0–1): a little higher every day, all the way up at 30. */
export function fireHeat(days: number): number {
  const next = HEAT.findIndex(([d]) => d > days);
  if (next === -1) return 1;
  if (next === 0) return HEAT[0][1];
  const [[d0, h0], [d1, h1]] = [HEAT[next - 1], HEAT[next]];
  return h0 + ((days - d0) / (d1 - d0)) * (h1 - h0);
}
