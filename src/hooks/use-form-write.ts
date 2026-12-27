"use client";

import { unstable_rethrow } from "next/navigation";
import { useRef, useState, useTransition } from "react";

type Result = { saved?: boolean; formError?: string; uncertain?: boolean };

/** A lost create reply can only trigger a read. Require a new submit after a negative check. */
export function useFormWrite<T extends Result>(
  action: (previous: T, data: FormData) => Promise<T>,
  initial: T,
  onSuccess?: (result: T) => void,
) {
  const [state, setState] = useState(initial);
  const [pending, start] = useTransition();
  const busy = useRef(false);
  const unresolved = useRef<FormData | null>(null);

  function submit(data: FormData) {
    if (busy.current) return;
    busy.current = true;
    start(async () => {
      try {
        let result: T;
        if (unresolved.current) {
          const original = unresolved.current;
          result = await action(initial, original);
          const changed = Array.from(data).some(([key, value]) => original.get(key) !== value);
          if (result.saved && changed) {
            result = {
              ...initial,
              formError: "Your earlier save succeeded. These later edits are still in the form. Compare with the saved record.",
            };
          }
        } else {
          try {
            result = await action(initial, data);
          } catch (error) {
            unstable_rethrow(error);
            result = { ...initial, uncertain: true };
          }
          if (result.uncertain && data.has("draftToken")) {
            data.set("checkOnly", "yes");
            unresolved.current = data;
            result = await action(initial, data);
          }
        }
        if (!result.uncertain) unresolved.current = null;
        if (result.uncertain && !result.formError) throw new Error();
        setState(result);
        if (result.saved) onSuccess?.(result);
      } catch (error) {
        unstable_rethrow(error);
        setState({
          ...initial,
          formError: unresolved.current
            ? "Could not verify the save. Try again to check it before making changes."
            : "Could not verify this change. Compare with the saved record before retrying.",
        });
      } finally {
        busy.current = false;
      }
    });
  }

  return { state, pending, submit };
}
