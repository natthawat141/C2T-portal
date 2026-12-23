import { apiRequest } from "@c2t/api-client";

import type { AttendanceState } from "@c2t/types";
export type Status = AttendanceState;
export type LearnerGroup = { id: string; name: string; version: number };
export type Placement = {
  enrollmentId: string;
  groupId: string | null;
  version: number;
};
export type Roll = {
  enrollmentId: string;
  sessionId: string;
  status: Status;
  version: number;
};
export type ClassroomData = {
  published: boolean;
  rosterVersion: number;
  groups: LearnerGroup[];
  placements: Placement[];
  attendance: Roll[];
  rosters: { sessionId: string; enrollmentIds: string[]; legacy: boolean }[];
};

export function classroomPath(cohortId: string) {
  return "/cohorts/" + cohortId + "/classroom";
}

export function getClassroom(cohortId: string, signal: AbortSignal) {
  return apiRequest<ClassroomData>("/admin" + classroomPath(cohortId), {
    signal,
  });
}
