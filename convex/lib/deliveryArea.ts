// City of Birket El Sab, Menofia, Egypt: https://www.openstreetmap.org/way/795001127, simplified to within 20 m.
// © OpenStreetMap contributors, ODbL: https://www.openstreetmap.org/copyright

export type Point = { lat: number; lng: number };

export const DELIVERY_BOUNDARY: readonly Point[] = [
  { lat: 30.6571, lng: 31.08081 },
  { lat: 30.65729, lng: 31.08193 },
  { lat: 30.65677, lng: 31.08297 },
  { lat: 30.6567, lng: 31.08463 },
  { lat: 30.65696, lng: 31.08741 },
  { lat: 30.65652, lng: 31.08961 },
  { lat: 30.65677, lng: 31.09109 },
  { lat: 30.65607, lng: 31.09259 },
  { lat: 30.65645, lng: 31.09391 },
  { lat: 30.65663, lng: 31.09591 },
  { lat: 30.65639, lng: 31.09724 },
  { lat: 30.6567, lng: 31.0982 },
  { lat: 30.65523, lng: 31.09924 },
  { lat: 30.65484, lng: 31.10045 },
  { lat: 30.65173, lng: 31.09947 },
  { lat: 30.65116, lng: 31.09825 },
  { lat: 30.65054, lng: 31.09873 },
  { lat: 30.64725, lng: 31.0989 },
  { lat: 30.64669, lng: 31.09655 },
  { lat: 30.63989, lng: 31.09547 },
  { lat: 30.63992, lng: 31.09679 },
  { lat: 30.63854, lng: 31.09705 },
  { lat: 30.63866, lng: 31.10005 },
  { lat: 30.63514, lng: 31.09996 },
  { lat: 30.63375, lng: 31.09884 },
  { lat: 30.63304, lng: 31.09906 },
  { lat: 30.63273, lng: 31.10245 },
  { lat: 30.62961, lng: 31.10245 },
  { lat: 30.62883, lng: 31.10212 },
  { lat: 30.62555, lng: 31.10237 },
  { lat: 30.62433, lng: 31.10205 },
  { lat: 30.62186, lng: 31.1023 },
  { lat: 30.6218, lng: 31.10152 },
  { lat: 30.62122, lng: 31.10052 },
  { lat: 30.62256, lng: 31.09749 },
  { lat: 30.62211, lng: 31.09574 },
  { lat: 30.62141, lng: 31.09497 },
  { lat: 30.6195, lng: 31.09492 },
  { lat: 30.61786, lng: 31.09312 },
  { lat: 30.6176, lng: 31.09202 },
  { lat: 30.61772, lng: 31.08925 },
  { lat: 30.61736, lng: 31.08825 },
  { lat: 30.61601, lng: 31.08627 },
  { lat: 30.61455, lng: 31.0854 },
  { lat: 30.61346, lng: 31.08432 },
  { lat: 30.61341, lng: 31.08241 },
  { lat: 30.61665, lng: 31.0823 },
  { lat: 30.61648, lng: 31.08012 },
  { lat: 30.61573, lng: 31.08012 },
  { lat: 30.61561, lng: 31.07863 },
  { lat: 30.61504, lng: 31.07901 },
  { lat: 30.61499, lng: 31.07516 },
  { lat: 30.61763, lng: 31.07522 },
  { lat: 30.61894, lng: 31.07627 },
  { lat: 30.61899, lng: 31.0748 },
  { lat: 30.6186, lng: 31.07466 },
  { lat: 30.61849, lng: 31.07148 },
  { lat: 30.61873, lng: 31.07147 },
  { lat: 30.61877, lng: 31.07069 },
  { lat: 30.61937, lng: 31.06937 },
  { lat: 30.62034, lng: 31.06998 },
  { lat: 30.62106, lng: 31.06986 },
  { lat: 30.62376, lng: 31.07085 },
  { lat: 30.62661, lng: 31.07063 },
  { lat: 30.62796, lng: 31.07002 },
  { lat: 30.62852, lng: 31.06935 },
  { lat: 30.62996, lng: 31.07297 },
  { lat: 30.63438, lng: 31.07353 },
  { lat: 30.6344, lng: 31.07383 },
  { lat: 30.63482, lng: 31.07387 },
  { lat: 30.6359, lng: 31.07383 },
  { lat: 30.63591, lng: 31.07333 },
  { lat: 30.63828, lng: 31.07347 },
  { lat: 30.63837, lng: 31.0729 },
  { lat: 30.63927, lng: 31.07308 },
  { lat: 30.63969, lng: 31.07031 },
  { lat: 30.63991, lng: 31.06988 },
  { lat: 30.64037, lng: 31.0699 },
  { lat: 30.64041, lng: 31.06926 },
  { lat: 30.64157, lng: 31.06968 },
  { lat: 30.64152, lng: 31.07009 },
  { lat: 30.64411, lng: 31.07099 },
  { lat: 30.64366, lng: 31.07369 },
  { lat: 30.65249, lng: 31.06895 },
  { lat: 30.65259, lng: 31.07172 },
  { lat: 30.65125, lng: 31.07308 },
  { lat: 30.65165, lng: 31.07411 },
  { lat: 30.65185, lng: 31.08022 },
  { lat: 30.65415, lng: 31.07987 },
  { lat: 30.65721, lng: 31.07888 },
  { lat: 30.65738, lng: 31.07971 },
];

export const OUTSIDE_DELIVERY_AREA = "المكان ده بره منطقة التوصيل";

export function inDeliveryArea({ lat, lng }: Point) {
  let inside = false;
  let previous = DELIVERY_BOUNDARY[DELIVERY_BOUNDARY.length - 1];
  for (const corner of DELIVERY_BOUNDARY) {
    const crosses = corner.lat > lat !== previous.lat > lat;
    if (crosses && lng < ((previous.lng - corner.lng) * (lat - corner.lat)) / (previous.lat - corner.lat) + corner.lng) inside = !inside;
    previous = corner;
  }
  return inside;
}

export const pinnedOutside = ({ location }: { location?: Point }) => location !== undefined && !inDeliveryArea(location);
