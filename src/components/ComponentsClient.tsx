"use client";

import React, { useMemo, useState } from "react";
import { Edit2, Plus, Search, Trash2 } from "lucide-react";
import { AppShell } from "./AppShell";
import { Badge, Button, Card, Input, Modal, Select } from "./ui";
import { formatRM } from "@/lib/calculations";
import type {
  Category,
  ComponentRecord,
  EntityStatus,
  EquipmentModel,
  UserProfile,
} from "@/lib/types";

export function ComponentsClient({
  user,
  initialCategories,
  initialComponents,
  initialModels,
}: {
  user: UserProfile;
  initialCategories: Category[];
  initialComponents: ComponentRecord[];
  initialModels: EquipmentModel[];
}) {
  const isAdmin = user.role === "admin";
  const [tab, setTab] = useState<"components" | "categories" | "models">("components");

  const [categories, setCategories] = useState<Category[]>(initialCategories);
  const [components, setComponents] = useState<ComponentRecord[]>(initialComponents);
  const [models, setModels] = useState<EquipmentModel[]>(initialModels);

  const [search, setSearch] = useState("");
  const [filterCat, setFilterCat] = useState("all");
  const [filterStatus, setFilterStatus] = useState("all");

  // Component modal
  const [compModalOpen, setCompModalOpen] = useState(false);
  const [editingComp, setEditingComp] = useState<ComponentRecord | null>(null);
  const [compForm, setCompForm] = useState({
    code: "",
    name: "",
    category_id: "",
    default_unit_price: "",
    status: "active" as EntityStatus,
  });

  // Category modal
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [editingCat, setEditingCat] = useState<Category | null>(null);
  const [catForm, setCatForm] = useState({
    name: "",
    description: "",
    status: "active" as EntityStatus,
  });

  // Equipment model modal
  const [modelModalOpen, setModelModalOpen] = useState(false);
  const [editingModel, setEditingModel] = useState<EquipmentModel | null>(null);
  const [modelForm, setModelForm] = useState({
    model_name: "",
    category_id: "",
    is_ber_model: false,
    status: "active" as EntityStatus,
  });

  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<{
    kind: "component" | "category" | "model";
    id: number;
    label: string;
    status: EntityStatus;
    payload: Record<string, unknown>;
  } | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [canDeactivateInstead, setCanDeactivateInstead] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const filteredComponents = useMemo(() => {
    return components.filter((c) => {
      if (filterCat !== "all" && String(c.category_id) !== filterCat) return false;
      if (filterStatus !== "all" && c.status !== filterStatus) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        if (
          !c.name.toLowerCase().includes(q) &&
          !c.code.toLowerCase().includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [components, filterCat, filterStatus, search]);

  async function reloadAll() {
    const [cRes, catRes, mRes] = await Promise.all([
      fetch("/api/components"),
      fetch("/api/categories"),
      fetch("/api/equipment-models"),
    ]);
    if (cRes.ok) setComponents((await cRes.json()).components);
    if (catRes.ok) setCategories((await catRes.json()).categories);
    if (mRes.ok) setModels((await mRes.json()).equipment_models);
  }

  function openNewComponent() {
    setEditingComp(null);
    setCompForm({
      code: "",
      name: "",
      category_id: categories[0] ? String(categories[0].id) : "",
      default_unit_price: "0.00",
      status: "active",
    });
    setError(null);
    setCompModalOpen(true);
  }

  function openEditComponent(c: ComponentRecord) {
    setEditingComp(c);
    setCompForm({
      code: c.code,
      name: c.name,
      category_id: String(c.category_id),
      default_unit_price: String(c.default_unit_price),
      status: c.status,
    });
    setError(null);
    setCompModalOpen(true);
  }

  async function saveComponent(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const url = editingComp
        ? `/api/components/${editingComp.id}`
        : "/api/components";
      const res = await fetch(url, {
        method: editingComp ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: compForm.code,
          name: compForm.name,
          category_id: Number(compForm.category_id),
          default_unit_price: Number(compForm.default_unit_price),
          status: compForm.status,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Failed to save component");
        return;
      }
      await reloadAll();
      setCompModalOpen(false);
    } finally {
      setSaving(false);
    }
  }

  function openNewCategory() {
    setEditingCat(null);
    setCatForm({ name: "", description: "", status: "active" });
    setError(null);
    setCatModalOpen(true);
  }

  function openEditCategory(c: Category) {
    setEditingCat(c);
    setCatForm({
      name: c.name,
      description: c.description || "",
      status: c.status,
    });
    setError(null);
    setCatModalOpen(true);
  }

  async function saveCategory(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const url = editingCat
        ? `/api/categories/${editingCat.id}`
        : "/api/categories";
      const res = await fetch(url, {
        method: editingCat ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(catForm),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Failed to save category");
        return;
      }
      await reloadAll();
      setCatModalOpen(false);
    } finally {
      setSaving(false);
    }
  }

  function openNewModel() {
    setEditingModel(null);
    setModelForm({
      model_name: "",
      category_id: categories[0] ? String(categories[0].id) : "",
      is_ber_model: false,
      status: "active",
    });
    setError(null);
    setModelModalOpen(true);
  }

  function openEditModel(m: EquipmentModel) {
    setEditingModel(m);
    setModelForm({
      model_name: m.model_name,
      category_id: String(m.category_id),
      is_ber_model: m.is_ber_model,
      status: m.status,
    });
    setError(null);
    setModelModalOpen(true);
  }

  async function saveModel(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const url = editingModel
        ? `/api/equipment-models/${editingModel.id}`
        : "/api/equipment-models";
      const res = await fetch(url, {
        method: editingModel ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model_name: modelForm.model_name,
          category_id: Number(modelForm.category_id),
          is_ber_model: modelForm.is_ber_model,
          status: modelForm.status,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Failed to save equipment model");
        return;
      }
      await reloadAll();
      setModelModalOpen(false);
    } finally {
      setSaving(false);
    }
  }

  async function confirmMasterDelete() {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    setDeleteError(null);
    setCanDeactivateInstead(false);
    setFeedback(null);
    try {
      const endpoint =
        deleteTarget.kind === "component"
          ? `/api/components/${deleteTarget.id}`
          : deleteTarget.kind === "category"
          ? `/api/categories/${deleteTarget.id}`
          : `/api/equipment-models/${deleteTarget.id}`;

      const res = await fetch(endpoint, { method: "DELETE" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setDeleteError(json.error || "Failed to delete record");
        setCanDeactivateInstead(Boolean(json.canDeactivate));
        return;
      }
      const label = deleteTarget.label;
      setDeleteTarget(null);
      await reloadAll();
      setFeedback(`Deleted "${label}".`);
    } finally {
      setDeleting(false);
    }
  }

  async function deactivateMasterRecord() {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    setDeleteError(null);
    setFeedback(null);
    try {
      const endpoint =
        deleteTarget.kind === "component"
          ? `/api/components/${deleteTarget.id}`
          : deleteTarget.kind === "category"
          ? `/api/categories/${deleteTarget.id}`
          : `/api/equipment-models/${deleteTarget.id}`;

      const res = await fetch(endpoint, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...deleteTarget.payload, status: "inactive" }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setDeleteError(json.error || "Failed to deactivate record");
        return;
      }
      const label = deleteTarget.label;
      setDeleteTarget(null);
      await reloadAll();
      setFeedback(`Deactivated "${label}" while preserving dependent records.`);
    } finally {
      setDeleting(false);
    }
  }

  return (
    <AppShell
      user={user}
      title="Master Data — Components & Categories"
      subtitle="Manage component master records, configurable categories, and BER equipment models"
      actions={
        isAdmin && (
          <div className="flex gap-2">
            {tab === "components" && (
              <Button size="sm" onClick={openNewComponent}>
                <Plus className="h-4 w-4" /> Add Component
              </Button>
            )}
            {tab === "categories" && (
              <Button size="sm" onClick={openNewCategory}>
                <Plus className="h-4 w-4" /> Add Category
              </Button>
            )}
            {tab === "models" && (
              <Button size="sm" onClick={openNewModel}>
                <Plus className="h-4 w-4" /> Add Equipment Model
              </Button>
            )}
          </div>
        )
      }
    >
      <div className="space-y-4">
        {feedback && (
          <div className="flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800">
            <span>{feedback}</span>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="text-emerald-600 hover:text-emerald-900"
            >
              ✕
            </button>
          </div>
        )}
        {/* Sub-tabs */}
        <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
          <button
            onClick={() => setTab("components")}
            className={`rounded-lg px-4 py-2 text-sm font-medium ${
              tab === "components"
                ? "bg-navy-800 text-white"
                : "bg-white text-slate-600 hover:bg-slate-100"
            }`}
          >
            Components ({components.length})
          </button>
          <button
            onClick={() => setTab("categories")}
            className={`rounded-lg px-4 py-2 text-sm font-medium ${
              tab === "categories"
                ? "bg-navy-800 text-white"
                : "bg-white text-slate-600 hover:bg-slate-100"
            }`}
          >
            Categories ({categories.length})
          </button>
          <button
            onClick={() => setTab("models")}
            className={`rounded-lg px-4 py-2 text-sm font-medium ${
              tab === "models"
                ? "bg-navy-800 text-white"
                : "bg-white text-slate-600 hover:bg-slate-100"
            }`}
          >
            Equipment Models ({models.length})
          </button>
        </div>

        {tab === "components" && (
          <Card>
            <div className="grid gap-3 border-b border-slate-100 p-4 sm:grid-cols-4">
              <div className="relative sm:col-span-2">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search by component code or name..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-navy-600 focus:outline-none"
                />
              </div>
              <Select
                value={filterCat}
                onChange={(e) => setFilterCat(e.target.value)}
              >
                <option value="all">All Categories</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </Select>
              <Select
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value)}
              >
                <option value="all">All Statuses</option>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </Select>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Code</th>
                    <th className="px-4 py-3">Component Name</th>
                    <th className="px-4 py-3">Category</th>
                    <th className="px-4 py-3 text-right">Default Unit Price</th>
                    <th className="px-4 py-3">Status</th>
                    {isAdmin && <th className="px-4 py-3 text-right">Actions</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredComponents.map((c) => (
                    <tr key={c.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-mono text-xs font-semibold text-navy-800">
                        {c.code}
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-900">
                        {c.name}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        {c.category_name}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-navy-900">
                        {formatRM(c.default_unit_price)}
                      </td>
                      <td className="px-4 py-3">
                        <Badge tone={c.status === "active" ? "green" : "neutral"}>
                          {c.status}
                        </Badge>
                      </td>
                      {isAdmin && (
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex gap-1.5">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => openEditComponent(c)}
                            >
                              <Edit2 className="h-3.5 w-3.5" /> Edit
                            </Button>
                            <Button
                              size="sm"
                              variant="danger"
                              onClick={() => {
                                setDeleteError(null);
                                setCanDeactivateInstead(false);
                                setDeleteTarget({
                                  kind: "component",
                                  id: c.id,
                                  label: `${c.code} — ${c.name}`,
                                  status: c.status,
                                  payload: {
                                    code: c.code,
                                    name: c.name,
                                    category_id: c.category_id,
                                    default_unit_price: c.default_unit_price,
                                  },
                                });
                              }}
                              title="Delete or Deactivate Component"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        )}

        {tab === "categories" && (
          <Card>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Category Name</th>
                    <th className="px-4 py-3">Description</th>
                    <th className="px-4 py-3">Status</th>
                    {isAdmin && <th className="px-4 py-3 text-right">Actions</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {categories.map((cat) => (
                    <tr key={cat.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-semibold text-navy-900">
                        {cat.name}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        {cat.description || "—"}
                      </td>
                      <td className="px-4 py-3">
                        <Badge tone={cat.status === "active" ? "green" : "neutral"}>
                          {cat.status}
                        </Badge>
                      </td>
                      {isAdmin && (
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex gap-1.5">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => openEditCategory(cat)}
                            >
                              <Edit2 className="h-3.5 w-3.5" /> Edit
                            </Button>
                            <Button
                              size="sm"
                              variant="danger"
                              onClick={() => {
                                setDeleteError(null);
                                setCanDeactivateInstead(false);
                                setDeleteTarget({
                                  kind: "category",
                                  id: cat.id,
                                  label: cat.name,
                                  status: cat.status,
                                  payload: {
                                    name: cat.name,
                                    description: cat.description,
                                  },
                                });
                              }}
                              title="Delete or Deactivate Category"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        )}

        {tab === "models" && (
          <Card>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Equipment Model</th>
                    <th className="px-4 py-3">Category</th>
                    <th className="px-4 py-3">BER Classification</th>
                    <th className="px-4 py-3">Status</th>
                    {isAdmin && <th className="px-4 py-3 text-right">Actions</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {models.map((m) => (
                    <tr key={m.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-medium text-slate-900">
                        {m.model_name}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        {m.category_name}
                      </td>
                      <td className="px-4 py-3">
                        <Badge tone={m.is_ber_model ? "amber" : "neutral"}>
                          {m.is_ber_model ? "BER Model" : "Standard"}
                        </Badge>
                      </td>
                      <td className="px-4 py-3">
                        <Badge tone={m.status === "active" ? "green" : "neutral"}>
                          {m.status}
                        </Badge>
                      </td>
                      {isAdmin && (
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex gap-1.5">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => openEditModel(m)}
                            >
                              <Edit2 className="h-3.5 w-3.5" /> Edit
                            </Button>
                            <Button
                              size="sm"
                              variant="danger"
                              onClick={() => {
                                setDeleteError(null);
                                setCanDeactivateInstead(false);
                                setDeleteTarget({
                                  kind: "model",
                                  id: m.id,
                                  label: m.model_name,
                                  status: m.status,
                                  payload: {
                                    model_name: m.model_name,
                                    category_id: m.category_id,
                                    is_ber_model: m.is_ber_model,
                                  },
                                });
                              }}
                              title="Delete or Deactivate Equipment Model"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        )}
      </div>

      {/* Component Modal */}
      <Modal
        open={compModalOpen}
        title={editingComp ? "Edit Component" : "Add Component"}
        onClose={() => setCompModalOpen(false)}
      >
        <form onSubmit={saveComponent} className="space-y-4">
          {error && (
            <div className="rounded-lg bg-red-50 p-3 text-xs text-red-700">
              {error}
            </div>
          )}
          <Input
            label="Component Code"
            required
            value={compForm.code}
            onChange={(e) => setCompForm({ ...compForm, code: e.target.value })}
            placeholder="e.g. PC-SSD-512"
          />
          <Input
            label="Component Name"
            required
            value={compForm.name}
            onChange={(e) => setCompForm({ ...compForm, name: e.target.value })}
          />
          <Select
            label="Category"
            value={compForm.category_id}
            onChange={(e) =>
              setCompForm({ ...compForm, category_id: e.target.value })
            }
          >
            {categories.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.name}
              </option>
            ))}
          </Select>
          <Input
            label="Default Unit Price (RM)"
            type="number"
            step="0.01"
            min="0"
            required
            value={compForm.default_unit_price}
            onChange={(e) =>
              setCompForm({ ...compForm, default_unit_price: e.target.value })
            }
          />
          <p className="text-[11px] text-slate-500">
            Note (BR-09): Changing default unit price only affects future claims; historical claim amounts retain their unit price snapshot.
          </p>
          <Select
            label="Status"
            value={compForm.status}
            onChange={(e) =>
              setCompForm({
                ...compForm,
                status: e.target.value as EntityStatus,
              })
            }
          >
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </Select>
          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setCompModalOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Saving..." : "Save Component"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Category Modal */}
      <Modal
        open={catModalOpen}
        title={editingCat ? "Edit Category" : "Add Category"}
        onClose={() => setCatModalOpen(false)}
      >
        <form onSubmit={saveCategory} className="space-y-4">
          {error && (
            <div className="rounded-lg bg-red-50 p-3 text-xs text-red-700">
              {error}
            </div>
          )}
          <Input
            label="Category Name"
            required
            value={catForm.name}
            onChange={(e) => setCatForm({ ...catForm, name: e.target.value })}
          />
          <Input
            label="Description"
            value={catForm.description}
            onChange={(e) =>
              setCatForm({ ...catForm, description: e.target.value })
            }
          />
          <Select
            label="Status"
            value={catForm.status}
            onChange={(e) =>
              setCatForm({ ...catForm, status: e.target.value as EntityStatus })
            }
          >
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </Select>
          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setCatModalOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Saving..." : "Save Category"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Equipment Model Modal */}
      <Modal
        open={modelModalOpen}
        title={editingModel ? "Edit Equipment Model" : "Add Equipment Model"}
        onClose={() => setModelModalOpen(false)}
      >
        <form onSubmit={saveModel} className="space-y-4">
          {error && (
            <div className="rounded-lg bg-red-50 p-3 text-xs text-red-700">
              {error}
            </div>
          )}
          <Input
            label="Model Name"
            required
            value={modelForm.model_name}
            onChange={(e) =>
              setModelForm({ ...modelForm, model_name: e.target.value })
            }
          />
          <Select
            label="Category"
            value={modelForm.category_id}
            onChange={(e) =>
              setModelForm({ ...modelForm, category_id: e.target.value })
            }
          >
            {categories.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.name}
              </option>
            ))}
          </Select>
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={modelForm.is_ber_model}
              onChange={(e) =>
                setModelForm({ ...modelForm, is_ber_model: e.target.checked })
              }
              className="h-4 w-4 rounded border-slate-300"
            />
            BER-designated Equipment Model
          </label>
          <Select
            label="Status"
            value={modelForm.status}
            onChange={(e) =>
              setModelForm({
                ...modelForm,
                status: e.target.value as EntityStatus,
              })
            }
          >
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </Select>
          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setModelModalOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Saving..." : "Save Model"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Delete / Deactivate Confirmation Modal */}
      <Modal
        open={Boolean(deleteTarget)}
        title={`Delete ${
          deleteTarget?.kind === "component"
            ? "Component"
            : deleteTarget?.kind === "category"
            ? "Category"
            : "Equipment Model"
        }`}
        onClose={() => !deleting && setDeleteTarget(null)}
      >
        {deleteTarget && (
          <div className="space-y-4 text-sm">
            {deleteError && (
              <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                {deleteError}
              </div>
            )}
            <p className="text-slate-700">
              Are you sure you want to permanently delete{" "}
              <strong>{deleteTarget.label}</strong>?
            </p>
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
              Hard deletion succeeds only when no dependent records exist. If
              this record is referenced by allocations, models, or claims, you
              can deactivate it instead.
            </div>
            <div className="flex flex-wrap justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
              >
                Cancel
              </Button>
              {canDeactivateInstead && deleteTarget.status === "active" && (
                <Button
                  type="button"
                  variant="secondary"
                  disabled={deleting}
                  onClick={deactivateMasterRecord}
                >
                  {deleting ? "Deactivating..." : "Deactivate Instead"}
                </Button>
              )}
              <Button
                type="button"
                variant="danger"
                disabled={deleting}
                onClick={confirmMasterDelete}
              >
                {deleting ? "Deleting..." : "Confirm Delete"}
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </AppShell>
  );
}
