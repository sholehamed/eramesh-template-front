/** Catalog offer amounts are positive whole Iranian rials. */
export const MAX_PLAN_PRICE = 1_000_000_000_000;

export function isValidPlanPrice(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 1 && value <= MAX_PLAN_PRICE;
}
