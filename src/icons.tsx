import type { ReactNode } from "react";

type IconName =
  | "menu"
  | "new"
  | "restart"
  | "settings"
  | "fit"
  | "edges"
  | "pocket"
  | "preview";
const paths: Record<IconName, ReactNode> = {
  menu: (
    <>
      <path d="M4 6h16M4 12h16M4 18h16" />
    </>
  ),
  new: (
    <>
      <rect x="4" y="4" width="16" height="16" rx="3" />
      <path d="M12 8v8M8 12h8" />
    </>
  ),
  restart: (
    <>
      <path d="M3.5 11a8.6 8.6 0 1 1 2.4 7.1M3.5 5.5V11H9" />
    </>
  ),
  settings: (
    <>
      <path d="M4 7h16M4 17h16" />
      <circle cx="9" cy="7" r="2.5" fill="currentColor" stroke="none" />
      <circle cx="15" cy="17" r="2.5" fill="currentColor" stroke="none" />
    </>
  ),
  fit: (
    <>
      <path d="M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5" />
      <rect x="8" y="8" width="8" height="8" rx="1" />
    </>
  ),
  edges: (
    <>
      <rect x="3.5" y="3.5" width="17" height="17" rx="2" />
      <path d="M8 8h8v8H8z" strokeDasharray="2 2" />
    </>
  ),
  pocket: (
    <>
      <path d="M4 13v6a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-6M12 3v11m-4-4 4 4 4-4" />
    </>
  ),
  preview: (
    <>
      <path d="M2 12s3.7-7 10-7 10 7 10 7-3.7 7-10 7-10-7-10-7Z" />
      <circle cx="12" cy="12" r="2.7" />
    </>
  ),
};
export function GameIcon({ name }: { name: IconName }) {
  return (
    <svg
      className="game-icon"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {paths[name]}
    </svg>
  );
}
