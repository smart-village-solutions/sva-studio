import { beginSessionAccessRevalidation, invalidateSessionAccessSnapshot } from '@sva/plugin-sdk';

type Listener = () => void;

let generation = 0;
let revalidationGeneration = 0;
const listeners = new Set<Listener>();

export const getEffectiveAccessInvalidationGeneration = (): number => generation;
export const getEffectiveAccessRevalidationGeneration = (): number => revalidationGeneration;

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
  revalidationGeneration += 1;
  beginSessionAccessRevalidation();
  notifyAccessChange();
};
