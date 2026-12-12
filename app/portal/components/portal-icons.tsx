import type { ReactNode } from "react";

export type PortalIconName =
  | "home"
  | "history"
  | "wallet"
  | "grid"
  | "menu"
  | "bell"
  | "arrowLeft"
  | "chevronRight"
  | "chevronDown"
  | "close"
  | "check"
  | "checkCircle"
  | "copy"
  | "share"
  | "download"
  | "logout"
  | "user"
  | "mapPin"
  | "edit"
  | "idCard"
  | "bank"
  | "qr"
  | "megaphone"
  | "fileText"
  | "newspaper"
  | "store"
  | "bookOpen"
  | "shield"
  | "info"
  | "calendar"
  | "receipt"
  | "chart"
  | "sparkles"
  | "whatsapp";

export function PortalIcon({
  name,
  className = "h-5 w-5",
  active = false,
}: {
  name: PortalIconName;
  className?: string;
  active?: boolean;
}) {
  const fillOpacity = active ? 0.24 : 0.14;

  if (name === "whatsapp") {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true" className={className} fill="currentColor">
        <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91C2.13 13.66 2.59 15.36 3.45 16.86L2.05 22L7.3 20.62C8.75 21.41 10.38 21.83 12.04 21.83C17.5 21.83 21.95 17.38 21.95 11.92C21.95 6.46 17.5 2 12.04 2M12.05 3.67C16.58 3.67 20.28 7.37 20.28 11.92C20.28 16.46 16.58 20.17 12.04 20.17C10.66 20.17 9.3 19.82 8.1 19.14L7.81 18.97L4.7 19.79L5.53 16.76L5.35 16.46C4.6 15.26 4.21 13.88 4.21 11.91C4.21 7.37 7.91 3.67 12.05 3.67Z" />
      </svg>
    );
  }

  const icons: Record<Exclude<PortalIconName, "whatsapp">, ReactNode> = {
    home: (
      <>
        <path
          d="M4.5 10.5 12 4.5l7.5 6V19a1.5 1.5 0 0 1-1.5 1.5H6A1.5 1.5 0 0 1 4.5 19v-8.5Z"
          fill="currentColor"
          fillOpacity={fillOpacity}
        />
        <path d="M3.5 11 12 4l8.5 7M5.5 9.5V19a1.5 1.5 0 0 0 1.5 1.5h10A1.5 1.5 0 0 0 18.5 19V9.5M9.75 20.5v-5.25a1.25 1.25 0 0 1 1.25-1.25h2a1.25 1.25 0 0 1 1.25 1.25v5.25" />
      </>
    ),
    history: (
      <>
        <circle cx="12.5" cy="12" r="7.5" fill="currentColor" fillOpacity={fillOpacity} />
        <path d="M4.5 12a8 8 0 1 0 2.3-5.6L4.5 8.5M4.5 4.5v4h4M12.5 8.5v3.8l2.6 1.6" />
      </>
    ),
    wallet: (
      <>
        <rect
          x="3.5"
          y="6.5"
          width="17"
          height="13"
          rx="3"
          fill="currentColor"
          fillOpacity={fillOpacity}
        />
        <path d="M5.5 6.5V5.25A1.75 1.75 0 0 1 7.25 3.5h9.5A1.75 1.75 0 0 1 18.5 5.25V6.5M3.5 9.5A3 3 0 0 1 6.5 6.5h11a3 3 0 0 1 3 3v7a3 3 0 0 1-3 3h-11a3 3 0 0 1-3-3v-7Z" />
        <rect x="14.5" y="11" width="6" height="4" rx="1.25" fill="currentColor" fillOpacity={0.22} />
        <circle cx="16.75" cy="13" r="0.75" fill="currentColor" stroke="none" />
      </>
    ),
    grid: (
      <>
        <rect x="4" y="4" width="6.5" height="6.5" rx="2" fill="currentColor" fillOpacity={fillOpacity} />
        <rect x="13.5" y="4" width="6.5" height="6.5" rx="2" />
        <rect x="4" y="13.5" width="6.5" height="6.5" rx="2" />
        <rect x="13.5" y="13.5" width="6.5" height="6.5" rx="2" fill="currentColor" fillOpacity={fillOpacity} />
      </>
    ),
    menu: <path d="M4.5 7.5h15M4.5 12h11.5M4.5 16.5h15" />,
    bell: (
      <>
        <path
          d="M17.5 15.5H6.5l1.2-2.2V10a4.3 4.3 0 1 1 8.6 0v3.3l1.2 2.2Z"
          fill="currentColor"
          fillOpacity={fillOpacity}
        />
        <path d="M18.5 16.5H5.5c1-1.3 1.7-2.6 1.7-4.5v-2a4.8 4.8 0 0 1 9.6 0v2c0 1.9.7 3.2 1.7 4.5ZM10 19.2a2.2 2.2 0 0 0 4 0" />
      </>
    ),
    arrowLeft: <path d="M19 12H5m0 0 5.5-5.5M5 12l5.5 5.5" />,
    chevronRight: <path d="m9.5 6.5 5.5 5.5-5.5 5.5" />,
    chevronDown: <path d="m6.5 9.5 5.5 5.5 5.5-5.5" />,
    close: <path d="M6.5 6.5 17.5 17.5M17.5 6.5 6.5 17.5" />,
    check: <path d="m5 12.5 4.5 4.5 9.5-9.5" />,
    checkCircle: (
      <>
        <circle cx="12" cy="12" r="8.5" fill="currentColor" fillOpacity={fillOpacity} />
        <circle cx="12" cy="12" r="8.5" />
        <path d="m8.75 12.25 2.25 2.25 4.5-4.75" />
      </>
    ),
    copy: (
      <>
        <rect x="8.5" y="8.5" width="11" height="11" rx="2.5" fill="currentColor" fillOpacity={fillOpacity} />
        <rect x="8.5" y="8.5" width="11" height="11" rx="2.5" />
        <path d="M15.5 8.5V6.75A2.25 2.25 0 0 0 13.25 4.5h-6.5A2.25 2.25 0 0 0 4.5 6.75v6.5a2.25 2.25 0 0 0 2.25 2.25H8.5" />
      </>
    ),
    share: (
      <>
        <circle cx="17.5" cy="6" r="2.5" fill="currentColor" fillOpacity={fillOpacity} />
        <circle cx="6.5" cy="12" r="2.5" fill="currentColor" fillOpacity={fillOpacity} />
        <circle cx="17.5" cy="18" r="2.5" fill="currentColor" fillOpacity={fillOpacity} />
        <path d="M17.5 8.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5ZM6.5 14.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5ZM17.5 20.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5ZM8.8 10.8l6.4-3.6M8.8 13.2l6.4 3.6" />
      </>
    ),
    download: (
      <>
        <path d="M12 4.5v10.5m0 0-4-4m4 4 4-4M5 17.5v.75A1.75 1.75 0 0 0 6.75 20h10.5A1.75 1.75 0 0 0 19 18.25v-.75" />
      </>
    ),
    logout: (
      <>
        <path d="M14.5 4.5h3A2.5 2.5 0 0 1 20 7v10a2.5 2.5 0 0 1-2.5 2.5h-3M10.5 16l4-4-4-4M14.5 12H4.5" />
      </>
    ),
    user: (
      <>
        <circle cx="12" cy="8" r="3.5" fill="currentColor" fillOpacity={fillOpacity} />
        <circle cx="12" cy="8" r="3.5" />
        <path d="M5 19.5a7 7 0 0 1 14 0" />
      </>
    ),
    mapPin: (
      <>
        <path
          d="M12 20.5s6-5.2 6-10.25a6 6 0 1 0-12 0C6 15.3 12 20.5 12 20.5Z"
          fill="currentColor"
          fillOpacity={fillOpacity}
        />
        <path d="M12 20.5s6-5.2 6-10.25a6 6 0 1 0-12 0C6 15.3 12 20.5 12 20.5Z" />
        <circle cx="12" cy="10.25" r="2.25" />
      </>
    ),
    edit: (
      <>
        <path
          d="M14.5 5.5 18.5 9.5 9.25 18.75 4.75 19.25 5.25 14.75 14.5 5.5Z"
          fill="currentColor"
          fillOpacity={fillOpacity}
        />
        <path d="M14.5 5.5 18.5 9.5 9.25 18.75 4.75 19.25 5.25 14.75 14.5 5.5ZM12.75 7.25l4 4" />
      </>
    ),
    idCard: (
      <>
        <rect x="3.5" y="5.5" width="17" height="13" rx="2.75" fill="currentColor" fillOpacity={fillOpacity} />
        <rect x="3.5" y="5.5" width="17" height="13" rx="2.75" />
        <circle cx="8.75" cy="10.75" r="1.75" />
        <path d="M6.25 15.25a2.75 2.75 0 0 1 5 0M13.75 10h3.75M13.75 13.75h2.75" />
      </>
    ),
    bank: (
      <>
        <path d="M3.5 9.5 12 4.5l8.5 5h-17Z" fill="currentColor" fillOpacity={fillOpacity} />
        <path d="M3.5 9.5 12 4.5l8.5 5h-17ZM6 9.5v7.5M10 9.5v7.5M14 9.5v7.5M18 9.5v7.5M3.5 19.5h17" />
      </>
    ),
    qr: (
      <>
        <rect x="4" y="4" width="6.5" height="6.5" rx="1.5" fill="currentColor" fillOpacity={fillOpacity} />
        <rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5" />
        <rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5" />
        <path d="M7.25 7.25h.01M16.75 7.25h.01M7.25 16.75h.01M13.5 13.5h2.5v2.5M19.5 13.5v2.5M14 19.5h2.5M19.5 19.5h.01" />
      </>
    ),
    megaphone: (
      <>
        <path
          d="M4.5 13.5V9.8l10.2-4.3v12.3L4.5 13.5Z"
          fill="currentColor"
          fillOpacity={fillOpacity}
        />
        <path d="M4.5 13.5V9.8l10.2-4.3v12.3L4.5 13.5ZM14.7 11.7h2.1a3.2 3.2 0 0 0 0-6.4h-2.1M7.2 14.8l1.4 3.9h2.9l-1.9-3.3" />
      </>
    ),
    fileText: (
      <>
        <path
          d="M6.5 3.5h7.2l4.3 4.3V19a1.5 1.5 0 0 1-1.5 1.5h-10A1.5 1.5 0 0 1 5 19V5a1.5 1.5 0 0 1 1.5-1.5Z"
          fill="currentColor"
          fillOpacity={fillOpacity}
        />
        <path d="M6.5 3.5h7.2l4.3 4.3V19a1.5 1.5 0 0 1-1.5 1.5h-10A1.5 1.5 0 0 1 5 19V5a1.5 1.5 0 0 1 1.5-1.5ZM13.5 3.5V8H18M8.5 12h7M8.5 15.5h5" />
      </>
    ),
    newspaper: (
      <>
        <rect x="4" y="5" width="13.5" height="14.5" rx="2.25" fill="currentColor" fillOpacity={fillOpacity} />
        <path d="M17.5 9h1.75A1.75 1.75 0 0 1 21 10.75v6.5A2.25 2.25 0 0 1 18.75 19.5H6.25A2.25 2.25 0 0 1 4 17.25V7.25A2.25 2.25 0 0 1 6.25 5h9A2.25 2.25 0 0 1 17.5 7.25V17.5a2 2 0 0 0 2 2M7.5 9h6.5M7.5 12.5h6.5M7.5 15.5h4" />
      </>
    ),
    store: (
      <>
        <path
          d="M4.5 9.5 6 4.5h12l1.5 5H4.5Z"
          fill="currentColor"
          fillOpacity={fillOpacity}
        />
        <path d="M4.5 9.5 6 4.5h12l1.5 5M6.5 12.5V20h11v-7.5M9.5 20v-4h5v4M4.5 9.5c.25 1.25 1.15 2 2.3 2 1.05 0 1.85-.55 2.2-1.35.4.8 1.15 1.35 2.25 1.35s1.85-.55 2.25-1.35c.35.8 1.15 1.35 2.2 1.35 1.15 0 2.05-.75 2.3-2" />
      </>
    ),
    bookOpen: (
      <>
        <path
          d="M12 6.5C10.4 5.3 7.8 4.8 4.5 5.2v12.3c3.3-.4 5.9.1 7.5 1.3 1.6-1.2 4.2-1.7 7.5-1.3V5.2c-3.3-.4-5.9.1-7.5 1.3Z"
          fill="currentColor"
          fillOpacity={fillOpacity}
        />
        <path d="M12 6.5v12.3M12 6.5C10.4 5.3 7.8 4.8 4.5 5.2v12.3c3.3-.4 5.9.1 7.5 1.3 1.6-1.2 4.2-1.7 7.5-1.3V5.2c-3.3-.4-5.9.1-7.5 1.3Z" />
      </>
    ),
    shield: (
      <>
        <path
          d="M12 3.5 19 6v5.2c0 4.1-2.8 7.9-7 9.3-4.2-1.4-7-5.2-7-9.3V6l7-2.5Z"
          fill="currentColor"
          fillOpacity={fillOpacity}
        />
        <path d="M12 3.5 19 6v5.2c0 4.1-2.8 7.9-7 9.3-4.2-1.4-7-5.2-7-9.3V6l7-2.5Zm-3 8.5 2.1 2.1 4-4.2" />
      </>
    ),
    info: (
      <>
        <circle cx="12" cy="12" r="8.5" fill="currentColor" fillOpacity={fillOpacity} />
        <circle cx="12" cy="12" r="8.5" />
        <path d="M12 11.5v4.5M12 8.25h.01" />
      </>
    ),
    calendar: (
      <>
        <rect x="4.5" y="6" width="15" height="14" rx="2.5" fill="currentColor" fillOpacity={fillOpacity} />
        <path d="M8 4v3M16 4v3M4.5 10h15M6.5 6h11a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-11a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2Z" />
      </>
    ),
    receipt: (
      <>
        <path
          d="M6 4h12v16l-2-1.5-2 1.5-2-1.5-2 1.5-2-1.5L6 20V4Z"
          fill="currentColor"
          fillOpacity={fillOpacity}
        />
        <path d="M6 4h12v16l-2-1.5-2 1.5-2-1.5-2 1.5-2-1.5L6 20V4ZM9 8.5h6M9 12h6M9 15.5h3.5" />
      </>
    ),
    chart: (
      <>
        <rect x="4" y="4" width="16" height="16" rx="3" fill="currentColor" fillOpacity={fillOpacity} />
        <rect x="4" y="4" width="16" height="16" rx="3" />
        <path d="M8.5 16v-4.5M12 16V8.5M15.5 16v-3" />
      </>
    ),
    sparkles: (
      <>
        <path
          d="m12 3.5 1.8 4.7 4.7 1.8-4.7 1.8-1.8 4.7-1.8-4.7-4.7-1.8 4.7-1.8L12 3.5Z"
          fill="currentColor"
          fillOpacity={fillOpacity}
        />
        <path d="m12 3.5 1.8 4.7 4.7 1.8-4.7 1.8-1.8 4.7-1.8-4.7-4.7-1.8 4.7-1.8L12 3.5ZM18.5 15.5l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8.8-2Z" />
      </>
    ),
  };

  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.75"
    >
      {icons[name]}
    </svg>
  );
}
