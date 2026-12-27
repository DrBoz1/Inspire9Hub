import type { Metadata } from "next";
import { AdminPageHeader } from "@/components/admin/AdminPageHeader";
import { roomsLine } from "@/lib/admin-rooms";
import { DesksPanel } from "./DesksPanel";
import { RoomsBoard } from "./RoomsBoard";
import { loadSpaces } from "./rooms-data";

export const metadata: Metadata = { title: "Space management | Inspire9 Hub" };

export default async function AdminRoomsPage() {
  const { rooms, desks } = await loadSpaces();

  return (
    <div className="hub-page admin-rooms-page">
      <AdminPageHeader title="Space management" description={roomsLine(rooms)} />
      {/* Desks are priced by the day, all together; rooms by the hour, one at a time. */}
      {desks.total > 0 && <DesksPanel desks={desks} />}
      <RoomsBoard rooms={rooms} />
    </div>
  );
}
