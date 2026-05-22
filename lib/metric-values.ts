import type { GrowthAnalysis } from "@/lib/types";
import type { MetricDefinition, MetricKey } from "@/lib/settings";

export type MetricSource = {
  latest?: {
    views: number | null;
    likes: number | null;
    comments: number | null;
    shares: number | null;
    favorites: number | null;
    coins: number | null;
    danmaku: number | null;
  } | null;
  analysis: GrowthAnalysis;
};

export function getMetricValue(key: MetricKey, source: MetricSource, metricDefinitions: MetricDefinition[] = []) {
  const latest = source.latest;
  const analysis = source.analysis;
  switch (key) {
    case "views":
      return latest?.views ?? null;
    case "likes":
      return latest?.likes ?? null;
    case "comments":
      return latest?.comments ?? null;
    case "shares":
      return latest?.shares ?? null;
    case "favorites":
      return latest?.favorites ?? null;
    case "coins":
      return latest?.coins ?? null;
    case "danmaku":
      return latest?.danmaku ?? null;
    default:
      if (key in analysis) return (analysis as Record<string, unknown>)[key] as number | null;
      const definition = metricDefinitions.find((metric) => metric.key === key);
      if (definition?.custom && definition.expression) return evaluateMetricExpression(definition.expression, source);
      return null;
  }
}

export function buildMetricContext(source: MetricSource) {
  const latest = source.latest;
  const analysis = source.analysis;
  return {
    views: latest?.views ?? 0,
    likes: latest?.likes ?? 0,
    comments: latest?.comments ?? 0,
    shares: latest?.shares ?? 0,
    favorites: latest?.favorites ?? 0,
    coins: latest?.coins ?? 0,
    danmaku: latest?.danmaku ?? 0,
    ...Object.fromEntries(
      Object.entries(analysis).filter(([, value]) => typeof value === "number" || value === null)
    )
  } as Record<string, number | null>;
}

export function evaluateMetricExpression(expression: string, source: MetricSource) {
  const context = buildMetricContext(source);
  const tokens = tokenize(expression);
  if (!tokens.length) return null;
  const output: string[] = [];
  const operators: string[] = [];
  const precedence: Record<string, number> = { "+": 1, "-": 1, "*": 2, "/": 2 };

  for (const token of tokens) {
    if (isNumberToken(token) || isIdentifierToken(token)) {
      output.push(token);
    } else if (token in precedence) {
      while (operators.at(-1) && operators.at(-1)! in precedence && precedence[operators.at(-1)!] >= precedence[token]) {
        output.push(operators.pop()!);
      }
      operators.push(token);
    } else if (token === "(") {
      operators.push(token);
    } else if (token === ")") {
      while (operators.length && operators.at(-1) !== "(") output.push(operators.pop()!);
      if (operators.pop() !== "(") return null;
    } else {
      return null;
    }
  }

  while (operators.length) {
    const operator = operators.pop()!;
    if (operator === "(" || operator === ")") return null;
    output.push(operator);
  }

  const stack: number[] = [];
  for (const token of output) {
    if (isNumberToken(token)) {
      stack.push(Number(token));
      continue;
    }
    if (isIdentifierToken(token)) {
      stack.push(Number(context[token] ?? 0));
      continue;
    }
    const right = stack.pop();
    const left = stack.pop();
    if (left === undefined || right === undefined) return null;
    if (token === "+") stack.push(left + right);
    if (token === "-") stack.push(left - right);
    if (token === "*") stack.push(left * right);
    if (token === "/") stack.push(right === 0 ? 0 : left / right);
  }

  const value = stack.length === 1 ? stack[0] : null;
  return Number.isFinite(value) ? value : null;
}

function tokenize(expression: string) {
  return expression.match(/[A-Za-z_][A-Za-z0-9_]*|\d+(?:\.\d+)?|[()+\-*/]/g) ?? [];
}

function isNumberToken(token: string) {
  return /^\d+(?:\.\d+)?$/.test(token);
}

function isIdentifierToken(token: string) {
  return /^[A-Za-z_][A-Za-z0-9_]*$/.test(token);
}
