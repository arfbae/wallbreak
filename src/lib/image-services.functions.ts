import { createServerFn } from "@tanstack/react-start";
import { requireOwner } from "./owner-middleware";
import { savedImageServiceStatus } from "./image-service-status";

/** Only availability flags leave the server, never credentials or key fragments. */
export const getSavedImageServices = createServerFn({ method: "GET" })
  .middleware([requireOwner])
  .handler(async () => {
    return savedImageServiceStatus(process.env);
  });
