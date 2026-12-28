"use client";
/** An illustrative survey sheet seen at an angle. It is not surveyed geography. */
type P = [number, number];
const at = ([x, y]: P, lift = 0): P => [x - 0.34 * y + 170, 0.66 * y + 0.1 * x + 36 - lift];
const d = (pts: P[], lift = 0) => "M" + pts.map((p) => at(p, lift).map((n) => n.toFixed(1)).join(" ")).join("L") + "Z";
const line = (pts: P[]) => "M" + pts.map((p) => at(p).map((n) => n.toFixed(1)).join(" ")).join("L");

/** The shape of survey 45/2, used again wherever the product points at this record. */
export const PARCEL: P[] = [[228, 150], [352, 134], [378, 232], [300, 262], [236, 240]];
export const PARCEL_ICON = "M2 8L25 3l6 19-14 6-13-4Z";

const PLOTS: [string, P[]][] = [
  ["#d9e9dd", [[24, 24], [170, 20], [186, 128], [30, 140]]], ["#e5e4e0", [[170, 20], [318, 16], [326, 122], [186, 128]]],
  ["#f5e6c9", [[318, 16], [470, 26], [452, 118], [326, 122]]], ["#d9e9dd", [[470, 26], [578, 20], [574, 150], [452, 118]]],
  ["#dae6f6", [[30, 140], [186, 128], [228, 150], [236, 240], [40, 252]]], ["#d9e9dd", [[186, 128], [326, 122], [352, 134], [228, 150]]],
  ["#dae6f6", [[326, 122], [452, 118], [466, 226], [378, 232], [352, 134]]], ["#e5e4e0", [[452, 118], [574, 150], [580, 236], [466, 226]]],
  ["#f5e6c9", [[40, 252], [164, 244], [176, 392], [28, 396]]], ["#d9e9dd", [[164, 244], [236, 240], [300, 262], [316, 386], [176, 392]]],
  ["#d9e9dd", [[300, 262], [378, 232], [466, 226], [456, 398], [316, 386]]], ["#f5e6c9", [[466, 226], [580, 236], [574, 392], [456, 398]]],
];

export function SurveySheet({ state }: { state: "plain" | "logged" | "bad" }) {
  const lift = state === "plain" ? 14 : 24;
  const edge = state === "bad" ? "#b32c21" : state === "logged" ? "#07594e" : "#2855b8";
  const anchor = at([306, 196], lift);
  const sheet: P[] = [[0, 0], [604, 0], [604, 420], [0, 420]];
  return (
    <svg className="sheet-art" viewBox="0 0 700 420" aria-hidden="true">
      <defs><pattern id="sheet-hatch" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="9" stroke="#b32c21" strokeWidth="3" /></pattern></defs>
      <path d={d(sheet, -9)} fill="#d7dfd9" />
      <path d={d(sheet)} fill="#fff" stroke="#70857e" />
      {PLOTS.map(([fill, pts], i) => <path key={i} d={d(pts)} fill={fill} stroke="#49615b" strokeWidth="1" />)}
      {/* crop lines */}
      {[[[52, 52], [150, 48]], [[54, 74], [154, 70]], [[56, 96], [156, 92]], [[336, 44], [444, 50]], [[336, 68], [438, 72]], [[336, 92], [436, 94]], [[64, 290], [142, 286]], [[66, 316], [146, 312]], [[68, 342], [150, 338]], [[488, 270], [556, 274]], [[486, 298], [556, 300]], [[484, 326], [556, 326]]].map((l, i) => (
        <path key={i} d={line(l as P[])} stroke="#70857e" strokeDasharray="2 5" fill="none" />
      ))}
      {/* a narrow winding stream */}
      <path d={line([[8, 196], [80, 182], [128, 214], [196, 188], [214, 118], [290, 108], [362, 92], [420, 130], [472, 196], [540, 186], [598, 206]])} stroke="#8fb0d8" strokeWidth="9" strokeLinejoin="round" fill="none" opacity=".85" />
      {Array.from({ length: 19 }, (_, i) => <path key={i} d={line([[i * 33 + 6, 0], [i * 33 + 6, i % 4 ? 7 : 12]])} stroke="#112d2b" />)}
      {Array.from({ length: 13 }, (_, i) => <path key={i} d={line([[0, i * 33 + 8], [i % 4 ? 8 : 14, i * 33 + 8]])} stroke="#112d2b" />)}
      {[[0, 0], [604, 0], [604, 420], [0, 420]].map((p, i) => { const [x, y] = at(p as P); return <path key={i} d={`M${x - 9} ${y}h18M${x} ${y - 9}v18`} stroke="#112d2b" />; })}
      <path d={d(PARCEL, -3)} fill="#112d2b" opacity=".18" />
      <path d={d(PARCEL)} fill="#fff" stroke="#70857e" strokeDasharray="4 4" />
      <g className="appear" key={state}>
        {PARCEL.map((p, i) => { const q = PARCEL[(i + 1) % PARCEL.length]; const [a, b, c, e] = [at(p, lift), at(q, lift), at(q), at(p)]; return <path key={i} d={`M${a}L${b}L${c}L${e}Z`} fill="#b9c9c2" stroke="#49615b" strokeWidth=".8" />; })}
        <path d={d(PARCEL, lift)} fill={state === "bad" ? "#fbeeec" : "#fff"} stroke={edge} strokeWidth="4" strokeLinejoin="round" />
        {state === "bad" && <path d={d(PARCEL, lift)} fill="url(#sheet-hatch)" opacity=".28" />}
        <text x={anchor[0]} y={anchor[1] + 7} textAnchor="middle" fontSize="21" fontWeight="700" fill="#112d2b" fontFamily="var(--serif)">45/2</text>
      </g>
      <path d={`M${anchor[0] + 20} ${anchor[1] - 14}L560 74H600`} fill="none" stroke="#112d2b" />
      <circle cx={anchor[0] + 20} cy={anchor[1] - 14} r="3.5" fill="#112d2b" />
    </svg>
  );
}
