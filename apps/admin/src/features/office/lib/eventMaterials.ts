import type { OfficeAttachment, OfficeContext } from "@c2t/types/office";
import { Problem, uploadOfficeMaterial } from "@c2t/api-client/office";
import type { Data } from "./context";

export type Item = File | OfficeAttachment;
export const selection = (v: Data) => (v.materialFiles ?? []) as Item[];

export function materialUpload(context: OfficeContext) {
  // Keep retries in this editor scoped to the same files and grant. Never
  // serialize File objects, contents or storage credentials into a command.
  const uploaded = new WeakMap<File, string>();
  return async (v: Data) => {
    const materialIds: string[] = [];
    for (const item of selection(v)) {
      if (!(item instanceof File)) {
        materialIds.push(item.id);
        continue;
      }
      let id = uploaded.get(item);
      if (!id) {
        try {
          id = (await uploadOfficeMaterial(context, item)).id;
        } catch (error) {
          if (error instanceof Problem) throw error;
          throw new Error("อัปโหลดไม่สำเร็จ กรุณาลองอีกครั้ง · " + item.name, {
            cause: error,
          });
        }
        uploaded.set(item, id);
      }
      materialIds.push(id);
    }
    return { ...v, materialFiles: undefined, materialIds };
  };
}
