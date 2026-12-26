import { MapLoading } from "@/features/booking-map/MapLoading";
import SpacesHeading from "./SpacesHeading";

export default function SpacesLoading() {
  return (
    <div className="hub-spaces-page hub-loading" role="status" aria-busy="true" aria-label="Loading the floor plan">
      <SpacesHeading />
      <div className="hub-spaces-map grid" aria-hidden><MapLoading /></div>
    </div>
  );
}
