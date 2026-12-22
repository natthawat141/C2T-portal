import { Suspense } from "react";
import { createBrowserRouter } from "react-router";
import { Alert, Button, Container, Loader } from "@mantine/core";
import { Workspace } from "./WorkspaceEntry";

export function createAdminRouter() {
  return createBrowserRouter([
    {
      path: "/admin",
      element: (
        <Suspense fallback={<Loader m="xl" aria-label="กำลังเปิดพื้นที่ทำงาน" />}>
          <Workspace />
        </Suspense>
      ),
      errorElement: (
        <Container size="sm" py="xl">
          <Alert color="red" title="เปิดพื้นที่ทำงานไม่ได้">
            <Button onClick={() => window.location.reload()}>ลองใหม่</Button>
          </Alert>
        </Container>
      ),
    },
  ]);
}
