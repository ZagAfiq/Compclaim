"use client";

import React, { useState } from "react";
import { Edit2, Plus, Trash2 } from "lucide-react";
import { AppShell } from "./AppShell";
import { Badge, Button, Card, Input, Modal, Select } from "./ui";
import type { UserProfile, UserRole } from "@/lib/types";

export function UsersClient({
  user,
  initialUsers,
}: {
  user: UserProfile;
  initialUsers: UserProfile[];
}) {
  const [users, setUsers] = useState<UserProfile[]>(initialUsers);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<UserProfile | null>(null);
  const [form, setForm] = useState({
    full_name: "",
    email: "",
    password: "",
    role: "staff" as UserRole,
    is_active: true,
  });
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<UserProfile | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [canDeactivateInstead, setCanDeactivateInstead] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  async function refresh() {
    const res = await fetch("/api/users");
    if (res.ok) setUsers((await res.json()).users);
  }

  function openNew() {
    setEditing(null);
    setForm({
      full_name: "",
      email: "",
      password: "",
      role: "staff",
      is_active: true,
    });
    setError(null);
    setModalOpen(true);
  }

  function openEdit(u: UserProfile) {
    setEditing(u);
    setForm({
      full_name: u.full_name,
      email: u.email,
      password: "",
      role: u.role,
      is_active: u.is_active,
    });
    setError(null);
    setModalOpen(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const url = editing ? `/api/users/${editing.id}` : "/api/users";
      const payload = editing
        ? {
            full_name: form.full_name,
            role: form.role,
            is_active: form.is_active,
            ...(form.password ? { password: form.password } : {}),
          }
        : form;
      const res = await fetch(url, {
        method: editing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Failed to save user");
        return;
      }
      await refresh();
      setModalOpen(false);
      setFeedback(
        editing
          ? `User account "${form.full_name}" updated.`
          : `User account "${form.full_name}" created.`
      );
    } finally {
      setSaving(false);
    }
  }

  async function confirmDeleteUser() {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    setDeleteError(null);
    setCanDeactivateInstead(false);
    setFeedback(null);
    try {
      const res = await fetch(`/api/users/${deleteTarget.id}`, {
        method: "DELETE",
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setDeleteError(json.error || "Failed to delete user");
        setCanDeactivateInstead(Boolean(json.canDeactivate));
        return;
      }
      const name = deleteTarget.full_name;
      setDeleteTarget(null);
      await refresh();
      setFeedback(`Deleted unused user account "${name}".`);
    } finally {
      setDeleting(false);
    }
  }

  async function deactivateTargetUser() {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    setDeleteError(null);
    setFeedback(null);
    try {
      const res = await fetch(`/api/users/${deleteTarget.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ is_active: false }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setDeleteError(json.error || "Failed to deactivate user");
        return;
      }
      const name = deleteTarget.full_name;
      setDeleteTarget(null);
      await refresh();
      setFeedback(`Deactivated user account "${name}" while preserving historical attribution.`);
    } finally {
      setDeleting(false);
    }
  }

  return (
    <AppShell
      user={user}
      title="User Management"
      subtitle="Assign Admin and Staff roles, create accounts, and activate or deactivate user access"
      actions={
        <Button size="sm" onClick={openNew}>
          <Plus className="h-4 w-4" /> Add User
        </Button>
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
        <Card>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Full Name</th>
                <th className="px-4 py-3">Email</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Created</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {users.map((u) => (
                <tr key={u.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-medium text-slate-900">
                    {u.full_name}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600">{u.email}</td>
                  <td className="px-4 py-3">
                    <Badge tone={u.role === "admin" ? "navy" : "blue"}>
                      {u.role.toUpperCase()}
                    </Badge>
                  </td>
                  <td className="px-4 py-3">
                    <Badge tone={u.is_active ? "green" : "red"}>
                      {u.is_active ? "Active" : "Deactivated"}
                    </Badge>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-500">
                    {u.created_at}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex gap-1.5">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => openEdit(u)}
                        title="Edit User"
                      >
                        <Edit2 className="h-3.5 w-3.5" /> Edit
                      </Button>
                      {u.id !== user.id && (
                        <Button
                          size="sm"
                          variant="danger"
                          onClick={() => {
                            setDeleteError(null);
                            setCanDeactivateInstead(false);
                            setDeleteTarget(u);
                          }}
                          title="Delete or Deactivate User"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
      </div>

      <Modal
        open={Boolean(deleteTarget)}
        title="Delete User Account"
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
              Are you sure you want to delete user{" "}
              <strong>{deleteTarget.full_name}</strong> ({deleteTarget.email})?
            </p>
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
              Users referenced by claims, import batches, or audit logs cannot be
              permanently deleted to preserve historical attribution, and the last
              active Admin cannot be removed or deactivated.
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
              {canDeactivateInstead && deleteTarget.is_active && (
                <Button
                  type="button"
                  variant="secondary"
                  disabled={deleting}
                  onClick={deactivateTargetUser}
                >
                  {deleting ? "Deactivating..." : "Deactivate Instead"}
                </Button>
              )}
              <Button
                type="button"
                variant="danger"
                disabled={deleting}
                onClick={confirmDeleteUser}
              >
                {deleting ? "Deleting..." : "Confirm Delete"}
              </Button>
            </div>
          </div>
        )}
      </Modal>

      <Modal
        open={modalOpen}
        title={editing ? "Update User Access" : "Create User Account"}
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={handleSave} className="space-y-4">
          {error && (
            <div className="rounded-lg bg-red-50 p-3 text-xs text-red-700">
              {error}
            </div>
          )}
          <Input
            label="Full Name"
            required
            value={form.full_name}
            onChange={(e) => setForm({ ...form, full_name: e.target.value })}
          />
          <Input
            label="Email"
            type="email"
            required
            disabled={Boolean(editing)}
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
          />
          <Input
            label={editing ? "New Password (leave blank to keep)" : "Password"}
            type="password"
            required={!editing}
            value={form.password}
            onChange={(e) => setForm({ ...form, password: e.target.value })}
          />
          <Select
            label="Role"
            value={form.role}
            onChange={(e) =>
              setForm({ ...form, role: e.target.value as UserRole })
            }
          >
            <option value="staff">Staff</option>
            <option value="admin">Admin</option>
          </Select>
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={form.is_active}
              onChange={(e) =>
                setForm({ ...form, is_active: e.target.checked })
              }
              className="h-4 w-4 rounded border-slate-300"
            />
            Account Active
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setModalOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Saving..." : "Save User"}
            </Button>
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}
