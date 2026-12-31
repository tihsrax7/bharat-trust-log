import Link from "next/link";
export default function NotFound() {
  return <div className="stack"><p className="eyebrow">Error 404</p><h1>There is no page here</h1><p><Link className="btn" href="/#steps">Go to the live demo</Link></p></div>;
}
