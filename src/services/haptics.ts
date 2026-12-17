import * as Haptics from 'expo-haptics';

/** The whole haptic vocabulary (DESIGN.md "Motion & haptics"). Nothing fires on scroll. */
export const haptics = {
  /** stepper detents, tab changes */
  selection: () => void Haptics.selectionAsync(),
  /** tile presses */
  tap: () => void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light),
  /** a pour: food or water logged */
  pour: () => void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium),
  /** stickers, goals met, PRs */
  success: () => void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success),
};
