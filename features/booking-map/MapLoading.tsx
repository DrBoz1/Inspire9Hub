import { FloorplanPreview } from "@/components/floorplan-preview";

/** Shown while the page loads and then while the map itself does, so the two read as one wait. */
export function MapLoading() {
  return <div className="hub-map-loading"><FloorplanPreview /><p>Getting the floor plan ready</p></div>;
}
