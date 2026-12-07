import { z } from "zod";

export const claimTypeSchema = z.enum(["Pertukaran", "Dummy", "BER"]);
export const entityStatusSchema = z.enum(["active", "inactive"]);
export const userRoleSchema = z.enum(["admin", "staff"]);

export const loginSchema = z.object({
  email: z.string().trim().email("Valid email is required"),
  password: z.string().min(1, "Password is required"),
});

export const categorySchema = z.object({
  name: z.string().trim().min(2, "Category name is required").max(100),
  description: z.string().trim().max(300).optional().nullable(),
  status: entityStatusSchema.default("active"),
});

export const equipmentModelSchema = z.object({
  model_name: z.string().trim().min(2, "Model name is required").max(120),
  category_id: z.coerce.number().int().positive("Category is required"),
  is_ber_model: z.boolean().default(false),
  status: entityStatusSchema.default("active"),
});

export const componentSchema = z.object({
  code: z.string().trim().min(2, "Component code is required").max(40),
  name: z.string().trim().min(2, "Component name is required").max(150),
  category_id: z.coerce.number().int().positive("Category is required"),
  default_unit_price: z.coerce
    .number()
    .finite()
    .min(0, "Default unit price must be 0 or greater"),
  status: entityStatusSchema.default("active"),
});

export const yearlyAllocationSchema = z.object({
  component_id: z.coerce.number().int().positive("Component is required"),
  year: z.coerce.number().int().min(2000).max(2100),
  yearly_quantity: z.coerce.number().int().min(0, "Yearly quantity must be 0 or greater"),
  // BR-10: Negative source balance values are valid and preserved.
  source_balance: z.coerce.number().int("Source balance must be an integer"),
  notes: z.string().trim().max(300).optional().nullable(),
});

export const submitClaimSchema = z.object({
  claim_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Claim date must be YYYY-MM-DD"),
  component_id: z.coerce.number().int().positive("Component is required"),
  claim_type: claimTypeSchema,
  quantity: z.coerce
    .number()
    .int("Quantity must be an integer")
    .positive("Claim quantity must be greater than zero"),
  unit_price_override: z.coerce
    .number()
    .finite()
    .min(0, "Unit price must be non-negative")
    .optional(),
  notes: z.string().trim().max(500).optional().nullable(),
});

export const updateClaimSchema = z.object({
  action: z.enum(["correct", "cancel"]),
  claim_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  claim_type: claimTypeSchema.optional(),
  quantity: z.coerce.number().int().positive().optional(),
  unit_price_snapshot: z.coerce.number().finite().min(0).optional(),
  notes: z.string().trim().max(500).optional().nullable(),
  reason: z.string().trim().min(3, "Reason is required for auditability").max(300),
});

export const createUserSchema = z.object({
  full_name: z.string().trim().min(2, "Full name is required").max(120),
  email: z.string().trim().email("Valid email is required"),
  password: z.string().min(6, "Password must be at least 6 characters"),
  role: userRoleSchema,
  is_active: z.boolean().default(true),
});

export const updateUserSchema = z.object({
  full_name: z.string().trim().min(2).max(120).optional(),
  role: userRoleSchema.optional(),
  is_active: z.boolean().optional(),
  password: z.string().min(6).optional(),
});
