import { useState } from "react";
import type { Positions } from "@/domains/gateway-policy/lib/chain";
import type { PolicyScope } from "@/domains/gateway-policy/types";

export function usePolicyPositions(scope: PolicyScope | undefined) {
  const key = new URLSearchParams(scope).toString();
  const [previous, setPrevious] = useState(key);
  const [positions, setPositions] = useState<Positions>({});
  if (previous !== key) {
    setPrevious(key);
    setPositions({});
  }
  return [positions, setPositions] as const;
}
