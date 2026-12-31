import type { Finding } from "@/lib/api";
import { Icon } from "./Icon";

export function ReportLink({ world, finding }: { world: string; finding: Finding }) {
  const item = finding.leaf === null ? `row=${finding.row}` : `leaf=${finding.leaf}`;
  return <a className="btn" href={`/report/?w=${world}&${item}&at=${finding.detected_at}&kind=${finding.kind}`} target="_blank" rel="noopener">
    <Icon name="doc"/>Audit report<span className="sr"> (opens in a new tab)</span>
  </a>;
}
