export const COST_CEILING_CENTS = 200;

export interface CostEntry {
  step: string;
  costCents: number;
}

export function totalCost(entries: CostEntry[]): number {
  return entries.reduce((sum, e) => sum + e.costCents, 0);
}

export function exceedsCeiling(
  entries: CostEntry[],
  ceilingCents: number = COST_CEILING_CENTS,
): boolean {
  return totalCost(entries) > ceilingCents;
}

export function remainingBudget(
  entries: CostEntry[],
  ceilingCents: number = COST_CEILING_CENTS,
): number {
  return ceilingCents - totalCost(entries);
}

export function formatUsd(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}
