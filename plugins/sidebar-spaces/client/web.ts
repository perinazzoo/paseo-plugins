import { Platform } from "react-native";

// Only the slice of the DOM this module touches; the project builds without the DOM lib.
interface WebAnimation {
  startTime: number | null;
  cancel(): void;
}
interface AnimatableElement {
  animate(
    keyframes: Record<string, string[]>,
    options: { duration: number; easing: string; iterations: number },
  ): WebAnimation;
}

/**
 * Spins a view forever with the Web Animations API, as Paseo's own ring does. Every ring shares the
 * document-timeline epoch, so rings that mount later still turn in step. Returns the cleanup, or
 * null off the web or when the view is not a DOM element.
 */
export function spinForever(node: unknown, periodMs: number): (() => void) | null {
  if (Platform.OS !== "web" || !node || typeof (node as AnimatableElement).animate !== "function") return null;
  const animation = (node as AnimatableElement).animate(
    { transform: ["rotate(0deg)", "rotate(360deg)"] },
    { duration: periodMs, easing: "linear", iterations: Number.POSITIVE_INFINITY },
  );
  animation.startTime = 0;
  return () => animation.cancel();
}
