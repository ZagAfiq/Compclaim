import crypto from "node:crypto";
import type { ClientSession, Db } from "mongodb";
import {
  calculateClaimAmount,
  calculateRemainingClaimable,
  calculateUtilization,
  calculateYearlyClaimable,
  extractClaimYear,
  roundRM,
  validateClaimRequest,
} from "./calculations";
import { getMongoClient, getMongoDb } from "./mongodb";
import { DomainError } from "./errors";
import type {
  AuditLogRecord,
  Category,
  ClaimHistoryRow,
  ClaimItemRecord,
  ClaimRecord,
  ClaimType,
  ComponentRecord,
  EquipmentModel,
  ImportBatchRecord,
  MonthlyComponentSummary,
  SystemSettingsMap,
  UserProfile,
  UserRole,
  YearlyAllocationRecord,
} from "./types";

const DEFAULT_SETTINGS: SystemSettingsMap = {
  staff_claim_visibility: "all",
  allow_staff_cancel_own: "false",
  claim_reference_prefix: "CLM",
  currency_code: "RM",
  low_balance_threshold_pct: "20",
};

interface CounterDoc {
  _id: string;
  seq: number;
}

interface ProfileDoc extends UserProfile {
  password_hash: string;
}

function nowIso(): string {
  return new Date().toISOString().replace("T", " ").slice(0, 19);
}

