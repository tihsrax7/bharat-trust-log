import Link from "next/link";
export default function NotFound() {
  return <div className="stack"><h1>There is no page here</h1><p><Link className="btn" href="/">Go to the live demo</Link></p></div>;
}
