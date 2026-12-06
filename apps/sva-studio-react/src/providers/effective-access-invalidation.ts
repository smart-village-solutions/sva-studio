import { beginSessionAccessRevalidation, invalidateSessionAccessSnapshot } from '@sva/plugin-sdk';

type Listener = () => void;

let generation = 0;
let revalidationGeneration = 0;
let pendingSessionCheck: Promise<void> | null = null;
const listeners = new Set<Listener>();

export const getEffectiveAccessInvalidationGeneration = (): number => generation;
export const getEffectiveAccessRevalidationGeneration = (): number => revalidationGeneration;
export const isEffectiveAccessSessionCheckPending = (): boolean => pendingSessionCheck !== null;
export const readPendingEffectiveAccessSessionCheck = (): Promise<void> | null =>
  pendingSessionCheck;

export const subscribeToEffectiveAccessInvalidation = (listener: Listener): (() => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

const notifyAccessChange = (): void => {
  for (const listener of listeners) {
    listener();
  }
};

export const requestEffectiveAccessInvalidation = (): void => {
  generation += 1;
  invalidateSessionAccessSnapshot();
  notifyAccessChange();
};

export const requestEffectiveAccessRevalidation = (): void => {
  if (pendingSessionCheck) return;
  revalidationGeneration += 1;
  beginSessionAccessRevalidation();
  notifyAccessChange();
};

export const revalidateEffectiveAccessAfterSessionCheck = (
  checkSession: () => Promise<boolean>
): void => {
  if (pendingSessionCheck) return;

  const finish = (refreshed: boolean) => {
    pendingSessionCheck = null;
    if (refreshed) requestEffectiveAccessRevalidation();
    else requestEffectiveAccessInvalidation();
  };
  pendingSessionCheck = Promise.resolve()
    .then(checkSession)
    .then(finish, () => finish(false));
  beginSessionAccessRevalidation();
  notifyAccessChange();
};
