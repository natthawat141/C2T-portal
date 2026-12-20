import { StrictMode, Suspense } from "react";
import { createRoot } from "react-dom/client";
import { createBrowserRouter, RouterProvider } from "react-router";
import {
  MantineProvider,
  Alert,
  Button,
  Container,
  Loader,
} from "@mantine/core";
import { DatesProvider } from "@mantine/dates";
import dayjs from "dayjs";
import buddhistEra from "dayjs/plugin/buddhistEra";
import "dayjs/locale/th";
import "@mantine/core/styles.css";
import "@mantine/dates/styles.css";
import "@mantine/spotlight/styles.css";
import "./base.css";
import { theme } from "./theme";
import { Workspace } from "./WorkspaceEntry";

dayjs.extend(buddhistEra);
const router = createBrowserRouter([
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

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <MantineProvider theme={theme} forceColorScheme="light">
      <DatesProvider settings={{ locale: "th", firstDayOfWeek: 1 }}>
        <RouterProvider router={router} />
      </DatesProvider>
    </MantineProvider>
  </StrictMode>,
);
