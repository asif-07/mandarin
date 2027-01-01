import { z } from "zod";

export const loginSchema = z.object({
  username: z
    .string()
    .trim()
    .toLowerCase()
    .min(1, "Enter your username")
    // A bare username, or a full email address for accounts that sign in with one.
    .regex(/^[a-z0-9._-]+(@[a-z0-9.-]+\.[a-z]{2,})?$/, "Enter your username or your email address"),
  password: z.string().min(1, "Enter your password"),
});

export type LoginInput = z.infer<typeof loginSchema>;
