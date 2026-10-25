/**
 * §17 Xonalar boshqaruvi.
 */

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Power, DoorOpen } from "lucide-react";
import toast from "react-hot-toast";
import { api } from "@/api/axios";
import { extractApiError } from "@/api/errors";
import SearchableSelect from "@/components/ui/SearchableSelect";
import { DataTable, Button, type Column, type MenuItem } from "@/components/ui";

interface Room { id: number; branch: number; branch_name: string; name: string; capacity: number; floor: string; is_active: boolean; note: string; }
function unwrap<T>(d: any): T[] { return Array.isArray(d) ? d : d?.results ?? []; }

export default function RoomsPage() {
  const qc = useQueryClient();
  const [branchId, setBranchId] = useState("");
  const [f, setF] = useState({ name: "", capacity: "", floor: "" });

  const { data: branches = [] } = useQuery({ queryKey: ["room-branches"], queryFn: () => api.get("/branches/?page_size=100").then((r) => unwrap<any>(r.data)) });
  const { data, isLoading } = useQuery({ queryKey: ["rooms", branchId], queryFn: () => api.get(`/scheduling/rooms/${branchId ? `?branch=${branchId}` : ""}`).then((r) => r.data) });
  const rooms = unwrap<Room>(data);

  const create = useMutation({
    mutationFn: () => api.post("/scheduling/rooms/", { branch: Number(branchId), name: f.name.trim(), capacity: Number(f.capacity) || 0, floor: f.floor.trim() }),
    onSuccess: () => { toast.success("Xona qo'shildi"); setF({ name: "", capacity: "", floor: "" }); qc.invalidateQueries({ queryKey: ["rooms"] }); },
    onError: (e: any) => toast.error(extractApiError(e)),
  });
  const toggle = useMutation({ mutationFn: (r: Room) => api.patch(`/scheduling/rooms/${r.id}/`, { is_active: !r.is_active }), onSuccess: () => qc.invalidateQueries({ queryKey: ["rooms"] }), onError: (e: any) => toast.error(extractApiError(e)) });

  const columns: Column<Room>[] = [
    { key: "name", header: "Xona", alwaysVisible: true, sortValue: (r) => r.name.toLowerCase(), exportValue: (r) => r.name, cell: (r) => <span className="font-medium text-gray-900">{r.name}</span> },
    { key: "branch", header: "Filial", sortValue: (r) => r.branch_name, exportValue: (r) => r.branch_name, cell: (r) => <span className="text-gray-600">{r.branch_name}</span> },
    { key: "floor", header: "Qavat", align: "center", exportValue: (r) => r.floor, cell: (r) => r.floor ? `${r.floor}-qavat` : "—" },
    { key: "capacity", header: "Sig'im", align: "center", sortValue: (r) => r.capacity, exportValue: (r) => r.capacity, cell: (r) => r.capacity > 0 ? `${r.capacity} o'rin` : "—" },
    { key: "status", header: "Holat", align: "center", sortValue: (r) => (r.is_active ? 0 : 1), exportValue: (r) => (r.is_active ? "Faol" : "Nofaol"), cell: (r) => <span className={`px-2 py-1 rounded-full text-xs font-medium ${r.is_active ? "bg-green-100 text-green-700" : "bg-gray-100 text-gray-500"}`}>{r.is_active ? "Faol" : "Nofaol"}</span> },
  ];
  const rowMenu = (r: Room): MenuItem[] => [{ id: "toggle", label: r.is_active ? "Nofaol qilish" : "Faollashtirish", icon: <Power className="w-4 h-4" />, onSelect: () => toggle.mutate(r) }];

  return (
    <div className="p-4 md:p-6">
      <div className="mb-4"><h1 className="text-2xl font-bold text-gray-900 tracking-tight">Xonalar</h1><p className="text-gray-500 text-sm mt-0.5">Filial xonalari — jadval konflikt nazorati uchun</p></div>

      <div className="bg-white rounded-xl border border-gray-200 p-5 mb-5">
        <p className="font-semibold text-gray-900 mb-3 text-sm">Yangi xona</p>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <SearchableSelect value={branchId} onChange={setBranchId} options={branches.map((b: any) => ({ value: String(b.id), label: b.name }))} placeholder="Filial" />
          <input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="Xona nomi" className="ds-input" />
          <input type="number" value={f.capacity} onChange={(e) => setF({ ...f, capacity: e.target.value })} placeholder="Sig'im" className="ds-input" />
          <input value={f.floor} onChange={(e) => setF({ ...f, floor: e.target.value })} placeholder="Qavat" className="ds-input" />
        </div>
        <Button className="mt-3" loading={create.isPending} disabled={!branchId || !f.name.trim()} onClick={() => create.mutate()}>Qo'shish</Button>
      </div>

      <DataTable<Room> rows={rooms} columns={columns} getId={(r) => r.id} storageKey="rooms" loading={isLoading} rowMenu={rowMenu} exportName="xonalar"
        emptyState={<div className="text-center py-12 text-gray-400"><DoorOpen className="w-8 h-8 mx-auto mb-2 opacity-50" /><p className="text-sm">Xona yo'q</p></div>} />
    </div>
  );
}
