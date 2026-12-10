// How components add up to a final grade, as configured by the school.
import type { Tx } from '../database/db.js';
import type { GradeComponent } from '../generated/prisma/client.js';

export type Scores = Partial<Record<GradeComponent, number>>;
export type Weights = Record<GradeComponent, number> | null;

export const DEFAULT_PASSING_SCORE = 75;

export const mean = (values: number[]) => (values.length ? Math.round(values.reduce((sum, value) => sum + value, 0) / values.length) : null);

/** Weights are shared out over the components entered so far; without weights every component counts equally. */
export function finalScore(scores: Scores, weights: Weights) {
  if (!weights) return mean(Object.values(scores));
  const entered = Object.entries(scores) as [GradeComponent, number][];
  const base = entered.reduce((sum, [component]) => sum + weights[component], 0);
  if (!base) return null;
  return Math.round(entered.reduce((sum, [component, score]) => sum + weights[component] * score, 0) / base);
}

export const withAverage = (scores: Scores, weights: Weights) => ({ ...scores, average: finalScore(scores, weights) });

export const predicate = (score: number) => (score >= 90 ? 'A' : score >= 80 ? 'B' : score >= 70 ? 'C' : 'D');

export async function gradingRules(tx: Tx, schoolId: string) {
  const settings = await tx.schoolSetting.findUnique({ where: { schoolId } });
  const weights: Weights =
    settings?.weightAssignment == null
      ? null
      : { ASSIGNMENT: settings.weightAssignment, DAILY: settings.weightDaily!, MIDTERM: settings.weightMidterm!, FINAL: settings.weightFinal! };
  return { weights, passingScore: settings?.passingScore ?? DEFAULT_PASSING_SCORE, reportSigner: settings?.reportSigner ?? null };
}
