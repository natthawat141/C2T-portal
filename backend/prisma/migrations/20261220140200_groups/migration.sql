CREATE TABLE "PublishedGroup" (
  "cohortId" TEXT NOT NULL,
  "groupId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "enrollmentIds" TEXT NOT NULL,
  PRIMARY KEY ("cohortId", "groupId")
);
INSERT INTO "PublishedGroup" ("cohortId", "groupId", "name", "enrollmentIds")
SELECT g."cohortId", g."id", g."name", COALESCE((SELECT json_group_array(p."enrollmentId") FROM "ClassPlacement" p JOIN "Enrollment" e ON e."id" = p."enrollmentId" WHERE p."groupId" = g."id" AND e."status" = 'approved'), '[]')
FROM "CohortGroup" g JOIN "Cohort" c ON c."id" = g."cohortId" WHERE c."groupsPublished" = true;
CREATE TABLE "PublishedGroupMessage" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "cohortId" TEXT NOT NULL,
  "groupId" TEXT NOT NULL,
  "enrollmentId" TEXT NOT NULL,
  "text" TEXT NOT NULL,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "PublishedGroupMessage_cohortId_groupId_createdAt_idx" ON "PublishedGroupMessage"("cohortId", "groupId", "createdAt");
CREATE TABLE "PublishedGroupMembership" (
  "cohortId" TEXT NOT NULL,
  "groupId" TEXT NOT NULL,
  "enrollmentId" TEXT NOT NULL,
  "joinedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("cohortId", "groupId", "enrollmentId")
);
INSERT INTO "PublishedGroupMembership" ("cohortId", "groupId", "enrollmentId", "joinedAt")
SELECT g."cohortId", g."groupId", j.value, '1970-01-01T00:00:00.000Z' FROM "PublishedGroup" g, json_each(g."enrollmentIds") j;
