import type { PixelFxEventPayload, PixelFxListener } from './types';
import type { PixelFxEventType } from './types';

const listeners = new Set<PixelFxListener>();

/**
 * Emit a PixelFX event to any mounted PixelFxStage (TV or Mobile).
 * Accepts either a full payload object or a shorthand event type string.
 */
export function emitPixelFx(event: PixelFxEventPayload | PixelFxEventType): void {
  const payload: PixelFxEventPayload = typeof event === 'string' ? { type: event } : event;
  listeners.forEach((listener) => {
    try {
      listener(payload);
    } catch {
      // Never let a VFX subscriber error break gameplay event dispatch
    }
  });
}

/**
 * Subscribe to live PixelFX events. Returns an unsubscribe cleanup callback.
 */
export function subscribePixelFx(cb: PixelFxListener): () => void {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

/**
 * Remove all registered PixelFX subscribers (primarily for test isolation).
 */
export function clearPixelFxListeners(): void {
  listeners.clear();
}
