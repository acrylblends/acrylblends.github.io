export interface TourStep {
  target: string
  text: string
}
export const TOUR: readonly TourStep[]
export const BUDGET: number
export function budgetHolds(primaryControls: readonly unknown[]): boolean
