import { applicationWindows, FormName, WindowBoundary } from "./window-configs";
import { appendFileSync, mkdirSync } from "node:fs";
import path from "node:path";

const APPLICATION_TIME_ZONE = "Africa/Nairobi";

const kenyaDateFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: APPLICATION_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

function getKenyaYear(date: Date) {
  return Number(
    kenyaDateFormatter.formatToParts(date).find((part) => part.type === "year")
      ?.value,
  );
}

function formatKenyaTimestamp(date: Date) {
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: APPLICATION_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).format(date);
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
function writeApplicationWindowLog(page: FormName, status: string, now: Date) {
  const logPath =
    process.env.APPLICATION_WINDOW_LOG_PATH ??
    path.join(process.cwd(), "logs", "application-windows.log");
  const record = `${JSON.stringify({
    timestamp: now.toISOString(),
    nairobiTime: formatKenyaTimestamp(now),
    timeZone: APPLICATION_TIME_ZONE,
    page,
    status,
  })}\n`;

  try {
    mkdirSync(path.dirname(logPath), { recursive: true });
    appendFileSync(logPath, record, "utf8");
  } catch (error) {
    console.error("[application-window] Could not write log file", error);
  }

  console.info(`[application-window] ${record.trim()}`);
}

type ApplicationStatus =
  | {
      status: "open";
      opensAt: Date;
      closesAt: Date;
    }
  | {
      status: "upcoming";
      opensAt: Date;
      closesAt: Date;
    }
  | {
      status: "closed";
      nextOpensAt: Date;
    };

function createDate(year: number, boundary: WindowBoundary, isClosing = false) {
  // Kenya stays at UTC+3. Build boundaries from that timezone explicitly,
  // independent of the timezone configured on the cPanel host.
  return new Date(
    Date.UTC(
      year,
      boundary.month - 1,
      boundary.day,
      (boundary.hour ?? (isClosing ? 23 : 0)) - 3,
      boundary.minute ?? (isClosing ? 59 : 0),
      isClosing ? 59 : 0,
      isClosing ? 999 : 0,
    ),
  );
}

export function getApplicationStatus(page: FormName): ApplicationStatus {
  const schedule = applicationWindows[page];

  // Always-open programmes
  if (schedule.alwaysOpen) {
    const now = new Date();
    // writeApplicationWindowLog(page, "open", now);
    return {
      status: "open",
      opensAt: now,
      closesAt: new Date(8640000000000000), // effectively "never"
    };
  }

  const now = new Date();
  const year = getKenyaYear(now);

  const windows = schedule.windows
    .map((window) => ({
      opensAt: createDate(year, window.open),
      closesAt: createDate(year, window.close, true),
    }))
    .sort((a, b) => a.opensAt.getTime() - b.opensAt.getTime());

  // Currently open?
  for (const window of windows) {
    if (now >= window.opensAt && now <= window.closesAt) {
      // writeApplicationWindowLog(page, "open", now);
      return {
        status: "open",
        opensAt: window.opensAt,
        closesAt: window.closesAt,
      };
    }
  }

  // Upcoming later this year?
  for (const window of windows) {
    if (now < window.opensAt) {
      // writeApplicationWindowLog(page, "upcoming", now);
      return {
        status: "upcoming",
        opensAt: window.opensAt,
        closesAt: window.closesAt,
      };
    }
  }

  // All windows for this year are over.
  // Return the first window of next year.
  const firstWindow = schedule.windows.slice().sort((a, b) => {
    if (a.open.month !== b.open.month) {
      return a.open.month - b.open.month;
    }

    return a.open.day - b.open.day;
  })[0];

  // writeApplicationWindowLog(page, "closed", now);

  return {
    status: "closed",
    nextOpensAt: createDate(year + 1, firstWindow.open),
  };
}
