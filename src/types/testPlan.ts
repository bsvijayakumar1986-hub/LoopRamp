import { z } from "zod";

// ─── Load Profile Types ───────────────────────────────────────────────────────

export const LoadProfileTypeSchema = z.enum([
  "constant",
  "ramp_up",
  "step_up",
  "spike",
  "custom",
]);
export type LoadProfileType = z.infer<typeof LoadProfileTypeSchema>;

export const StageSchema = z.object({
  duration: z.string().regex(/^\d+[smh]$/, "Duration must be like '5m', '30s', or '1h'"),
  target: z.number().int().min(0).max(100_000),
});
export type Stage = z.infer<typeof StageSchema>;

export const LoadProfileSchema = z.object({
  type: LoadProfileTypeSchema,
  stages: z.array(StageSchema).min(1).max(50),
});
export type LoadProfile = z.infer<typeof LoadProfileSchema>;

// ─── Think Time ───────────────────────────────────────────────────────────────

export const ThinkTimeSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("fixed"), value: z.number().min(0).max(300_000) }),
  z.object({
    type: z.literal("random"),
    min: z.number().min(0),
    max: z.number().min(0),
  }),
  z.object({
    type: z.literal("gaussian"),
    mean: z.number().min(0),
    stddev: z.number().min(0),
  }),
]);
export type ThinkTime = z.infer<typeof ThinkTimeSchema>;

// ─── Assertions ───────────────────────────────────────────────────────────────

export const AssertionSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("status"), value: z.number().int().min(100).max(599) }),
  z.object({
    type: z.literal("responseTime"),
    operator: z.enum(["lt", "lte", "gt", "gte"]),
    value: z.number().min(0),
  }),
  z.object({
    type: z.literal("jsonPath"),
    path: z.string().min(1),
    operator: z.enum(["exists", "equals", "contains", "matches"]),
    value: z.string().optional(),
  }),
  z.object({
    type: z.literal("bodyContains"),
    value: z.string().min(1),
  }),
  z.object({
    type: z.literal("headerExists"),
    name: z.string().min(1),
  }),
]);
export type Assertion = z.infer<typeof AssertionSchema>;

// ─── Extraction ───────────────────────────────────────────────────────────────

export const ExtractionSchema = z.object({
  name: z.string().min(1).max(128).regex(/^[a-zA-Z_][a-zA-Z0-9_]*$/),
  type: z.enum(["jsonPath", "regex", "header"]),
  path: z.string().min(1),
});
export type Extraction = z.infer<typeof ExtractionSchema>;

// ─── Request Body ─────────────────────────────────────────────────────────────

export const RequestBodySchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("none") }),
  z.object({ type: z.literal("raw"), content: z.string() }),
  z.object({ type: z.literal("template"), template: z.string() }),
  z.object({ type: z.literal("file"), path: z.string() }),
]);
export type RequestBody = z.infer<typeof RequestBodySchema>;

// ─── Test Step ────────────────────────────────────────────────────────────────

export const HttpMethodSchema = z.enum(["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"]);
export type HttpMethod = z.infer<typeof HttpMethodSchema>;

export const TestStepSchema = z.object({
  name: z.string().min(1).max(256),
  method: HttpMethodSchema,
  path: z.string().min(1),
  headers: z.record(z.string()).optional(),
  body: RequestBodySchema.optional(),
  assertions: z.array(AssertionSchema).max(20).optional(),
  extract: z.array(ExtractionSchema).max(20).optional(),
});
export type TestStep = z.infer<typeof TestStepSchema>;

// ─── Scenario ─────────────────────────────────────────────────────────────────

export const ScenarioSchema = z.object({
  name: z.string().min(1).max(256),
  weight: z.number().int().min(1).max(100),
  thinkTime: ThinkTimeSchema.optional(),
  steps: z.array(TestStepSchema).min(1).max(100),
});
export type Scenario = z.infer<typeof ScenarioSchema>;

// ─── Data File ────────────────────────────────────────────────────────────────

export const DataFileSchema = z.object({
  name: z.string().min(1).max(128).regex(/^[a-zA-Z_][a-zA-Z0-9_]*$/),
  path: z.string().min(1),
  order: z.enum(["sequential", "random"]),
});
export type DataFile = z.infer<typeof DataFileSchema>;

// ─── Thresholds ───────────────────────────────────────────────────────────────

export const ThresholdSchema = z.object({
  operator: z.enum(["lt", "lte", "gt", "gte"]),
  value: z.number(),
});
export type Threshold = z.infer<typeof ThresholdSchema>;

export const ThresholdsSchema = z.object({
  errorRate: ThresholdSchema.optional(),
  p95ResponseTime: ThresholdSchema.optional(),
  p99ResponseTime: ThresholdSchema.optional(),
  minRps: ThresholdSchema.optional(),
});
export type Thresholds = z.infer<typeof ThresholdsSchema>;

// ─── Target Configuration ─────────────────────────────────────────────────────

export const TargetSchema = z.object({
  baseUrl: z.string().url(),
  defaultHeaders: z.record(z.string()).optional(),
  tlsVerify: z.boolean().default(true),
  timeout: z.number().int().min(1000).max(300_000).default(30_000),
});
export type Target = z.infer<typeof TargetSchema>;

// ─── Full Test Plan ───────────────────────────────────────────────────────────

export const TestPlanSchema = z.object({
  version: z.literal("1.0"),
  id: z.string().uuid(),
  name: z.string().min(1).max(256),
  description: z.string().max(2048).optional(),
  target: TargetSchema,
  loadProfile: LoadProfileSchema,
  scenarios: z.array(ScenarioSchema).min(1).max(50),
  dataFiles: z.array(DataFileSchema).max(20).optional(),
  thresholds: ThresholdsSchema.optional(),
  metadata: z
    .object({
      createdAt: z.number().int(),
      updatedAt: z.number().int(),
      tags: z.array(z.string().max(64)).max(20).optional(),
      aiGenerated: z.boolean().optional(),
      aiConfidence: z.number().min(0).max(1).optional(),
      aiAssumptions: z.array(z.string()).optional(),
    })
    .optional(),
});
export type TestPlan = z.infer<typeof TestPlanSchema>;
