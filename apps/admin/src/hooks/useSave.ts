import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { Detail } from "@/api/cohortTypes";
import { submit } from "@/api/staffApi";

export function useSave(data: Detail, close: () => void) {
  const cache = useQueryClient();
  return useMutation({
    mutationFn: ({
      path,
      body,
      method = "POST",
    }: {
      path: string;
      body: unknown;
      method?: "PATCH" | "POST";
    }) => submit("/cohorts/" + data.id + "/" + path, body, method),
    onSuccess: async () => {
      await cache.invalidateQueries({ queryKey: ["cohorts"] });
      close();
    },
    onError: () => void cache.invalidateQueries(),
  });
}
