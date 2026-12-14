import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  Dimensions,
  Keyboard,
  Platform,
  ScrollView,
  TextInput,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollViewProps,
  type StyleProp,
  type ViewStyle,
} from "react-native";

interface KeyboardScrollContextValue {
  notifyInputFocused: () => void;
}

const KeyboardScrollContext = createContext<KeyboardScrollContextValue | null>(
  null
);

export function useKeyboardScrollContext(): KeyboardScrollContextValue | null {
  return useContext(KeyboardScrollContext);
}

export interface KeyboardScrollViewProps extends ScrollViewProps {
  /** Base bottom padding when the keyboard is closed (defaults to 64). */
  basePaddingBottom?: number;
  /** Extra breathing room above the top of the keyboard (defaults to 110 so nearby Save buttons stay visible too). */
  extraKeyboardSpace?: number;
}

export const KeyboardScrollView = React.forwardRef<
  React.ComponentRef<typeof ScrollView>,
  KeyboardScrollViewProps
>(function KeyboardScrollView(
  {
    basePaddingBottom = 64,
    extraKeyboardSpace = 110,
    contentContainerStyle,
    keyboardShouldPersistTaps = "handled",
    onScroll,
    children,
    ...props
  },
  forwardedRef
) {
  const innerRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const scrollYRef = useRef(0);
  const kbTopYRef = useRef<number | null>(null);
  const scrollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [keyboardHeight, setKeyboardHeight] = useState(0);

  const setRefs = useCallback(
    (node: React.ComponentRef<typeof ScrollView> | null) => {
      innerRef.current = node;
      if (typeof forwardedRef === "function") {
        forwardedRef(node);
      } else if (forwardedRef) {
        forwardedRef.current = node;
      }
    },
    [forwardedRef]
  );

  const ensureFocusedInputVisible = useCallback(() => {
    const kbTopY = kbTopYRef.current;
    if (!kbTopY || !innerRef.current) return;

    const focused = TextInput.State.currentlyFocusedInput();
    if (!focused || typeof focused.measureInWindow !== "function") return;

    focused.measureInWindow((_x, y, _width, height) => {
      if (
        typeof y !== "number" ||
        typeof height !== "number" ||
        height <= 0 ||
        !innerRef.current
      ) {
        return;
      }

      const clearance = 88;
      const safeBottomY = kbTopY - clearance;
      const availableHeight = Math.max(120, safeBottomY - 72);

      // For very tall multiline editors (e.g. Raw JSON), keep the top of the box in view
      if (height > availableHeight) {
        if (y > safeBottomY - 56) {
          const delta = y - 96;
          innerRef.current.scrollTo({
            y: Math.max(0, scrollYRef.current + delta),
            animated: true,
          });
        }
        return;
      }

      const inputBottom = y + height;
      if (inputBottom > safeBottomY) {
        const delta = inputBottom - safeBottomY;
        innerRef.current.scrollTo({
          y: Math.max(0, scrollYRef.current + delta),
          animated: true,
        });
      }
    });
  }, []);

  const scheduleScrollCheck = useCallback(
    (delayMs = 85) => {
      if (scrollTimerRef.current) {
        clearTimeout(scrollTimerRef.current);
      }
      scrollTimerRef.current = setTimeout(() => {
        ensureFocusedInputVisible();
      }, delayMs);
    },
    [ensureFocusedInputVisible]
  );

  useEffect(() => {
    const showEvent =
      Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
    const hideEvent =
      Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";

    const showSub = Keyboard.addListener(showEvent, (e) => {
      const windowHeight = Dimensions.get("window").height;
      const h = Math.max(0, Math.round(e.endCoordinates.height));
      const topY =
        e.endCoordinates.screenY && e.endCoordinates.screenY > 0
          ? e.endCoordinates.screenY
          : windowHeight - h;

      kbTopYRef.current = topY;
      setKeyboardHeight(h);
      scheduleScrollCheck(90);
    });

    const hideSub = Keyboard.addListener(hideEvent, () => {
      kbTopYRef.current = null;
      setKeyboardHeight(0);
    });

    return () => {
      showSub.remove();
      hideSub.remove();
      if (scrollTimerRef.current) {
        clearTimeout(scrollTimerRef.current);
      }
    };
  }, [scheduleScrollCheck]);

  const handleScroll = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      scrollYRef.current = e.nativeEvent.contentOffset.y;
      onScroll?.(e);
    },
    [onScroll]
  );

  const notifyInputFocused = useCallback(() => {
    if (kbTopYRef.current !== null) {
      scheduleScrollCheck(75);
    }
  }, [scheduleScrollCheck]);

  const dynamicBottom =
    basePaddingBottom + (keyboardHeight > 0 ? keyboardHeight + extraKeyboardSpace : 0);

  const mergedContentStyle: StyleProp<ViewStyle> = [
    contentContainerStyle,
    { paddingBottom: dynamicBottom },
  ];

  return (
    <KeyboardScrollContext.Provider value={{ notifyInputFocused }}>
      <ScrollView
        ref={setRefs}
        keyboardShouldPersistTaps={keyboardShouldPersistTaps}
        scrollEventThrottle={16}
        onScroll={handleScroll}
        contentContainerStyle={mergedContentStyle}
        {...props}
      >
        {children}
      </ScrollView>
    </KeyboardScrollContext.Provider>
  );
});
