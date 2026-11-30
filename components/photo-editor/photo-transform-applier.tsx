"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, type ReactNode } from "react";
import { readPhotoTransformsFromOverrides } from "@/lib/photo-transforms";
import { resolveTemplatePhotoEditorSpec } from "@/lib/photo-editor-registry";
import type { Invitation } from "@/lib/types";
import {
  applyPhotoTransformToDomTarget,
  discoverEditablePhotoTargets,
  type SavedInlineStyle,
} from "./photo-dom-utils";

type PublicApplierProps = {
  invitation: Invitation;
  children: ReactNode;
};

/**
 * Lightweight guest-only CSS photo transform applier.
 * Zero interactive overlay, zero Canva handles, zero postMessage listeners,
 * and zero editor stylesheet imported into public guest invitation bundles.
 */
export function PhotoTransformApplier({ invitation, children }: PublicApplierProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const origStylesRef = useRef<WeakMap<HTMLElement, SavedInlineStyle>>(new WeakMap());

  const transforms = useMemo(
    () => readPhotoTransformsFromOverrides(invitation.theme_overrides),
    [invitation.theme_overrides],
  );
  const spec = useMemo(
    () => resolveTemplatePhotoEditorSpec(invitation.template.slug, invitation.theme_overrides),
    [invitation.template.slug, invitation.theme_overrides],
  );

  useLayoutEffect(() => {
    const rootEl = rootRef.current;
    if (!rootEl) return;
    const targets = discoverEditablePhotoTargets(rootEl, invitation, spec);
    for (const target of targets) {
      applyPhotoTransformToDomTarget(target, transforms[target.slotId], origStylesRef.current);
    }
  }, [invitation, spec, transforms]);

  useEffect(() => {
    const rootEl = rootRef.current;
    if (!rootEl) return;

    let scheduled = false;
    const reapply = () => {
      scheduled = false;
      const targets = discoverEditablePhotoTargets(rootEl, invitation, spec);
      for (const target of targets) {
        applyPhotoTransformToDomTarget(target, transforms[target.slotId], origStylesRef.current);
      }
    };

    const observer = new MutationObserver(() => {
      if (!scheduled) {
        scheduled = true;
        window.requestAnimationFrame(reapply);
      }
    });

    observer.observe(rootEl, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["open", "hidden", "aria-hidden", "src"],
    });

    return () => observer.disconnect();
  }, [invitation, spec, transforms]);

  return (
    <div ref={rootRef} style={{ display: "contents" }}>
      {children}
    </div>
  );
}
