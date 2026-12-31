import { MapLoading } from "@/features/booking-map/MapLoading";
import SpacesHeading from "./SpacesHeading";

export default function SpacesLoading() {
  return (
    <div className="hub-spaces hub-loading" role="status" aria-busy="true" aria-label="Loading the floor plan">
      <SpacesHeading />
      <div className="hub-spaces-map" aria-hidden><MapLoading /></div>
    </div>
  );
}
