import type * as ExpoCrypto from 'expo-crypto';

/**
 * Text UUID v4 for every table id (CLAUDE.md: text UUIDs via expo-crypto).
 * Required lazily: the schema calls this as a column default, and drizzle-kit loads the schema in
 * plain Node where importing the Expo runtime throws.
 */
// eslint-disable-next-line @typescript-eslint/no-require-imports
export const newId = (): string => (require('expo-crypto') as typeof ExpoCrypto).randomUUID();
