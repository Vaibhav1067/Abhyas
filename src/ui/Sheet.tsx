import {
  BottomSheetBackdrop,
  type BottomSheetBackdropProps,
  BottomSheetModal,
  BottomSheetScrollView,
} from '@gorhom/bottom-sheet';
import { useFocusEffect } from 'expo-router';
import {
  type ReactNode,
  type Ref,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import { BackHandler, StyleSheet, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '@/theme/ThemeProvider';
import { bento, space } from '@/theme/tokens';

import { Headline } from './Text';

export type SheetRef = { present: () => void; dismiss: () => void };

function Backdrop(props: BottomSheetBackdropProps) {
  const { c } = useTheme();
  return (
    <BottomSheetBackdrop
      {...props}
      appearsOnIndex={0}
      disappearsOnIndex={-1}
      opacity={1}
      pressBehavior="close"
      style={[props.style, { backgroundColor: c.scrim }]}
    />
  );
}

type Props = {
  ref?: Ref<SheetRef>;
  /** a headline; its full stop takes the accent */
  title: string;
  children: ReactNode;
};

/**
 * Bottom sheet on the screen background, a plain dim behind it (no blur). As tall as its content, up
 * to the status bar; then it scrolls. Open with ref.present().
 */
export function Sheet({ ref, title, children }: Props) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();
  const inner = useRef<BottomSheetModal>(null);
  const [open, setOpenState] = useState(false);
  // mirrors `open` for cleanups: dismissing a sheet that is not open leaves the modal unable to present
  const openRef = useRef(false);
  const setOpen = useCallback((v: boolean) => {
    openRef.current = v;
    setOpenState(v);
  }, []);
  const close = useCallback(() => {
    if (openRef.current) inner.current?.dismiss();
  }, []);
  // open counts from present(), not from onChange, so back works while the sheet is still animating in
  useImperativeHandle(
    ref,
    () => ({
      present: () => {
        setOpen(true);
        inner.current?.present();
      },
      dismiss: () => inner.current?.dismiss(),
    }),
    [setOpen],
  );
  // the sheet lives at the app root: when its screen blurs or unmounts it must go too, or a stale
  // copy stays up with dead handlers
  useFocusEffect(useCallback(() => close, [close]));
  useEffect(() => close, [close]);
  // Android back closes the sheet first; otherwise it navigates away and leaves the sheet floating
  useEffect(() => {
    if (!open) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      inner.current?.dismiss();
      return true;
    });
    return () => sub.remove();
  }, [open]);

  return (
    <BottomSheetModal
      ref={inner}
      onChange={(index) => setOpen(index >= 0)}
      onDismiss={() => setOpen(false)}
      enableDynamicSizing
      topInset={insets.top}
      keyboardBehavior="interactive"
      keyboardBlurBehavior="restore"
      backdropComponent={Backdrop}
      animateOnMount={!reduceMotion}
      backgroundStyle={[styles.bg, { backgroundColor: c.bg }]}
      handleIndicatorStyle={[styles.grabber, { backgroundColor: c.ink }]}
    >
      <BottomSheetScrollView
        showsVerticalScrollIndicator={false}
        // a tap on a button acts at once instead of only closing the keyboard
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + space.lg }]}
      >
        <Headline variant="title">{title}</Headline>
        <View style={styles.body}>{children}</View>
      </BottomSheetScrollView>
    </BottomSheetModal>
  );
}

const styles = StyleSheet.create({
  bg: { borderTopLeftRadius: 28, borderTopRightRadius: 28 },
  grabber: { width: 40, height: 5, borderRadius: 3 },
  content: { paddingHorizontal: bento.side, paddingTop: space.xs },
  body: { marginTop: space.md },
});
