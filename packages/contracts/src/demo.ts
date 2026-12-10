import { z } from 'zod';

/** `POST /api/v1/demo/camps` (US-23): the body is empty; the server generates everything. */
export const CreateDemoCampRequest = z.object({}).strict();

/** `POST /api/v1/public/demo-parent-link` (US-24): a Turnstile token, checked with `siteverify`. */
export const DemoParentLinkRequest = z.object({ turnstileToken: z.string().min(1).max(2048) }).strict();
export type DemoParentLinkRequest = z.infer<typeof DemoParentLinkRequest>;

export const DemoParentLinkResponse = z.object({ url: z.url() }).strict();
export type DemoParentLinkResponse = z.infer<typeof DemoParentLinkResponse>;
