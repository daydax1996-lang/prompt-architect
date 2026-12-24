import type { ApiModel } from './api';

export interface CostInput {
  tokensIn: number;
  tokensOut: number;
  volume: number;
  batch?: boolean;
}

export interface ModelCost {
  model: ApiModel;
  perTaskUsd: number;
  totalUsd: number;
  inputUsd: number;
  outputUsd: number;
}

export function estimateCost(model: ApiModel, input: CostInput): ModelCost {
  const batchFactor = input.batch ? 0.5 : 1;
  const inputUsd = (input.tokensIn / 1e6) * model.pricing.inputPerM * batchFactor;
  const outputUsd = (input.tokensOut / 1e6) * model.pricing.outputPerM * batchFactor;
  const perTaskUsd = inputUsd + outputUsd;
  return {
    model,
    perTaskUsd,
    totalUsd: perTaskUsd * input.volume,
    inputUsd: inputUsd * input.volume,
    outputUsd: outputUsd * input.volume,
  };
}

/** Rough token estimate from a text (≈ 4 characters per token in FR/EN). */
export function estimateTokensFromText(text: string): { tokens: number; words: number } {
  const words = text.trim() ? text.trim().split(/\s+/).length : 0;
  return { tokens: Math.max(1, Math.round(text.length / 4)), words };
}

/** Median blended cost per task (USD) for a model, used to rank cost. */
export function blendedCostPerM(model: ApiModel): number {
  return (model.pricing.inputPerM + model.pricing.outputPerM) / 2;
}
