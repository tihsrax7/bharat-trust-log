/** Two interlocking parcels: the record, and the copy kept outside the office. */
export function Mark({ size = 30 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <path d="M2 5L20 2l2 18L4 23Z" fill="#d9e9dd" stroke="#07594e" strokeWidth="2.2" strokeLinejoin="round" />
      <path d="M11 11l18-2 1 19-17 2Z" fill="none" stroke="#112d2b" strokeWidth="2.2" strokeLinejoin="round" />
    </svg>
  );
}
