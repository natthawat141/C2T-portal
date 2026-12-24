import { isLocalDemo } from "@c2t/api-client";
import { officeMode } from "./officeSession";

// A connected deployment uses the same routes and permissions in development
// and in the built app. Server authorization remains authoritative.
const mock = isLocalDemo && !officeMode;
export const capabilities = Object.freeze({
  office: officeMode,
  connected: !mock && !officeMode,
  ticketThread: !mock,
  memberChat: mock,
  richChat: mock || officeMode,
  feed: mock || (officeMode && import.meta.env.MODE !== "portal"),
  notifications: mock || officeMode,
  cohortSwitch: !mock,
});
