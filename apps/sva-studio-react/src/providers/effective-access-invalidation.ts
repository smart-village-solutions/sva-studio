import { beginSessionAccessRevalidation, invalidateSessionAccessSnapshot } from '@sva/plugin-sdk';

type Listener = () => void;

let generation = 0;
let revalidationGeneration = 0;
let sessionCheckPending = false;
const listeners = new Set<Listener>();

export const getEffectiveAccessInvalidationGeneration = (): number => generation;
export const getEffectiveAccessRevalidationGeneration = (): number => revalidationGeneration;
export const isEffectiveAccessSessionCheckPending = (): boolean => sessionCheckPending;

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
  if (sessionCheckPending) return;
  revalidationGeneration += 1;
  beginSessionAccessRevalidation();
  notifyAccessChange();
};

export const revalidateEffectiveAccessAfterSessionCheck = (
  checkSession: () => Promise<boolean>
): void => {
  if (sessionCheckPending) return;
  sessionCheckPending = true;
  beginSessionAccessRevalidation();
  notifyAccessChange();

  const finish = (refreshed: boolean) => {
    sessionCheckPending = false;
    if (refreshed) requestEffectiveAccessRevalidation();
    else requestEffectiveAccessInvalidation();
  };
  void checkSession().then(finish, () => finish(false));
};
