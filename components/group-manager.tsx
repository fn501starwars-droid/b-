"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { GROUP_COLORS } from "@/lib/group-colors";

const SYSTEM_GROUP_NAMES = new Set(["电子地图册"]);

type GroupRow = {
  id: string;
  name: string;
  color: string;
  description: string | null;
  _count: { memberships: number };
};

export default function GroupManager({ initialGroups }: { initialGroups: GroupRow[] }) {
  const router = useRouter();
  const [groups, setGroups] = useState(initialGroups);
  const [draft, setDraft] = useState({ name: "", color: GROUP_COLORS[0], description: "" });
  const [message, setMessage] = useState("");

  async function createGroup() {
    const response = await fetch("/api/groups", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(draft)
    });
    const payload = await response.json();
    if (!response.ok) {
      setMessage(payload.error ?? "创建失败");
      return;
    }
    setDraft({ name: "", color: GROUP_COLORS[0], description: "" });
    setGroups((current) => [{ ...payload.group, _count: { memberships: 0 } }, ...current]);
    setMessage("分组已创建。");
    router.refresh();
  }

  async function updateGroup(group: GroupRow) {
    const response = await fetch(`/api/groups/${group.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(group)
    });
    const payload = await response.json();
    if (!response.ok) {
      setMessage(payload.error ?? "保存失败");
      return;
    }
    setGroups((current) => current.map((item) => (item.id === group.id ? { ...payload.group, _count: group._count } : item)));
    setMessage("分组已保存。");
    router.refresh();
  }

  async function deleteGroup(id: string) {
    const response = await fetch(`/api/groups/${id}`, { method: "DELETE" });
    const payload = await response.json();
    if (!response.ok) {
      setMessage(payload.error ?? "删除失败");
      return;
    }
    setGroups((current) => current.filter((group) => group.id !== id));
    setMessage("分组已删除，视频不会被删除。");
    router.refresh();
  }

  function patchGroup(id: string, values: Partial<GroupRow>) {
    setGroups((current) => current.map((group) => (group.id === id ? { ...group, ...values } : group)));
  }

  return (
    <div className="space-y-5">
      <section className="rounded border border-line bg-white p-5">
        <h2 className="font-semibold">新建内容分组</h2>
        <div className="mt-4 grid gap-3 md:grid-cols-[1fr_160px_1fr_auto]">
          <TextField label="名称" value={draft.name} onChange={(name) => setDraft({ ...draft, name })} />
          <ColorField value={draft.color} onChange={(color) => setDraft({ ...draft, color })} />
          <TextField label="描述" value={draft.description} onChange={(description) => setDraft({ ...draft, description })} />
          <button type="button" onClick={createGroup} disabled={!draft.name.trim()} className="mt-7 h-10 rounded bg-bilibili px-4 text-sm font-medium text-white disabled:opacity-50">
            创建
          </button>
        </div>
        {message ? <p className="mt-3 text-sm text-muted">{message}</p> : null}
      </section>

      <section className="rounded border border-line bg-white p-5">
        <h2 className="font-semibold">分组列表</h2>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[760px] border-collapse text-sm">
            <thead className="bg-paper text-left text-xs text-muted">
              <tr>
                <th className="px-3 py-2 font-medium">名称</th>
                <th className="px-3 py-2 font-medium">颜色</th>
                <th className="px-3 py-2 font-medium">描述</th>
                <th className="px-3 py-2 font-medium">视频数</th>
                <th className="px-3 py-2 font-medium">操作</th>
              </tr>
            </thead>
            <tbody>
              {groups.map((group) => (
                <tr key={group.id} className="border-t border-line">
                  <td className="px-3 py-2">
                    <div className="flex items-center gap-2">
                      <input value={group.name} onChange={(event) => patchGroup(group.id, { name: event.target.value })} className="h-9 w-full rounded border border-line px-2" />
                      {SYSTEM_GROUP_NAMES.has(group.name) ? <span className="shrink-0 rounded bg-sky-50 px-2 py-1 text-xs text-bilibili">系统分组</span> : null}
                    </div>
                  </td>
                  <td className="px-3 py-2">
                    <ColorField value={group.color} onChange={(color) => patchGroup(group.id, { color })} />
                  </td>
                  <td className="px-3 py-2">
                    <input value={group.description ?? ""} onChange={(event) => patchGroup(group.id, { description: event.target.value })} className="h-9 w-full rounded border border-line px-2" />
                  </td>
                  <td className="px-3 py-2">{group._count.memberships}</td>
                  <td className="px-3 py-2">
                    <div className="flex gap-3">
                      <button type="button" onClick={() => updateGroup(group)} className="text-bilibili">
                        保存
                      </button>
                      {SYSTEM_GROUP_NAMES.has(group.name) ? (
                        <span className="text-muted">不可删除</span>
                      ) : (
                        <button type="button" onClick={() => deleteGroup(group.id)} className="text-coral">
                          删除
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {groups.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-3 py-8 text-center text-muted">
                    暂无内容分组。
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

function TextField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return (
    <label className="block">
      <span className="text-sm font-medium">{label}</span>
      <input value={value} onChange={(event) => onChange(event.target.value)} className="mt-2 h-10 w-full rounded border border-line px-3 outline-none focus:border-bilibili" />
    </label>
  );
}

function ColorField({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return (
    <label className="block">
      <span className="text-sm font-medium">颜色</span>
      <div className="mt-2 flex h-10 items-center gap-2 rounded border border-line bg-white px-2">
        <input
          type="color"
          value={isHexColor(value) ? value : GROUP_COLORS[0]}
          onChange={(event) => onChange(event.target.value)}
          className="h-7 w-10 cursor-pointer rounded border border-line bg-white p-0"
          aria-label="选择分组颜色"
        />
        <input
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder="#00a1d6"
          className="min-w-0 flex-1 font-mono text-sm outline-none"
        />
      </div>
    </label>
  );
}

function isHexColor(value: string) {
  return /^#[0-9a-fA-F]{6}$/.test(value);
}
