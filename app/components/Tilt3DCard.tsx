"use client";

import {
  useCallback,
  useRef,
  type CSSProperties,
  type KeyboardEventHandler,
  type ReactNode,
  type Ref,
} from "react";
import { useTilt } from "@/hooks/useTilt";

function assignExternalRef<T>(externalRef: Ref<T> | undefined, node: T | null) {
  if (!externalRef) return;
  if (typeof externalRef === "function") {
    externalRef(node);
  } else {
    (externalRef as { current: T | null }).current = node;
  }
}

export function Tilt3DPanel({
  children,
  className = "",
  style,
  maxTilt = 2.5,
  scale = 1,
  ref,
}: {
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
  maxTilt?: number;
  scale?: number;
  ref?: Ref<HTMLDivElement>;
}) {
  const localRef = useRef<HTMLDivElement | null>(null);
  useTilt(localRef, maxTilt, scale);

  const setRefs = useCallback(
    (node: HTMLDivElement | null) => {
      localRef.current = node;
      assignExternalRef(ref, node);
    },
    [ref],
  );

  return (
    <div ref={setRefs} style={style} className={className}>
      {children}
    </div>
  );
}

export function Tilt3DPresetCard({
  children,
  className = "",
  style,
  onClick,
  onKeyDown,
  ariaPressed,
  maxTilt = 11,
  scale = 1.04,
  ref,
}: {
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
  onClick?: () => void;
  onKeyDown?: KeyboardEventHandler<HTMLDivElement>;
  ariaPressed?: boolean;
  maxTilt?: number;
  scale?: number;
  ref?: Ref<HTMLDivElement>;
}) {
  const localRef = useRef<HTMLDivElement | null>(null);
  useTilt(localRef, maxTilt, scale);

  const setRefs = useCallback(
    (node: HTMLDivElement | null) => {
      localRef.current = node;
      assignExternalRef(ref, node);
    },
    [ref],
  );

  return (
    <div
      ref={setRefs}
      role="button"
      tabIndex={0}
      aria-pressed={ariaPressed}
      style={style}
      onClick={onClick}
      onKeyDown={onKeyDown}
      className={className}
    >
      {children}
    </div>
  );
}
