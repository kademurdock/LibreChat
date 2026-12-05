interface MemoryAudience {
  user?: { id?: string };
  kadeOnBehalfOf?: { id?: string };
  kadeOnBehalfOfUnresolved?: boolean;
  /** Dec 5 2026: set by kadeLaneTrust.markUnverifiedPhone on a phone turn nobody is verified on. */
  kadeUnverifiedPhone?: boolean;
}

export function ownsPrivateMemory(request: MemoryAudience): boolean {
  if (!request.user?.id || request.kadeOnBehalfOfUnresolved === true) return false;
  /* Dec 5 2026: forged phone calls on the service seat named nobody and so read and wrote the
   * owner's own memory. A caller known only by caller ID owns no private memory. */
  if (request.kadeUnverifiedPhone === true) return false;
  const actingFor = request.kadeOnBehalfOf?.id;
  return !actingFor || String(actingFor) === String(request.user.id);
}
