// A shared set of stroke icons on a 24-unit grid.
const paths = {
  arrow: "M4 12h16m-7-7 7 7-7 7",
  down: "m6 9 6 6 6-6",
  menu: "M3 6h18M3 12h18M3 18h18",
  play: "M9 7.5v9l7-4.5Z M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0",
  scan: "M3 8V5q0-2 2-2h3m8 0h3q2 0 2 2v3M3 16v3q0 2 2 2h3m8 0h3q2 0 2-2v-3M7 7h3v3H7zM14 7h3v3h-3zM7 14h3v3H7zM14 14h3v3m-3 0h.1",
  doc: "M14 2H5v20h14V7l-5-5v5h5M9 11h6m-6 4h6m-6 4h3",
  sign: "M13 2H5v20h14v-8M13 2v5h5l-5-5M9 11h3m-3 4h1m2 2 1-3 7-7 2 2-7 7z",
  people: "M14 21v-2a5 5 0 0 0-5-5H7a5 5 0 0 0-5 5v2M12 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0m4-3a4 4 0 0 1 0 7m2 3q4 1 4 5v2",
  shield: "M12 2 3.5 5v6q0 7 8.5 11 8.5-4 8.5-11V5Z m-4 10 3 3 5-6",
  search: "M18 10A8 8 0 1 1 2 10a8 8 0 0 1 16 0m-2 6 6 6M7 10l2 2 4-4",
  lab: "M9 2h6m-5 0v7L3 20q-.5 2 2 2h14q2.5 0 2-2L14 9V2m-7 12h10",
  alert: "M12 8v5m0 3v.2M12 2 1 21h22Z",
  phone: "M7 2h10q2 0 2 2v16q0 2-2 2H7q-2 0-2-2V4q0-2 2-2m4 17h2",
  camera: "M9 4h6l2 3h3q2 0 2 2v9q0 2-2 2H4q-2 0-2-2V9q0-2 2-2h3Zm7 9a4 4 0 1 1-8 0 4 4 0 1 1 8 0",
  upload: "M3 15v5h18v-5m-9 0V3M7 8l5-5 5 5",
  download: "M3 16v5h18v-5m-9-1V3M7 10l5 5 5-5",
  office: "M2 9 12 3l10 6H2Zm3 3v6m5-6v6m4-6v6m5-6v6M2 21h20",
  print: "M6 8V3h12v5M6 17H2V8h20v9h-4m0-4H6v9h12zm0-2h.1",
  check: "m4 12 5 5L20 6",
};
export function Icon({ name, size = 19 }: { name: keyof typeof paths; size?: number }) {
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]} /></svg>;
}
