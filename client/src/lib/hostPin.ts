const SESSION_PIN_KEY = 'quizlive_host_pin';
const LEGACY_SESSION_PIN_KEY = 'kerstquiz_host_pin';

export function readStoredHostPin(): string | null {
  try {
    const current = sessionStorage.getItem(SESSION_PIN_KEY);
    if (current) return current;

    const legacy = sessionStorage.getItem(LEGACY_SESSION_PIN_KEY);
    if (legacy) {
      sessionStorage.setItem(SESSION_PIN_KEY, legacy);
      sessionStorage.removeItem(LEGACY_SESSION_PIN_KEY);
      return legacy;
    }
  } catch {
    // Ignore storage unavailability
  }
  return null;
}

export function writeStoredHostPin(pin: string): void {
  try {
    sessionStorage.setItem(SESSION_PIN_KEY, pin);
    sessionStorage.removeItem(LEGACY_SESSION_PIN_KEY);
  } catch {
    // Ignore storage unavailability
  }
}

export function clearStoredHostPin(): void {
  try {
    sessionStorage.removeItem(SESSION_PIN_KEY);
    sessionStorage.removeItem(LEGACY_SESSION_PIN_KEY);
  } catch {
    // Ignore storage unavailability
  }
}
