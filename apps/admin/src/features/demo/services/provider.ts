import type {
  BaseRecord,
  DataProvider,
  GetOneParams,
  UpdateParams,
} from "@refinedev/core";
import { seed, localDay, type Cohort } from "../workspace";

function key(resource: string, id: string | number) {
  if (resource !== "cohorts" || (id !== "01" && id !== "02"))
    throw Error("Unknown demo cohort");
  return "c2t.staff.preview.v1." + id;
}
function read(resource: string, id: string | number) {
  const storeKey = key(resource, id);
  const fallback = seed(String(id));
  try {
    const cached = sessionStorage.getItem(storeKey);
    if (cached) {
      const parsed = JSON.parse(cached) as Cohort;
      if (
        parsed.id === id &&
        parsed.date === localDay() &&
        Array.isArray(parsed.tasks) &&
        Array.isArray(parsed.people)
      )
        return parsed;
    }
  } catch {
    /* Read-only preview when storage is unavailable. */
  }
  return fallback;
}
const unsupported = async () => {
  throw Error("This preview only supports cohort operations");
};
// The aggregate snapshot lets the preview commit the roster, queue and activity together.
// The live service must re-check permissions, reassignment and release rules.
export const provider: DataProvider = {
  getApiUrl: () => "",
  async getOne<T extends BaseRecord>({ resource, id }: GetOneParams) {
    return { data: read(resource, id) as unknown as T };
  },
  async update<T extends BaseRecord, V>({
    resource,
    id,
    variables,
  }: UpdateParams<V>) {
    const storeKey = key(resource, id);
    const value = variables as unknown as Cohort;
    if (value.id !== id) throw Error("Wrong cohort");
    sessionStorage.setItem(storeKey, JSON.stringify(value));
    return { data: value as unknown as T };
  },
  getList: unsupported,
  create: unsupported,
  deleteOne: unsupported,
};
