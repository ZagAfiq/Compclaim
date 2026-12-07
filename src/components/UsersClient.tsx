"use client";

import React, { useState } from "react";
import { Edit2, Plus } from "lucide-react";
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
    } finally {
      setSaving(false);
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
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => openEdit(u)}
                    >
                      <Edit2 className="h-3.5 w-3.5" /> Edit
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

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