function hashPasswordInline(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function stripMongoId<T extends Record<string, unknown>>(doc: T): Omit<T, "_id"> {
  const copy = { ...doc };
  delete copy._id;
  return copy;
}

async function nextSequence(
  db: Db,
  name: string,
  session?: ClientSession
): Promise<number> {
  const result = await db
    .collection<CounterDoc>("counters")
    .findOneAndUpdate(
      { _id: name },
      { $inc: { seq: 1 } },
      { upsert: true, returnDocument: "after", session }
    );
  return result?.seq ?? 1;
}

declare global {
  // eslint-disable-next-line no-var
  var __compclaimInitPromise: Promise<void> | undefined;
}

async function ensureInitialized(): Promise<Db> {
  const db = await getMongoDb();
  if (!globalThis.__compclaimInitPromise) {
    globalThis.__compclaimInitPromise = (async () => {
      await ensureIndexes(db);
      await seedDatabaseIfEmpty(db);
    })().catch((err) => {
      globalThis.__compclaimInitPromise = undefined;
      throw err;
    });
  }
  await globalThis.__compclaimInitPromise;
  return db;
}

async function ensureIndexes(db: Db): Promise<void> {
  await Promise.all([
    db.collection("profiles").createIndex({ id: 1 }, { unique: true }),
    db.collection("profiles").createIndex({ email: 1 }, { unique: true }),
    db.collection("categories").createIndex({ id: 1 }, { unique: true }),
    db.collection("categories").createIndex({ name: 1 }, { unique: true }),
    db.collection("equipment_models").createIndex({ id: 1 }, { unique: true }),
    db
      .collection("equipment_models")
      .createIndex({ model_name: 1, category_id: 1 }, { unique: true }),
    db.collection("components").createIndex({ id: 1 }, { unique: true }),
    db.collection("components").createIndex({ code: 1 }, { unique: true }),
    db.collection("components").createIndex({ category_id: 1 }),
    db.collection("yearly_allocations").createIndex({ id: 1 }, { unique: true }),
    db
      .collection("yearly_allocations")
      .createIndex({ component_id: 1, year: 1 }, { unique: true }),
    db.collection("yearly_allocations").createIndex({ year: 1, component_id: 1 }),
    db.collection("claims").createIndex({ id: 1 }, { unique: true }),
    db.collection("claims").createIndex({ reference: 1 }, { unique: true }),
    db.collection("claims").createIndex({ claim_year: 1, claim_date: 1 }),
    db.collection("claims").createIndex({ created_by: 1 }),
    db.collection("claim_items").createIndex({ id: 1 }, { unique: true }),
    db.collection("claim_items").createIndex({ claim_id: 1 }),
    db.collection("claim_items").createIndex({ component_id: 1, claim_type: 1 }),
    db.collection("import_batches").createIndex({ id: 1 }, { unique: true }),
    db.collection("audit_logs").createIndex({ id: 1 }, { unique: true }),
    db.collection("audit_logs").createIndex({ created_at: -1, id: -1 }),
    db
      .collection("system_settings")
      .createIndex({ setting_key: 1 }, { unique: true }),
  ]);
}

async function seedDatabaseIfEmpty(db: Db): Promise<void> {
  const userCount = await db.collection("profiles").countDocuments();
  if (userCount > 0) return;

  const ts = nowIso();

  // Seed default settings
  await db.collection("system_settings").insertMany(
    Object.entries(DEFAULT_SETTINGS).map(([setting_key, setting_value]) => ({
      setting_key,
      setting_value,
    }))
  );

  // Seed users
  const adminId = await nextSequence(db, "profiles");
  const staffId = await nextSequence(db, "profiles");
  await db.collection<ProfileDoc>("profiles").insertMany([
    {
      id: adminId,
      full_name: "System Administrator",
      email: "admin@compclaim.local",
      password_hash: hashPasswordInline("Admin123!"),
      role: "admin",
      is_active: true,
      created_at: ts,
    },
    {
      id: staffId,
      full_name: "Ahmad Staff",
      email: "staff@compclaim.local",
      password_hash: hashPasswordInline("Staff123!"),
      role: "staff",
      is_active: true,
      created_at: ts,
    },
  ]);

  // Seed FR-03 initial categories
  const initialCategories = [
    ["Personal Computer", "Desktop workstation and PC replacement components"],
    ["Notebook", "Laptop and notebook hardware components"],
    ["Barcode Printer", "Thermal and industrial barcode printer components"],
    ["Printer", "Office laser and multifunction printer components"],
    ["Scanner", "Document and flatbed scanner components"],
    ["Barcode Scanner", "Handheld and fixed-mount barcode scanner parts"],
  ];
  const categoryIds: Record<string, number> = {};
  const categoryDocs: Category[] = [];
  for (const [name, description] of initialCategories) {
    const id = await nextSequence(db, "categories");
    categoryIds[name] = id;
    categoryDocs.push({
      id,
      name,
      description,
      status: "active",
      created_at: ts,
    });
  }
  await db.collection("categories").insertMany(categoryDocs);

  // Seed Equipment Models
  const modelSeeds: Array<[string, string, boolean]> = [
    ["HP ProDesk 400 G9", "Personal Computer", false],
    ["Dell OptiPlex 7010 (BER)", "Personal Computer", true],
    ["Lenovo ThinkPad L14 Gen 4", "Notebook", false],
    ["Zebra ZT411", "Barcode Printer", true],
    ["HP LaserJet Pro M404dn", "Printer", false],
    ["Honeywell Xenon 1950g", "Barcode Scanner", true],
  ];
  const modelDocs = [];
  for (const [model_name, catName, is_ber_model] of modelSeeds) {
    modelDocs.push({
      id: await nextSequence(db, "equipment_models"),
      model_name,
      category_id: categoryIds[catName],
      is_ber_model,
      status: "active",
      created_at: ts,
    });
  }
  await db.collection("equipment_models").insertMany(modelDocs);

  // Seed Components
  const compSeeds: Array<[string, string, string, number]> = [
    ["PC-SSD-512", "512GB NVMe SSD Drive", "Personal Computer", 245.0],
    ["PC-RAM-16G", "16GB DDR4 Memory Module", "Personal Computer", 180.0],
    ["NB-BAT-01", "Notebook 3-Cell Li-Ion Battery", "Notebook", 320.0],
    ["BP-PH-203", "Barcode Printhead 203dpi", "Barcode Printer", 1150.0],
    ["PR-FUS-01", "LaserJet Fuser Assembly", "Printer", 490.0],
    ["BS-CAB-USB", "Scanner USB Interface Cable", "Barcode Scanner", 65.0],
  ];
  const compIds: number[] = [];
  const compDocs = [];
  for (const [code, name, catName, default_unit_price] of compSeeds) {
    const id = await nextSequence(db, "components");
    compIds.push(id);
    compDocs.push({
      id,
      code,
      name,
      category_id: categoryIds[catName],
      default_unit_price,
      status: "active",
      created_at: ts,
      updated_at: ts,
    });
  }
  await db.collection("components").insertMany(compDocs);

  const [c1, c2, c3, c4, c5, c6] = compIds;

  // Seed 2026 Yearly Allocations
  const allocSeeds: Array<[number, number, number, number, string]> = [
    [c1, 2026, 400, 262, "PRD baseline example (Yearly Claimable = 138)"],
    [c2, 2026, 250, 90, "Standard PC memory allocation"],
    [c3, 2026, 120, -15, "Negative source balance carried forward (Claimable = 135)"],
    [c4, 2026, 45, 25, "Critical barcode printhead reserve"],
    [c5, 2026, 80, 30, "Printer maintenance allocation"],
    [c6, 2026, 300, 100, "Barcode scanner cables"],
  ];
  const allocDocs = [];
  for (const [component_id, year, yearly_quantity, source_balance, notes] of allocSeeds) {
    allocDocs.push({
      id: await nextSequence(db, "yearly_allocations"),
      component_id,
      year,
      yearly_quantity,
      source_balance,
      notes,
      created_at: ts,
      updated_at: ts,
    });
  }
  await db.collection("yearly_allocations").insertMany(allocDocs);

  // Seed sample 2026 claims
  const claimSeeds: Array<{
    reference: string;
    claim_date: string;
    notes: string;
    created_by: number;
    component_id: number;
    claim_type: ClaimType;
    quantity: number;
    unit_price: number;
  }> = [
    {
      reference: "CLM-2026-0001",
      claim_date: "2026-03-10",
      notes: "Q1 Pertukaran replacement",
      created_by: staffId,
      component_id: c1,
      claim_type: "Pertukaran",
      quantity: 10,
      unit_price: 245.0,
    },
    {
      reference: "CLM-2026-0002",
      claim_date: "2026-05-14",
      notes: "Dummy unit deployment",
      created_by: staffId,
      component_id: c1,
      claim_type: "Dummy",
      quantity: 5,
      unit_price: 245.0,
    },
    {
      reference: "CLM-2026-0003",
      claim_date: "2026-08-22",
      notes: "Beyond Economical Repair claim",
      created_by: adminId,
      component_id: c1,
      claim_type: "BER",
      quantity: 2,
      unit_price: 245.0,
    },
    {
      reference: "CLM-2026-0004",
      claim_date: "2026-10-05",
      notes: "Barcode printhead BER replacement",
      created_by: staffId,
      component_id: c4,
      claim_type: "BER",
      quantity: 16,
      unit_price: 1150.0,
    },
    {
      reference: "CLM-2026-0005",
      claim_date: "2026-11-18",
      notes: "Notebook battery Pertukaran",
      created_by: staffId,
      component_id: c3,
      claim_type: "Pertukaran",
      quantity: 20,
      unit_price: 320.0,
    },
  ];

  const claimDocs = [];
  const itemDocs = [];
  for (const s of claimSeeds) {
    const claimId = await nextSequence(db, "claims");
    claimDocs.push({
      id: claimId,
      reference: s.reference,
      claim_date: s.claim_date,
      claim_year: 2026,
      status: "active",
      notes: s.notes,
      created_by: s.created_by,
      cancelled_by: null,
      cancelled_at: null,
      cancellation_reason: null,
      created_at: ts,
      updated_at: ts,
    });
    itemDocs.push({
      id: await nextSequence(db, "claim_items"),
      claim_id: claimId,
      component_id: s.component_id,
      claim_type: s.claim_type,
      quantity: s.quantity,
      unit_price_snapshot: s.unit_price,
      total_amount: roundRM(s.quantity * s.unit_price),
    });
  }
  await db.collection("claims").insertMany(claimDocs);
  await db.collection("claim_items").insertMany(itemDocs);

  await writeAuditLog(db, {
    userId: adminId,
    userName: "System Administrator",
    action: "SYSTEM_SEED",
    recordType: "system",
    recordId: "initial",
    details: {
      message: "Initial master data, allocations, and baseline claims seeded in MongoDB Atlas",
    },
  });
}

export async function pingMongoDb(): Promise<{ ok: boolean; dbName: string }> {
  const db = await ensureInitialized();
  await db.command({ ping: 1 });
  return { ok: true, dbName: db.databaseName };
}

export async function writeAuditLog(
  db: Db,
  entry: {
    userId: number | null;
    userName: string;
    action: string;
    recordType: string;
    recordId: string;
    details?: Record<string, unknown>;
  },
  session?: ClientSession
): Promise<void> {
  const id = await nextSequence(db, "audit_logs", session);
  await db.collection("audit_logs").insertOne(
    {
      id,
      user_id: entry.userId,
      user_name: entry.userName,
      action: entry.action,
      record_type: entry.recordType,
      record_id: entry.recordId,
      details_json: entry.details ? JSON.stringify(entry.details) : null,
      created_at: nowIso(),
    },
    { session }
  );
}

// ==================== AUTH & USERS ====================

export async function authenticateUser(
  email: string,
  password: string
): Promise<UserProfile | null> {
  const db = await ensureInitialized();
  const row = await db.collection<ProfileDoc>("profiles").findOne({
    email: { $regex: `^${escapeRegex(email.trim())}$`, $options: "i" },
  });
  if (!row || !row.is_active) return null;
  const [salt, keyHex] = row.password_hash.split(":");
  if (!salt || !keyHex) return null;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(keyHex, "hex");
  if (derived.length !== keyBuf.length || !crypto.timingSafeEqual(derived, keyBuf)) {
    return null;
  }
  return {
    id: row.id,
    full_name: row.full_name,
    email: row.email,
    role: row.role,
    is_active: Boolean(row.is_active),
    created_at: row.created_at,
  };
}

export async function getUserById(id: number): Promise<UserProfile | null> {
  const db = await ensureInitialized();
  const row = await db
    .collection<ProfileDoc>("profiles")
    .findOne({ id }, { projection: { _id: 0, password_hash: 0 } });
  if (!row) return null;
  return {
    id: row.id,
    full_name: row.full_name,
    email: row.email,
    role: row.role,
    is_active: Boolean(row.is_active),
    created_at: row.created_at,
  };
}

export async function listUsers(): Promise<UserProfile[]> {
  const db = await ensureInitialized();
  const rows = await db
    .collection<ProfileDoc>("profiles")
    .find({}, { projection: { _id: 0, password_hash: 0 } })
    .sort({ id: 1 })
    .toArray();
  return rows.map((r) => ({ ...r, is_active: Boolean(r.is_active) }));
}

export async function createUser(
  input: {
    full_name: string;
    email: string;
    password: string;
    role: UserRole;
    is_active: boolean;
  },
  actor: UserProfile
): Promise<UserProfile> {
  const db = await ensureInitialized();
  const emailLower = input.email.toLowerCase();
  const existing = await db
    .collection("profiles")
    .findOne({ email: emailLower });
  if (existing) {
    throw new Error("UNIQUE constraint failed: email already exists");
  }
  const id = await nextSequence(db, "profiles");
  const doc: ProfileDoc = {
    id,
    full_name: input.full_name,
    email: emailLower,
    password_hash: hashPasswordInline(input.password),
    role: input.role,
    is_active: input.is_active,
    created_at: nowIso(),
  };
  await db.collection("profiles").insertOne(doc);
  await writeAuditLog(db, {
    userId: actor.id,
    userName: actor.full_name,
    action: "USER_CREATED",
    recordType: "profile",
    recordId: String(id),
    details: { email: emailLower, role: input.role },
  });
  return (await getUserById(id))!;
}

export async function updateUser(
  targetId: number,
  input: {
    full_name?: string;
    role?: UserRole;
    is_active?: boolean;
    password?: string;
  },
  actor: UserProfile
): Promise<UserProfile> {
  const db = await ensureInitialized();
  const client = await getMongoClient();

  if (targetId === actor.id) {
    if (input.is_active === false) {
      throw new DomainError("You cannot deactivate your own account.", 400, "SELF_ACTION");
    }
    if (input.role && input.role !== "admin") {
      throw new DomainError("You cannot remove your own Admin role.", 400, "SELF_ACTION");
    }
  }

  const session = client.startSession();
  let previousRole: UserRole = "staff";
  let previousActive = true;
  let nextRole: UserRole = "staff";
  let nextActive = true;

  try {
    await session.withTransaction(async () => {
      const existing = await db
        .collection<ProfileDoc>("profiles")
        .findOne({ id: targetId }, { session, projection: { _id: 0, password_hash: 0 } });
      if (!existing) {
        throw new DomainError("User not found", 404, "NOT_FOUND");
      }

      previousRole = existing.role;
      previousActive = Boolean(existing.is_active);

      const nextName = input.full_name ?? existing.full_name;
      nextRole = input.role ?? existing.role;
      nextActive = input.is_active ?? Boolean(existing.is_active);

      const wasActiveAdmin = existing.role === "admin" && Boolean(existing.is_active);
      const remainsActiveAdmin = nextRole === "admin" && nextActive;

      if (wasActiveAdmin && !remainsActiveAdmin) {
        // Serialize concurrent Admin roster mutations so the last active Admin is preserved.
        await db.collection<CounterDoc>("counters").findOneAndUpdate(
          { _id: "admin_roster_lock" },
          { $inc: { seq: 1 } },
          { upsert: true, session }
        );
        const otherActiveAdmins = await db
          .collection<ProfileDoc>("profiles")
          .countDocuments(
            { role: "admin", is_active: true, id: { $ne: targetId } },
            { session }
          );
        if (otherActiveAdmins === 0) {
          throw new DomainError(
            "Cannot deactivate or demote the last active Admin.",
            409,
            "LAST_ADMIN"
          );
        }
      }

      const updateSet: Partial<ProfileDoc> = {
        full_name: nextName,
        role: nextRole,
        is_active: nextActive,
      };
      if (input.password) {
        updateSet.password_hash = hashPasswordInline(input.password);
      }

      await db
        .collection<ProfileDoc>("profiles")
        .updateOne({ id: targetId }, { $set: updateSet }, { session });

      await writeAuditLog(
        db,
        {
          userId: actor.id,
          userName: actor.full_name,
          action:
            previousActive && !nextActive ? "USER_DEACTIVATED" : "USER_UPDATED",
          recordType: "profile",
          recordId: String(targetId),
          details: {
            email: existing.email,
            previous_role: previousRole,
            new_role: nextRole,
            previous_active: previousActive,
            new_active: nextActive,
          },
        },
        session
      );
    });
  } finally {
    await session.endSession();
  }

  return (await getUserById(targetId))!;
}

export async function deleteUser(
  targetId: number,
  actor: UserProfile
): Promise<void> {
  const db = await ensureInitialized();
  const client = await getMongoClient();

  if (targetId === actor.id) {
    throw new DomainError(
      "You cannot delete your own account.",
      400,
      "SELF_ACTION"
    );
  }

  const session = client.startSession();
  try {
    await session.withTransaction(async () => {
      const existing = await db
        .collection<ProfileDoc>("profiles")
        .findOne({ id: targetId }, { session, projection: { _id: 0, password_hash: 0 } });
      if (!existing) {
        throw new DomainError("User not found", 404, "NOT_FOUND");
      }

      if (existing.role === "admin" && Boolean(existing.is_active)) {
        await db.collection<CounterDoc>("counters").findOneAndUpdate(
          { _id: "admin_roster_lock" },
          { $inc: { seq: 1 } },
          { upsert: true, session }
        );
        const otherActiveAdmins = await db
          .collection<ProfileDoc>("profiles")
          .countDocuments(
            { role: "admin", is_active: true, id: { $ne: targetId } },
            { session }
          );
        if (otherActiveAdmins === 0) {
          throw new DomainError(
            "Cannot delete the last active Admin.",
            409,
            "LAST_ADMIN"
          );
        }
      }

      const [claimRefs, importRefs, auditRefs] = await Promise.all([
        db
          .collection("claims")
          .countDocuments(
            { $or: [{ created_by: targetId }, { cancelled_by: targetId }] },
            { session }
          ),
        db
          .collection("import_batches")
          .countDocuments({ uploaded_by: targetId }, { session }),
        db
          .collection("audit_logs")
          .countDocuments({ user_id: targetId }, { session }),
      ]);

      if (claimRefs > 0 || importRefs > 0 || auditRefs > 0) {
        throw new DomainError(
          `Cannot delete user "${existing.full_name}" because they are referenced by ${claimRefs} claim(s), ${importRefs} import batch(es), and ${auditRefs} audit log(s). You can deactivate their account instead.`,
          409,
          "HAS_DEPENDENCIES",
          true
        );
      }

      await db.collection("profiles").deleteOne({ id: targetId }, { session });
      await writeAuditLog(
        db,
        {
          userId: actor.id,
          userName: actor.full_name,
          action: "USER_DELETED",
          recordType: "profile",
          recordId: String(targetId),
          details: { full_name: existing.full_name, email: existing.email, role: existing.role },
        },
        session
      );
    });
  } finally {
    await session.endSession();
  }
}

// ==================== SETTINGS ====================

export async function getSettings(): Promise<SystemSettingsMap> {
  const db = await ensureInitialized();
  const rows = await db
    .collection<{ setting_key: string; setting_value: string }>(
      "system_settings"
    )
    .find({}, { projection: { _id: 0 } })
    .toArray();
  const map: SystemSettingsMap = { ...DEFAULT_SETTINGS };
  for (const row of rows) {
    if (row.setting_key in map) {
      (map as unknown as Record<string, string>)[row.setting_key] =
        row.setting_value;
    }
  }
  return map;
}

export async function updateSettings(
  updates: Partial<SystemSettingsMap>,
  actor: UserProfile
): Promise<SystemSettingsMap> {
  const db = await ensureInitialized();
  for (const [k, v] of Object.entries(updates)) {
    if (v !== undefined && k in DEFAULT_SETTINGS) {
      await db.collection("system_settings").updateOne(
        { setting_key: k },
        { $set: { setting_key: k, setting_value: String(v) } },
        { upsert: true }
      );
    }
  }
  await writeAuditLog(db, {
    userId: actor.id,
    userName: actor.full_name,
    action: "SETTINGS_UPDATED",
    recordType: "system_settings",
    recordId: "global",
    details: updates as Record<string, unknown>,
  });
  return getSettings();
}

// ==================== CATEGORIES ====================

export async function listCategories(onlyActive = false): Promise<Category[]> {
  const db = await ensureInitialized();
  const filter = onlyActive ? ({ status: "active" } as const) : {};
  const docs = await db
    .collection<Category>("categories")
    .find(filter, { projection: { _id: 0 } })
    .sort({ name: 1 })
    .toArray();
  return docs;
}

export async function createCategory(
  input: {
    name: string;
    description?: string | null;
    status: "active" | "inactive";
  },
  actor: UserProfile
): Promise<Category> {
  const db = await ensureInitialized();
  const dup = await db
    .collection("categories")
    .findOne({ name: input.name });
  if (dup) {
    throw new Error("UNIQUE constraint failed: category name already exists");
  }
  const id = await nextSequence(db, "categories");
  const doc: Category = {
    id,
    name: input.name,
    description: input.description ?? null,
    status: input.status,
    created_at: nowIso(),
  };
  await db.collection("categories").insertOne({ ...doc });
  await writeAuditLog(db, {
    userId: actor.id,
    userName: actor.full_name,
    action: "CATEGORY_CREATED",
    recordType: "category",
    recordId: String(id),
    details: input,
  });
  return doc;
}

export async function updateCategory(
  id: number,
  input: {
    name: string;
    description?: string | null;
    status: "active" | "inactive";
  },
  actor: UserProfile
): Promise<Category> {
  const db = await ensureInitialized();
  const existing = await db
    .collection<Category>("categories")
    .findOne({ id }, { projection: { _id: 0 } });
  if (!existing) throw new Error("Category not found");

  await db.collection("categories").updateOne(
    { id },
    {
      $set: {
        name: input.name,
        description: input.description ?? null,
        status: input.status,
      },
    }
  );
  await writeAuditLog(db, {
    userId: actor.id,
    userName: actor.full_name,
    action:
      existing.status === "active" && input.status === "inactive"
        ? "CATEGORY_DEACTIVATED"
        : "CATEGORY_UPDATED",
    recordType: "category",
    recordId: String(id),
    details: { before: existing, after: input },
  });
  return (await db
    .collection<Category>("categories")
    .findOne({ id }, { projection: { _id: 0 } }))!;
}

export async function deleteCategory(
  id: number,
  actor: UserProfile
): Promise<void> {
  const db = await ensureInitialized();
  const client = await getMongoClient();
  const session = client.startSession();

  try {
    await session.withTransaction(async () => {
      const existing = await db
        .collection<Category>("categories")
        .findOne({ id }, { session, projection: { _id: 0 } });
      if (!existing) {
        throw new DomainError("Category not found", 404, "NOT_FOUND");
      }

      const [compCount, modelCount] = await Promise.all([
        db
          .collection("components")
          .countDocuments({ category_id: id }, { session }),
        db
          .collection("equipment_models")
          .countDocuments({ category_id: id }, { session }),
      ]);

      if (compCount > 0 || modelCount > 0) {
        throw new DomainError(
          `Cannot delete category "${existing.name}" because it is referenced by ${compCount} component(s) and ${modelCount} equipment model(s). Deactivate it instead.`,
          409,
          "HAS_DEPENDENCIES",
          true
        );
      }

      await db.collection("categories").deleteOne({ id }, { session });
      await writeAuditLog(
        db,
        {
          userId: actor.id,
          userName: actor.full_name,
          action: "CATEGORY_DELETED",
          recordType: "category",
          recordId: String(id),
          details: { name: existing.name },
        },
        session
      );
    });
  } finally {
    await session.endSession();
  }
}

// ==================== EQUIPMENT MODELS ====================

export async function listEquipmentModels(): Promise<EquipmentModel[]> {
  const db = await ensureInitialized();
  const [models, categories] = await Promise.all([
    db
      .collection<EquipmentModel>("equipment_models")
      .find({}, { projection: { _id: 0 } })
      .sort({ model_name: 1 })
      .toArray(),
    db
      .collection<Category>("categories")
      .find({}, { projection: { _id: 0 } })
      .toArray(),
  ]);
  const catMap = new Map(categories.map((c) => [c.id, c.name]));
  return models.map((m) => ({
    ...m,
    category_name: catMap.get(m.category_id) || "",
    is_ber_model: Boolean(m.is_ber_model),
  }));
}

export async function createEquipmentModel(
  input: {
    model_name: string;
    category_id: number;
    is_ber_model: boolean;
    status: "active" | "inactive";
  },
  actor: UserProfile
): Promise<EquipmentModel> {
  const db = await ensureInitialized();
  const id = await nextSequence(db, "equipment_models");
  const doc: EquipmentModel = {
    id,
    model_name: input.model_name,
    category_id: input.category_id,
    is_ber_model: input.is_ber_model,
    status: input.status,
    created_at: nowIso(),
  };
  await db.collection("equipment_models").insertOne({ ...doc });
  await writeAuditLog(db, {
    userId: actor.id,
    userName: actor.full_name,
    action: "EQUIPMENT_MODEL_CREATED",
    recordType: "equipment_model",
    recordId: String(id),
    details: input,
  });
  const cat = await db
    .collection<Category>("categories")
    .findOne({ id: input.category_id });
  return { ...doc, category_name: cat?.name || "" };
}

export async function updateEquipmentModel(
  id: number,
  input: {
    model_name: string;
    category_id: number;
    is_ber_model: boolean;
    status: "active" | "inactive";
  },
  actor: UserProfile
): Promise<EquipmentModel> {
  const db = await ensureInitialized();
  const existing = await db
    .collection<EquipmentModel>("equipment_models")
    .findOne({ id }, { projection: { _id: 0 } });
  if (!existing) {
    throw new DomainError("Equipment model not found", 404, "NOT_FOUND");
  }
  await db.collection("equipment_models").updateOne(
    { id },
    {
      $set: {
        model_name: input.model_name,
        category_id: input.category_id,
        is_ber_model: input.is_ber_model,
        status: input.status,
      },
    }
  );
  await writeAuditLog(db, {
    userId: actor.id,
    userName: actor.full_name,
    action:
      existing.status === "active" && input.status === "inactive"
        ? "EQUIPMENT_MODEL_DEACTIVATED"
        : "EQUIPMENT_MODEL_UPDATED",
    recordType: "equipment_model",
    recordId: String(id),
    details: { before: existing, after: input },
  });
  const model = await db
    .collection<EquipmentModel>("equipment_models")
    .findOne({ id }, { projection: { _id: 0 } });
  const cat = model
    ? await db
        .collection<Category>("categories")
        .findOne({ id: model.category_id })
    : null;
  return {
    ...model!,
    category_name: cat?.name || "",
    is_ber_model: Boolean(model!.is_ber_model),
  };
}

export async function deleteEquipmentModel(
  id: number,
  actor: UserProfile
): Promise<void> {
  const db = await ensureInitialized();
  const client = await getMongoClient();
  const session = client.startSession();

  try {
    await session.withTransaction(async () => {
      const existing = await db
        .collection<EquipmentModel>("equipment_models")
        .findOne({ id }, { session, projection: { _id: 0 } });
      if (!existing) {
        throw new DomainError("Equipment model not found", 404, "NOT_FOUND");
      }

      const [compRefs, claimRefs, itemRefs] = await Promise.all([
        db
          .collection("components")
          .countDocuments({ equipment_model_id: id }, { session }),
        db
          .collection("claims")
          .countDocuments({ equipment_model_id: id }, { session }),
        db
          .collection("claim_items")
          .countDocuments({ equipment_model_id: id }, { session }),
      ]);

      const totalRefs = compRefs + claimRefs + itemRefs;
      if (totalRefs > 0) {
        throw new DomainError(
          `Cannot delete equipment model "${existing.model_name}" because it is referenced by ${totalRefs} record(s). Deactivate it instead.`,
          409,
          "HAS_DEPENDENCIES",
          true
        );
      }

      await db.collection("equipment_models").deleteOne({ id }, { session });
      await writeAuditLog(
        db,
        {
          userId: actor.id,
          userName: actor.full_name,
          action: "EQUIPMENT_MODEL_DELETED",
          recordType: "equipment_model",
          recordId: String(id),
          details: {
            model_name: existing.model_name,
            category_id: existing.category_id,
          },
        },
        session
      );
    });
  } finally {
    await session.endSession();
  }
}

// ==================== COMPONENTS ====================

export async function listComponents(filters?: {
  categoryId?: number;
  status?: "active" | "inactive";
  search?: string;
}): Promise<ComponentRecord[]> {
  const db = await ensureInitialized();
  const query: Record<string, unknown> = {};
  if (filters?.categoryId) query.category_id = filters.categoryId;
  if (filters?.status) query.status = filters.status;
  if (filters?.search) {
    const regex = new RegExp(escapeRegex(filters.search), "i");
    query.$or = [{ name: regex }, { code: regex }];
  }

  const [comps, cats] = await Promise.all([
    db
      .collection<ComponentRecord>("components")
      .find(query, { projection: { _id: 0 } })
      .sort({ name: 1 })
      .toArray(),
    db
      .collection<Category>("categories")
      .find({}, { projection: { _id: 0 } })
      .toArray(),
  ]);
  const catMap = new Map(cats.map((c) => [c.id, c.name]));
  return comps.map((c) => ({
    ...c,
    category_name: catMap.get(c.category_id) || "",
  }));
}

export async function getComponentById(
  id: number
): Promise<ComponentRecord | null> {
  const db = await ensureInitialized();
  const comp = await db
    .collection<ComponentRecord>("components")
    .findOne({ id }, { projection: { _id: 0 } });
  if (!comp) return null;
  const cat = await db
    .collection<Category>("categories")
    .findOne({ id: comp.category_id }, { projection: { _id: 0 } });
  return { ...comp, category_name: cat?.name || "" };
}

export async function createComponent(
  input: {
    code: string;
    name: string;
    category_id: number;
    default_unit_price: number;
    status: "active" | "inactive";
  },
  actor: UserProfile
): Promise<ComponentRecord> {
  const db = await ensureInitialized();
  const upperCode = input.code.toUpperCase();
  const dup = await db
    .collection("components")
    .findOne({ code: upperCode });
  if (dup) {
    throw new Error("UNIQUE constraint failed: component code already exists");
  }
  const id = await nextSequence(db, "components");
  const ts = nowIso();
  await db.collection("components").insertOne({
    id,
    code: upperCode,
    name: input.name,
    category_id: input.category_id,
    default_unit_price: roundRM(input.default_unit_price),
    status: input.status,
    created_at: ts,
    updated_at: ts,
  });
  await writeAuditLog(db, {
    userId: actor.id,
    userName: actor.full_name,
    action: "COMPONENT_CREATED",
    recordType: "component",
    recordId: String(id),
    details: input,
  });
  return (await getComponentById(id))!;
}

export async function updateComponent(
  id: number,
  input: {
    code: string;
    name: string;
    category_id: number;
    default_unit_price: number;
    status: "active" | "inactive";
  },
  actor: UserProfile
): Promise<ComponentRecord> {
  const db = await ensureInitialized();
  const existing = await getComponentById(id);
  if (!existing) throw new Error("Component not found");

  await db.collection("components").updateOne(
    { id },
    {
      $set: {
        code: input.code.toUpperCase(),
        name: input.name,
        category_id: input.category_id,
        default_unit_price: roundRM(input.default_unit_price),
        status: input.status,
        updated_at: nowIso(),
      },
    }
  );
  await writeAuditLog(db, {
    userId: actor.id,
    userName: actor.full_name,
    action:
      existing.status === "active" && input.status === "inactive"
        ? "COMPONENT_DEACTIVATED"
        : "COMPONENT_UPDATED",
    recordType: "component",
    recordId: String(id),
    details: { before: existing, after: input },
  });
  return (await getComponentById(id))!;
}

export async function deleteComponent(
  id: number,
  actor: UserProfile
): Promise<void> {
  const db = await ensureInitialized();
  const client = await getMongoClient();
  const session = client.startSession();

  try {
    await session.withTransaction(async () => {
      const existing = await db
        .collection<ComponentRecord>("components")
        .findOne({ id }, { session, projection: { _id: 0 } });
      if (!existing) {
        throw new DomainError("Component not found", 404, "NOT_FOUND");
      }

      const [allocCount, claimItemCount] = await Promise.all([
        db
          .collection("yearly_allocations")
          .countDocuments({ component_id: id }, { session }),
        db
          .collection("claim_items")
          .countDocuments({ component_id: id }, { session }),
      ]);

      if (allocCount > 0 || claimItemCount > 0) {
        throw new DomainError(
          `Cannot delete component "${existing.code} — ${existing.name}" because it is linked to ${allocCount} yearly allocation(s) and ${claimItemCount} claim item(s). Deactivate it instead.`,
          409,
          "HAS_DEPENDENCIES",
          true
        );
      }

      await db.collection("components").deleteOne({ id }, { session });
      await writeAuditLog(
        db,
        {
          userId: actor.id,
          userName: actor.full_name,
          action: "COMPONENT_DELETED",
          recordType: "component",
          recordId: String(id),
          details: { code: existing.code, name: existing.name },
        },
        session
      );
    });
  } finally {
    await session.endSession();
  }
}

// ==================== YEARLY ALLOCATIONS ====================

interface AllocationDoc {
  id: number;
  component_id: number;
  year: number;
  yearly_quantity: number;
  source_balance: number;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export async function listYearlyAllocations(filters?: {
  year?: number;
  categoryId?: number;
  componentId?: number;
}): Promise<YearlyAllocationRecord[]> {
  const db = await ensureInitialized();
  const allocQuery: Record<string, unknown> = {};
  if (filters?.year) allocQuery.year = filters.year;
  if (filters?.componentId) allocQuery.component_id = filters.componentId;

  const [allocs, comps, cats, activeClaims] = await Promise.all([
    db
      .collection<AllocationDoc>("yearly_allocations")
      .find(allocQuery, { projection: { _id: 0 } })
      .toArray(),
    db
      .collection<ComponentRecord>("components")
      .find({}, { projection: { _id: 0 } })
      .toArray(),
    db
      .collection<Category>("categories")
      .find({}, { projection: { _id: 0 } })
      .toArray(),
    db
      .collection<{ id: number; claim_year: number; status: string }>("claims")
      .find(
        filters?.year
          ? { claim_year: filters.year, status: "active" }
          : { status: "active" },
        { projection: { _id: 0, id: 1, claim_year: 1 } }
      )
      .toArray(),
  ]);

  const catMap = new Map(cats.map((c) => [c.id, c.name]));
  const compMap = new Map(comps.map((c) => [c.id, c]));

  const claimYearMap = new Map(activeClaims.map((c) => [c.id, c.claim_year]));
  const activeClaimIds = activeClaims.map((c) => c.id);

  const items =
    activeClaimIds.length > 0
      ? await db
          .collection<ClaimItemRecord>("claim_items")
          .find(
            { claim_id: { $in: activeClaimIds } },
            { projection: { _id: 0 } }
          )
          .toArray()
      : [];

  // Map: `${component_id}:${year}` -> breakdown
  const breakdownMap = new Map<
    string,
    { pertukaran: number; dummy: number; ber: number }
  >();
  for (const item of items) {
    const yr = claimYearMap.get(item.claim_id);
    if (!yr) continue;
    const key = `${item.component_id}:${yr}`;
    const bucket = breakdownMap.get(key) || {
      pertukaran: 0,
      dummy: 0,
      ber: 0,
    };
    if (item.claim_type === "Pertukaran") bucket.pertukaran += item.quantity;
    else if (item.claim_type === "Dummy") bucket.dummy += item.quantity;
    else if (item.claim_type === "BER") bucket.ber += item.quantity;
    breakdownMap.set(key, bucket);
  }

  const results: YearlyAllocationRecord[] = [];
  for (const a of allocs) {
    const comp = compMap.get(a.component_id);
    if (!comp) continue;
    if (filters?.categoryId && comp.category_id !== filters.categoryId) continue;

    const categoryName = catMap.get(comp.category_id) || "";
    const bucket = breakdownMap.get(`${a.component_id}:${a.year}`) || {
      pertukaran: 0,
      dummy: 0,
      ber: 0,
    };
    const totalClaimed = bucket.pertukaran + bucket.dummy + bucket.ber;
    const yearlyClaimable = calculateYearlyClaimable(
      a.yearly_quantity,
      a.source_balance
    );
    const remaining = calculateRemainingClaimable(
      yearlyClaimable,
      totalClaimed
    );
    const utilization = calculateUtilization(totalClaimed, yearlyClaimable);

    results.push({
      ...a,
      component_code: comp.code,
      component_name: comp.name,
      category_id: comp.category_id,
      category_name: categoryName,
      default_unit_price: comp.default_unit_price,
      component_status: comp.status,
      yearly_claimable: yearlyClaimable,
      pertukaran_claimed: bucket.pertukaran,
      dummy_claimed: bucket.dummy,
      ber_claimed: bucket.ber,
      total_claimed: totalClaimed,
      remaining_claimable: remaining,
      utilization_pct: utilization,
    });
  }

  results.sort((a, b) => {
    if (b.year !== a.year) return b.year - a.year;
    const catCmp = (a.category_name || "").localeCompare(b.category_name || "");
    if (catCmp !== 0) return catCmp;
    return (a.component_name || "").localeCompare(b.component_name || "");
  });

  return results;
}

export async function getAllocationForComponentYear(
  componentId: number,
  year: number
): Promise<YearlyAllocationRecord | null> {
  const list = await listYearlyAllocations({ componentId, year });
  return list[0] ?? null;
}

export async function createYearlyAllocation(
  input: {
    component_id: number;
    year: number;
    yearly_quantity: number;
    source_balance: number;
    notes?: string | null;
  },
  actor: UserProfile
): Promise<YearlyAllocationRecord> {
  const db = await ensureInitialized();
  const existing = await db
    .collection("yearly_allocations")
    .findOne({ component_id: input.component_id, year: input.year });
  if (existing) {
    throw new Error(
      `A yearly allocation already exists for this component in ${input.year}. Edit the existing allocation instead.`
    );
  }
  const id = await nextSequence(db, "yearly_allocations");
  const ts = nowIso();
  await db.collection("yearly_allocations").insertOne({
    id,
    component_id: input.component_id,
    year: input.year,
    yearly_quantity: input.yearly_quantity,
    source_balance: input.source_balance,
    notes: input.notes ?? null,
    created_at: ts,
    updated_at: ts,
  });
  await writeAuditLog(db, {
    userId: actor.id,
    userName: actor.full_name,
    action: "ALLOCATION_CREATED",
    recordType: "yearly_allocation",
    recordId: String(id),
    details: input,
  });
  return (await getAllocationForComponentYear(input.component_id, input.year))!;
}

export async function updateYearlyAllocation(
  id: number,
  input: {
    yearly_quantity: number;
    source_balance: number;
    notes?: string | null;
  },
  actor: UserProfile
): Promise<YearlyAllocationRecord> {
  const db = await ensureInitialized();
  const existing = await db
    .collection<AllocationDoc>("yearly_allocations")
    .findOne({ id }, { projection: { _id: 0 } });
  if (!existing) throw new Error("Yearly allocation not found");

  await db.collection("yearly_allocations").updateOne(
    { id },
    {
      $set: {
        yearly_quantity: input.yearly_quantity,
        source_balance: input.source_balance,
        notes: input.notes ?? null,
        updated_at: nowIso(),
      },
    }
  );
  await writeAuditLog(db, {
    userId: actor.id,
    userName: actor.full_name,
    action: "ALLOCATION_UPDATED",
    recordType: "yearly_allocation",
    recordId: String(id),
    details: { before: existing, after: input },
  });
  return (await getAllocationForComponentYear(
    existing.component_id,
    existing.year
  ))!;
}

export async function deleteYearlyAllocation(
  id: number,
  actor: UserProfile
): Promise<void> {
  const db = await ensureInitialized();
  const client = await getMongoClient();
  const session = client.startSession();

  try {
    await session.withTransaction(async () => {
      const existing = await db
        .collection<AllocationDoc>("yearly_allocations")
        .findOneAndUpdate(
          { id },
          { $set: { updated_at: nowIso() } },
          { session, returnDocument: "before", projection: { _id: 0 } }
        );

      if (!existing) {
        throw new DomainError("Yearly allocation not found", 404, "NOT_FOUND");
      }

      const yearClaims = await db
        .collection<{ id: number }>("claims")
        .find(
          { claim_year: existing.year },
          { session, projection: { _id: 0, id: 1 } }
        )
        .toArray();
      const yearClaimIds = yearClaims.map((c) => c.id);

      const dependentItems =
        yearClaimIds.length > 0
          ? await db.collection("claim_items").countDocuments(
              {
                component_id: existing.component_id,
                claim_id: { $in: yearClaimIds },
              },
              { session }
            )
          : 0;

      if (dependentItems > 0) {
        throw new DomainError(
          `Cannot delete yearly allocation for ${existing.year} because ${dependentItems} claim record(s) depend on it.`,
          409,
          "HAS_DEPENDENCIES",
          false
        );
      }

      await db.collection("yearly_allocations").deleteOne({ id }, { session });
      await writeAuditLog(
        db,
        {
          userId: actor.id,
          userName: actor.full_name,
          action: "ALLOCATION_DELETED",
          recordType: "yearly_allocation",
          recordId: String(id),
          details: {
            component_id: existing.component_id,
            year: existing.year,
            yearly_quantity: existing.yearly_quantity,
            source_balance: existing.source_balance,
          },
        },
        session
      );
    });
  } finally {
    await session.endSession();
  }
}

// ==================== CLAIMS (ATOMIC MONGODB TRANSACTIONS & AUDITABLE CORRECTIONS) ====================

async function nextClaimReference(
  db: Db,
  year: number,
  prefix: string,
  session?: ClientSession
): Promise<string> {
  const count = await db
    .collection("claims")
    .countDocuments({ claim_year: year }, { session });
  let seq = count + 1;
  while (true) {
    const candidate = `${prefix}-${year}-${String(seq).padStart(4, "0")}`;
    const dup = await db
      .collection("claims")
      .findOne({ reference: candidate }, { session, projection: { _id: 1 } });
    if (!dup) return candidate;
    seq += 1;
  }
}

export async function submitClaimAtomic(
  input: {
    claim_date: string;
    component_id: number;
    claim_type: ClaimType;
    quantity: number;
    unit_price_override?: number;
    notes?: string | null;
  },
  actor: UserProfile
): Promise<{ claim: ClaimRecord; remaining_after: number }> {
  const db = await ensureInitialized();
  const client = await getMongoClient();
  const claimYear = extractClaimYear(input.claim_date);

  const session = client.startSession();
  let createdClaimId = 0;
  let remainingAfter = 0;

  try {
    await session.withTransaction(async () => {
      const comp = await db
        .collection<ComponentRecord>("components")
        .findOne({ id: input.component_id }, { session, projection: { _id: 0 } });

      if (!comp) {
        throw new Error("Selected component does not exist.");
      }

      // Touch the component-year allocation inside the transaction so MongoDB Atlas
      // serializes concurrent submissions targeting the same allocation document (NFR-02, AC-08).
      const alloc = await db
        .collection<AllocationDoc>("yearly_allocations")
        .findOneAndUpdate(
          { component_id: input.component_id, year: claimYear },
          { $set: { updated_at: nowIso() } },
          { session, returnDocument: "after", projection: { _id: 0 } }
        );

      let remainingClaimable: number | null = null;
      if (alloc) {
        const yearlyClaimable = calculateYearlyClaimable(
          alloc.yearly_quantity,
          alloc.source_balance
        );
        const activeClaims = await db
          .collection<{ id: number }>("claims")
          .find(
            { claim_year: claimYear, status: "active" },
            { session, projection: { _id: 0, id: 1 } }
          )
          .toArray();
        const activeIds = activeClaims.map((c) => c.id);

        let totalClaimed = 0;
        if (activeIds.length > 0) {
          const itemRows = await db
            .collection<{ quantity: number }>("claim_items")
            .find(
              {
                component_id: input.component_id,
                claim_id: { $in: activeIds },
              },
              { session, projection: { _id: 0, quantity: 1 } }
            )
            .toArray();
          totalClaimed = itemRows.reduce((s, r) => s + r.quantity, 0);
        }

        remainingClaimable = calculateRemainingClaimable(
          yearlyClaimable,
          totalClaimed
        );
      }

      const validation = validateClaimRequest({
        quantity: input.quantity,
        remainingClaimable,
        componentActive: comp.status === "active",
        claimType: input.claim_type,
      });

      if (!validation.valid) {
        throw new Error(validation.error);
      }

      const unitPriceSnapshot = roundRM(
        input.unit_price_override !== undefined
          ? input.unit_price_override
          : comp.default_unit_price
      );
      const totalAmount = calculateClaimAmount(input.quantity, unitPriceSnapshot);

      const prefixDoc = await db
        .collection<{ setting_value: string }>("system_settings")
        .findOne({ setting_key: "claim_reference_prefix" }, { session });
      const prefix = prefixDoc?.setting_value || "CLM";
      const reference = await nextClaimReference(db, claimYear, prefix, session);

      const claimId = await nextSequence(db, "claims", session);
      const itemId = await nextSequence(db, "claim_items", session);
      const ts = nowIso();

      await db.collection("claims").insertOne(
        {
          id: claimId,
          reference,
          claim_date: input.claim_date,
          claim_year: claimYear,
          status: "active",
          notes: input.notes ?? null,
          created_by: actor.id,
          cancelled_by: null,
          cancelled_at: null,
          cancellation_reason: null,
          created_at: ts,
          updated_at: ts,
        },
        { session }
      );

      await db.collection("claim_items").insertOne(
        {
          id: itemId,
          claim_id: claimId,
          component_id: comp.id,
          claim_type: input.claim_type,
          quantity: input.quantity,
          unit_price_snapshot: unitPriceSnapshot,
          total_amount: totalAmount,
        },
        { session }
      );

      await writeAuditLog(
        db,
        {
          userId: actor.id,
          userName: actor.full_name,
          action: "CLAIM_SUBMITTED",
          recordType: "claim",
          recordId: String(claimId),
          details: {
            reference,
            claim_date: input.claim_date,
            component_id: comp.id,
            component_code: comp.code,
            claim_type: input.claim_type,
            quantity: input.quantity,
            unit_price_snapshot: unitPriceSnapshot,
            total_amount: totalAmount,
          },
        },
        session
      );

      createdClaimId = claimId;
      remainingAfter = remainingClaimable! - input.quantity;
    });
  } finally {
    await session.endSession();
  }

  return {
    claim: (await getClaimById(createdClaimId))!,
    remaining_after: remainingAfter,
  };
}

export async function getClaimById(claimId: number): Promise<ClaimRecord | null> {
  const db = await ensureInitialized();
  const claim = await db
    .collection<Omit<ClaimRecord, "items" | "created_by_name">>("claims")
    .findOne({ id: claimId }, { projection: { _id: 0 } });
  if (!claim) return null;

  const [creator, rawItems, comps, cats] = await Promise.all([
    db
      .collection<ProfileDoc>("profiles")
      .findOne({ id: claim.created_by }, { projection: { _id: 0, full_name: 1 } }),
    db
      .collection<{
        id: number;
        claim_id: number;
        component_id: number;
        claim_type: ClaimType;
        quantity: number;
        unit_price_snapshot: number;
        total_amount: number;
      }>("claim_items")
      .find({ claim_id: claimId }, { projection: { _id: 0 } })
      .sort({ id: 1 })
      .toArray(),
    db
      .collection<ComponentRecord>("components")
      .find({}, { projection: { _id: 0 } })
      .toArray(),
    db
      .collection<Category>("categories")
      .find({}, { projection: { _id: 0 } })
      .toArray(),
  ]);

  const compMap = new Map(comps.map((c) => [c.id, c]));
  const catMap = new Map(cats.map((c) => [c.id, c.name]));

  const items: ClaimItemRecord[] = rawItems.map((it) => {
    const comp = compMap.get(it.component_id);
    return {
      ...it,
      component_code: comp?.code || "",
      component_name: comp?.name || "",
      category_id: comp?.category_id || 0,
      category_name: comp ? catMap.get(comp.category_id) || "" : "",
    };
  });

  return {
    ...claim,
    created_by_name: creator?.full_name || "Unknown",
    items,
  };
}

export async function correctOrCancelClaimAtomic(
  claimId: number,
  input: {
    action: "correct" | "cancel";
    claim_date?: string;
    claim_type?: ClaimType;
    quantity?: number;
    unit_price_snapshot?: number;
    notes?: string | null;
    reason: string;
  },
  actor: UserProfile
): Promise<ClaimRecord> {
  const db = await ensureInitialized();
  const client = await getMongoClient();
  const session = client.startSession();

  try {
    await session.withTransaction(async () => {
      const existingClaim = await db
        .collection<Omit<ClaimRecord, "items" | "created_by_name">>("claims")
        .findOne({ id: claimId }, { session, projection: { _id: 0 } });
      if (!existingClaim) {
        throw new DomainError("Claim record not found.", 404, "NOT_FOUND");
      }

      const existingItems = await db
        .collection<{
          id: number;
          claim_id: number;
          component_id: number;
          claim_type: ClaimType;
          quantity: number;
          unit_price_snapshot: number;
          total_amount: number;
        }>("claim_items")
        .find({ claim_id: claimId }, { session, projection: { _id: 0 } })
        .sort({ id: 1 })
        .toArray();

      if (existingItems.length === 0) {
        throw new DomainError("Claim has no line items.", 400, "INVALID_CLAIM");
      }
      const item = existingItems[0];

      if (input.action === "cancel") {
        const ts = nowIso();
        // Conditional atomic update guarantees repeated or concurrent cancellations never execute twice.
        const cancelledClaim = await db
          .collection<Omit<ClaimRecord, "items" | "created_by_name">>("claims")
          .findOneAndUpdate(
            { id: claimId, status: "active" },
            {
              $set: {
                status: "cancelled",
                cancelled_by: actor.id,
                cancelled_at: ts,
                cancellation_reason: input.reason,
                updated_at: ts,
              },
            },
            { session, returnDocument: "before", projection: { _id: 0 } }
          );

        if (!cancelledClaim) {
          throw new DomainError("Claim is already cancelled.", 409, "ALREADY_CANCELLED");
        }

        await writeAuditLog(
          db,
          {
            userId: actor.id,
            userName: actor.full_name,
            action: "CLAIM_CANCELLED",
            recordType: "claim",
            recordId: String(claimId),
            details: {
              reference: cancelledClaim.reference,
              reason: input.reason,
              restored_quantity: item.quantity,
              component_id: item.component_id,
              claim_year: cancelledClaim.claim_year,
            },
          },
          session
        );
        return;
      }

      if (existingClaim.status === "cancelled") {
        throw new DomainError("Cannot correct a cancelled claim.", 409, "ALREADY_CANCELLED");
      }
      const nextDate = input.claim_date ?? existingClaim.claim_date;
      const nextYear = extractClaimYear(nextDate);
      const nextType = input.claim_type ?? item.claim_type;
      const nextQty = input.quantity ?? item.quantity;
      const nextUnitPrice =
        input.unit_price_snapshot !== undefined
          ? roundRM(input.unit_price_snapshot)
          : item.unit_price_snapshot;

      const alloc = await db
        .collection<AllocationDoc>("yearly_allocations")
        .findOneAndUpdate(
          { component_id: item.component_id, year: nextYear },
          { $set: { updated_at: nowIso() } },
          { session, returnDocument: "after", projection: { _id: 0 } }
        );

      if (!alloc) {
        throw new Error(`No yearly allocation exists for component in ${nextYear}.`);
      }

      const yearlyClaimable = calculateYearlyClaimable(
        alloc.yearly_quantity,
        alloc.source_balance
      );

      const otherClaims = await db
        .collection<{ id: number }>("claims")
        .find(
          { claim_year: nextYear, status: "active", id: { $ne: claimId } },
          { session, projection: { _id: 0, id: 1 } }
        )
        .toArray();
      const otherIds = otherClaims.map((c) => c.id);

      let otherTotal = 0;
      if (otherIds.length > 0) {
        const otherItems = await db
          .collection<{ quantity: number }>("claim_items")
          .find(
            { component_id: item.component_id, claim_id: { $in: otherIds } },
            { session, projection: { _id: 0, quantity: 1 } }
          )
          .toArray();
        otherTotal = otherItems.reduce((s, r) => s + r.quantity, 0);
      }

      const remainingBeforeThis = calculateRemainingClaimable(
        yearlyClaimable,
        otherTotal
      );

      const validation = validateClaimRequest({
        quantity: nextQty,
        remainingClaimable: remainingBeforeThis,
        componentActive: true,
        claimType: nextType,
      });
      if (!validation.valid) {
        throw new Error(validation.error);
      }

      const nextAmount = calculateClaimAmount(nextQty, nextUnitPrice);
      await db.collection("claims").updateOne(
        { id: claimId },
        {
          $set: {
            claim_date: nextDate,
            claim_year: nextYear,
            notes: input.notes !== undefined ? input.notes : existingClaim.notes,
            updated_at: nowIso(),
          },
        },
        { session }
      );

      await db.collection("claim_items").updateOne(
        { id: item.id },
        {
          $set: {
            claim_type: nextType,
            quantity: nextQty,
            unit_price_snapshot: nextUnitPrice,
            total_amount: nextAmount,
          },
        },
        { session }
      );

      await writeAuditLog(
        db,
        {
          userId: actor.id,
          userName: actor.full_name,
          action: "CLAIM_CORRECTED",
          recordType: "claim",
          recordId: String(claimId),
          details: {
            reference: existingClaim.reference,
            reason: input.reason,
            before: {
              claim_date: existingClaim.claim_date,
              claim_type: item.claim_type,
              quantity: item.quantity,
              unit_price_snapshot: item.unit_price_snapshot,
              total_amount: item.total_amount,
            },
            after: {
              claim_date: nextDate,
              claim_type: nextType,
              quantity: nextQty,
              unit_price_snapshot: nextUnitPrice,
              total_amount: nextAmount,
            },
          },
        },
        session
      );
    });
  } finally {
    await session.endSession();
  }

  return (await getClaimById(claimId))!;
}

// ==================== CLAIM HISTORY & MONTHLY CLAIMS ====================

export async function queryClaimHistory(
  filters: {
    year?: number;
    month?: number;
    categoryId?: number;
    componentId?: number;
    claimType?: ClaimType;
    status?: "active" | "cancelled";
    search?: string;
    page?: number;
    pageSize?: number;
  },
  viewer: UserProfile
): Promise<{ rows: ClaimHistoryRow[]; total: number }> {
  const db = await ensureInitialized();
  const settings = await getSettings();

  const claimQuery: Record<string, unknown> = {};
  if (viewer.role !== "admin" && settings.staff_claim_visibility === "own") {
    claimQuery.created_by = viewer.id;
  }
  if (filters.year) claimQuery.claim_year = filters.year;
  if (filters.status) claimQuery.status = filters.status;
  if (filters.month) {
    const mm = String(filters.month).padStart(2, "0");
    claimQuery.claim_date = { $regex: `^\\d{4}-${mm}-\\d{2}$` };
  }

  const [claims, claimItems, comps, cats, profiles] = await Promise.all([
    db
      .collection<Omit<ClaimRecord, "items" | "created_by_name">>("claims")
      .find(claimQuery, { projection: { _id: 0 } })
      .sort({ claim_date: -1, id: -1 })
      .toArray(),
    db
      .collection<ClaimItemRecord>("claim_items")
      .find({}, { projection: { _id: 0 } })
      .toArray(),
    db
      .collection<ComponentRecord>("components")
      .find({}, { projection: { _id: 0 } })
      .toArray(),
    db
      .collection<Category>("categories")
      .find({}, { projection: { _id: 0 } })
      .toArray(),
    db
      .collection<ProfileDoc>("profiles")
      .find({}, { projection: { _id: 0, id: 1, full_name: 1 } })
      .toArray(),
  ]);

  const claimMap = new Map(claims.map((c) => [c.id, c]));
  const compMap = new Map(comps.map((c) => [c.id, c]));
  const catMap = new Map(cats.map((c) => [c.id, c.name]));
  const userMap = new Map(profiles.map((p) => [p.id, p.full_name]));

  const searchLower = filters.search?.trim().toLowerCase() || "";

  const joined: ClaimHistoryRow[] = [];
  for (const item of claimItems) {
    const claim = claimMap.get(item.claim_id);
    if (!claim) continue;
    const comp = compMap.get(item.component_id);
    if (!comp) continue;

    if (filters.categoryId && comp.category_id !== filters.categoryId) continue;
    if (filters.componentId && item.component_id !== filters.componentId)
      continue;
    if (filters.claimType && item.claim_type !== filters.claimType) continue;

    const creatorName = userMap.get(claim.created_by) || "Unknown";
    if (searchLower) {
      const hit =
        claim.reference.toLowerCase().includes(searchLower) ||
        comp.name.toLowerCase().includes(searchLower) ||
        comp.code.toLowerCase().includes(searchLower) ||
        creatorName.toLowerCase().includes(searchLower);
      if (!hit) continue;
    }

    joined.push({
      item_id: item.id,
      claim_id: claim.id,
      reference: claim.reference,
      claim_date: claim.claim_date,
      claim_year: claim.claim_year,
      status: claim.status,
      category_id: comp.category_id,
      category_name: catMap.get(comp.category_id) || "",
      component_id: comp.id,
      component_code: comp.code,
      component_name: comp.name,
      claim_type: item.claim_type,
      quantity: item.quantity,
      unit_price_snapshot: item.unit_price_snapshot,
      total_amount: item.total_amount,
      created_by: claim.created_by,
      created_by_name: creatorName,
      notes: claim.notes,
      cancellation_reason: claim.cancellation_reason,
      created_at: claim.created_at,
    });
  }

  joined.sort((a, b) => {
    const dateCmp = b.claim_date.localeCompare(a.claim_date);
    if (dateCmp !== 0) return dateCmp;
    return b.claim_id - a.claim_id;
  });

  const page = Math.max(1, filters.page ?? 1);
  const pageSize = Math.min(200, Math.max(1, filters.pageSize ?? 50));
  const offset = (page - 1) * pageSize;

  return {
    rows: joined.slice(offset, offset + pageSize),
    total: joined.length,
  };
}

export async function getMonthlyClaimsSummary(
  year: number,
  month: number | null,
  viewer: UserProfile
): Promise<MonthlyComponentSummary[]> {
  const { rows } = await queryClaimHistory(
    {
      year,
      month: month ?? undefined,
      status: "active",
      page: 1,
      pageSize: 5000,
    },
    viewer
  );

  const grouped = new Map<number, MonthlyComponentSummary>();
  for (const r of rows) {
    const existing = grouped.get(r.component_id) || {
      component_id: r.component_id,
      component_code: r.component_code,
      component_name: r.component_name,
      category_name: r.category_name,
      pertukaran_qty: 0,
      dummy_qty: 0,
      ber_qty: 0,
      total_qty: 0,
      total_amount: 0,
    };
    if (r.claim_type === "Pertukaran") existing.pertukaran_qty += r.quantity;
    else if (r.claim_type === "Dummy") existing.dummy_qty += r.quantity;
    else if (r.claim_type === "BER") existing.ber_qty += r.quantity;
    existing.total_qty += r.quantity;
    existing.total_amount = roundRM(existing.total_amount + r.total_amount);
    grouped.set(r.component_id, existing);
  }

  return Array.from(grouped.values()).sort((a, b) => {
    const catCmp = a.category_name.localeCompare(b.category_name);
    if (catCmp !== 0) return catCmp;
    return a.component_name.localeCompare(b.component_name);
  });
}

// ==================== DASHBOARD & REPORTS ====================

export async function getDashboardData(year: number, viewer: UserProfile) {
  const db = await ensureInitialized();
  const settings = await getSettings();
  const ownOnly =
    viewer.role !== "admin" && settings.staff_claim_visibility === "own";

  const [activeComponentsCount, allocations, historyResult] = await Promise.all([
    db.collection("components").countDocuments({ status: "active" }),
    listYearlyAllocations({ year }),
    queryClaimHistory(
      { year, status: "active", page: 1, pageSize: 5000 },
      viewer
    ),
  ]);

  const totalYearlyClaimable = allocations.reduce(
    (sum, a) => sum + a.yearly_claimable,
    0
  );
  const totalClaimedAll = allocations.reduce(
    (sum, a) => sum + a.total_claimed,
    0
  );
  const totalRemainingAll = allocations.reduce(
    (sum, a) => sum + a.remaining_claimable,
    0
  );

  const byType: Record<ClaimType, { qty: number; amount: number }> = {
    Pertukaran: { qty: 0, amount: 0 },
    Dummy: { qty: 0, amount: 0 },
    BER: { qty: 0, amount: 0 },
  };
  let totalClaimAmount = 0;
  let totalClaimedViewer = 0;

  const monthlyMap = new Map<
    number,
    { pertukaran: number; dummy: number; ber: number; amount: number }
  >();

  for (const r of historyResult.rows) {
    byType[r.claim_type].qty += r.quantity;
    byType[r.claim_type].amount = roundRM(
      byType[r.claim_type].amount + r.total_amount
    );
    totalClaimAmount = roundRM(totalClaimAmount + r.total_amount);
    totalClaimedViewer += r.quantity;

    const monthNum = Number(r.claim_date.slice(5, 7));
    const m = monthlyMap.get(monthNum) || {
      pertukaran: 0,
      dummy: 0,
      ber: 0,
      amount: 0,
    };
    if (r.claim_type === "Pertukaran") m.pertukaran += r.quantity;
    else if (r.claim_type === "Dummy") m.dummy += r.quantity;
    else if (r.claim_type === "BER") m.ber += r.quantity;
    m.amount = roundRM(m.amount + r.total_amount);
    monthlyMap.set(monthNum, m);
  }

  const monthNames = [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "May",
    "Jun",
    "Jul",
    "Aug",
    "Sep",
    "Oct",
    "Nov",
    "Dec",
  ];
  const monthlyTrend = monthNames.map((label, idx) => {
    const found = monthlyMap.get(idx + 1);
    return {
      month: label,
      month_num: idx + 1,
      Pertukaran: found ? found.pertukaran : 0,
      Dummy: found ? found.dummy : 0,
      BER: found ? found.ber : 0,
      amount: found ? found.amount : 0,
    };
  });

  const thresholdPct = Number(settings.low_balance_threshold_pct) || 20;
  const lowBalanceComponents = allocations.filter((a) => {
    if (a.remaining_claimable <= 0) return true;
    if (a.yearly_claimable <= 0) return false;
    const remPct = (a.remaining_claimable / a.yearly_claimable) * 100;
    return remPct <= thresholdPct;
  });

  const recentClaims = (
    await queryClaimHistory({ year, page: 1, pageSize: 8 }, viewer)
  ).rows;

  return {
    year,
    total_active_components: activeComponentsCount,
    total_yearly_claimable: totalYearlyClaimable,
    total_claimed_quantity: ownOnly ? totalClaimedViewer : totalClaimedAll,
    total_remaining_claimable: totalRemainingAll,
    total_claim_amount: totalClaimAmount,
    by_type: byType,
    monthly_trend: monthlyTrend,
    low_balance_components: lowBalanceComponents,
    recent_claims: recentClaims,
    allocations,
  };
}

// ==================== IMPORT BATCHES & AUDIT LOGS ====================

export async function findDuplicateClaimReference(
  claimDate: string,
  componentId: number,
  claimType: ClaimType,
  quantity: number
): Promise<string | null> {
  const db = await ensureInitialized();
  const matchingClaims = await db
    .collection<{ id: number; reference: string }>("claims")
    .find(
      { claim_date: claimDate, status: "active" },
      { projection: { _id: 0, id: 1, reference: 1 } }
    )
    .toArray();
  if (matchingClaims.length === 0) return null;

  const claimIdMap = new Map(matchingClaims.map((c) => [c.id, c.reference]));
  const dupItem = await db
    .collection<{ claim_id: number }>("claim_items")
    .findOne(
      {
        claim_id: { $in: Array.from(claimIdMap.keys()) },
        component_id: componentId,
        claim_type: claimType,
        quantity,
      },
      { projection: { _id: 0, claim_id: 1 } }
    );

  return dupItem ? claimIdMap.get(dupItem.claim_id) ?? null : null;
}

export async function insertImportedAllocationAndAudit(
  input: {
    component_id: number;
    year: number;
    yearly_quantity: number;
    source_balance: number;
    notes: string;
  }
): Promise<void> {
  const db = await ensureInitialized();
  const id = await nextSequence(db, "yearly_allocations");
  const ts = nowIso();
  await db.collection("yearly_allocations").insertOne({
    id,
    component_id: input.component_id,
    year: input.year,
    yearly_quantity: input.yearly_quantity,
    source_balance: input.source_balance,
    notes: input.notes,
    created_at: ts,
    updated_at: ts,
  });
}

export async function recordImportBatch(
  input: {
    fileName: string;
    importType: "yearly_allocation" | "historical_claims";
    totalRows: number;
    savedRows: number;
    skippedRows: number;
    status: "completed" | "partial" | "failed";
    commitErrors: Array<{ rowNumber: number; error: string }>;
  },
  admin: UserProfile
): Promise<number> {
  const db = await ensureInitialized();
  const batchId = await nextSequence(db, "import_batches");
  await db.collection("import_batches").insertOne({
    id: batchId,
    file_name: input.fileName,
    import_type: input.importType,
    total_rows: input.totalRows,
    valid_rows: input.savedRows,
    skipped_rows: input.skippedRows,
    status: input.status,
    summary_json: JSON.stringify({ commitErrors: input.commitErrors }),
    uploaded_by: admin.id,
    created_at: nowIso(),
  });

  await writeAuditLog(db, {
    userId: admin.id,
    userName: admin.full_name,
    action: "IMPORT_CONFIRMED",
    recordType: "import_batch",
    recordId: String(batchId),
    details: {
      file_name: input.fileName,
      import_type: input.importType,
      total_rows: input.totalRows,
      saved_rows: input.savedRows,
      skipped_rows: input.skippedRows,
    },
  });

  return batchId;
}

export async function listImportBatches(): Promise<ImportBatchRecord[]> {
  const db = await ensureInitialized();
  const [batches, profiles] = await Promise.all([
    db
      .collection<Omit<ImportBatchRecord, "uploaded_by_name">>("import_batches")
      .find({}, { projection: { _id: 0 } })
      .sort({ created_at: -1, id: -1 })
      .limit(50)
      .toArray(),
    db
      .collection<ProfileDoc>("profiles")
      .find({}, { projection: { _id: 0, id: 1, full_name: 1 } })
      .toArray(),
  ]);
  const userMap = new Map(profiles.map((p) => [p.id, p.full_name]));
  return batches.map((b) => ({
    ...b,
    uploaded_by_name: userMap.get(b.uploaded_by) || "Unknown",
  }));
}

export async function listAuditLogs(limit = 100): Promise<AuditLogRecord[]> {
  const db = await ensureInitialized();
  return db
    .collection<AuditLogRecord>("audit_logs")
    .find({}, { projection: { _id: 0 } })
    .sort({ created_at: -1, id: -1 })
    .limit(limit)
    .toArray();
}

export async function recordLoginAudit(user: UserProfile): Promise<void> {
  const db = await ensureInitialized();
  await writeAuditLog(db, {
    userId: user.id,
    userName: user.full_name,
    action: "USER_LOGIN",
    recordType: "profile",
    recordId: String(user.id),
    details: { email: user.email, role: user.role },
  });
}

export async function recordLogoutAudit(user: UserProfile): Promise<void> {
  const db = await ensureInitialized();
  await writeAuditLog(db, {
    userId: user.id,
    userName: user.full_name,
    action: "USER_LOGOUT",
    recordType: "profile",
    recordId: String(user.id),
    details: { email: user.email, role: user.role },
  });
}

export async function getAvailableYears(): Promise<number[]> {
  const db = await ensureInitialized();
  const [allocYears, claimYears] = await Promise.all([
    db.collection("yearly_allocations").distinct("year"),
    db.collection("claims").distinct("claim_year"),
  ]);
  const currentYear = new Date().getFullYear();
  const set = new Set<number>([
    currentYear,
    ...allocYears.map((y) => Number(y)),
    ...claimYears.map((y) => Number(y)),
  ]);
  return Array.from(set)
    .filter((y) => Number.isFinite(y))
    .sort((a, b) => b - a);
}

export { stripMongoId };
