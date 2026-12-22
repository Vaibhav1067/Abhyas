import { getLinkingURL } from 'expo-linking';

/**
 * When Android has killed the app in the background, a tapped widget arrives as a new intent on the
 * old task, and the first path the router reads is still the old one. expo-linking has the new link.
 */
export const redirectSystemPath = ({ path, initial }: { path: string; initial: boolean }) =>
  initial ? (getLinkingURL() ?? path) : path;
