import { useEffect } from "react";

let activeLockCount = 0;
let savedScrollY = 0;

function applyScrollLock() {
  if (typeof window === "undefined") return;
  savedScrollY = window.scrollY || window.pageYOffset || 0;

  document.body.style.position = "fixed";
  document.body.style.top = `-${savedScrollY}px`;
  document.body.style.left = "0";
  document.body.style.right = "0";
  document.body.style.width = "100%";
  document.body.style.overflow = "hidden";
  document.body.classList.add("modal-open");
  document.documentElement.classList.add("modal-open");
}

function releaseScrollLock() {
  if (typeof window === "undefined") return;
  const scrollTarget = savedScrollY;

  document.body.style.position = "";
  document.body.style.top = "";
  document.body.style.left = "";
  document.body.style.right = "";
  document.body.style.width = "";
  document.body.style.overflow = "";
  document.body.classList.remove("modal-open");
  document.documentElement.classList.remove("modal-open");

  try {
    window.scrollTo({ top: scrollTarget, left: 0, behavior: "instant" as ScrollBehavior });
  } catch {
    window.scrollTo(0, scrollTarget);
  }
}

/**
 * Globally reference-counted body scroll lock for modals and drawers.
 * Safe when multiple modals or parent+child components lock simultaneously.
 */
export function useBodyScrollLock(isLocked: boolean) {
  useEffect(() => {
    if (!isLocked || typeof window === "undefined") return;

    activeLockCount += 1;
    if (activeLockCount === 1) {
      applyScrollLock();
    }

    return () => {
      activeLockCount = Math.max(0, activeLockCount - 1);
      if (activeLockCount === 0) {
        releaseScrollLock();
      }
    };
  }, [isLocked]);
}
