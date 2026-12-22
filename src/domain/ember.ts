/** The five sizes of the streak flame: spark, small, steady, tall, blaze (spec §10.1). */
const FROM = [3, 7, 14, 30];

/** 0 = spark … 4 = blaze. */
export const emberStage = (days: number) => FROM.filter((from) => days >= from).length;
