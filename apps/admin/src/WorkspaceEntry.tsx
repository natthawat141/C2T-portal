import { lazy } from "react";
import { isLocalDemo } from "@c2t/api-client";

export const Workspace =
  import.meta.env.DEV && isLocalDemo
    ? lazy(() => import("./DemoWorkspace"))
    : lazy(() => import("./ConnectedAdmin"));
