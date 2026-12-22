import { BadRequestException } from "@nestjs/common";
import { z } from "zod";
import { assert } from "./facts.js";
export class Input {
  readonly raw: Record<string, unknown>;
  constructor(raw: unknown) {
    const v = z.record(z.string(), z.unknown()).safeParse(raw);
    if (!v.success) throw new BadRequestException("รูปแบบคำสั่งไม่ถูกต้อง");
    this.raw = v.data;
  }
  has(k: string) {
    return Object.hasOwn(this.raw, k);
  }
  text(k: string, max = 250, optional = false) {
    const v = this.raw[k];
    if (v === undefined && optional) return "";
    assert(
      typeof v === "string" &&
        v.trim().length <= max &&
        (optional || v.trim().length > 0),
      "กรุณาตรวจช่อง " + k + " ความยาวไม่เกิน " + max + " ตัวอักษร",
    );
    return v.trim();
  }
  id(k = "id", optional = false) {
    const id = this.text(k, 150, optional);
    assert(
      (optional && !id) || /^[a-zA-Z0-9_.:@-]+$/.test(id),
      "รหัสรายการไม่ถูกต้อง",
    );
    return id;
  }
  one<const T extends string>(field: string, options: readonly T[]) {
    const value = this.text(field);
    assert(options.includes(value as T), "ตัวเลือกไม่ถูกต้อง");
    return value as T;
  }
  bool(k: string) {
    const v = this.raw[k];
    assert(v === true || v === false || v === undefined, "ค่าตัวเลือกไม่ถูกต้อง");
    return v === true;
  }
  num(k: string, min: number, max: number, defaultValue?: number) {
    if (!this.has(k) && defaultValue !== undefined) return defaultValue;
    const v = this.raw[k];
    assert(
      (typeof v === "number" || (typeof v === "string" && /^\d+$/.test(v))) &&
        Number.isSafeInteger(Number(v)) &&
        Number(v) >= min &&
        Number(v) <= max,
      "กรุณาระบุตัวเลขระหว่าง " + min + " ถึง " + max,
    );
    return Number(v);
  }
  date(k: string, optional = false, future = false) {
    const v = this.text(k, 60, optional);
    if (optional && !v) return "";
    assert(Number.isFinite(Date.parse(v)), "วันเวลาไม่ถูกต้อง");
    assert(!future || Date.parse(v) > Date.now(), "กรุณาเลือกเวลาในอนาคต");
    return new Date(v).toISOString();
  }
  ids(k = "ids", allowEmpty = false, max = 1000) {
    const rows = z
      .array(z.string().regex(/^[a-zA-Z0-9_.:@-]{1,150}$/))
      .min(allowEmpty ? 0 : 1)
      .max(max)
      .safeParse(this.raw[k]);
    assert(rows.success, "กรุณาเลือกรายการให้ถูกต้อง");
    assert(new Set(rows.data).size === rows.data.length, "พบรายการซ้ำ");
    return rows.data;
  }
  rows(k: string, max = 500) {
    const v = this.raw[k];
    assert(
      Array.isArray(v) && v.length > 0 && v.length <= max,
      "จำนวนรายการเกินขอบเขตหรือไม่มีรายการ",
    );
    return v.map((x) => new Input(x));
  }
  map(k = "map") {
    const raw = this.text(k, 600, true);
    if (!raw) return "";
    const parsed = z.url().safeParse(raw);
    assert(
      parsed.success &&
        new URL(raw).protocol === "https:" &&
        !new URL(raw).username &&
        !new URL(raw).password,
      "กรุณาใส่ลิงก์ที่ขึ้นต้นด้วย https:// และไม่ระบุรหัสผ่าน",
    );
    return raw;
  }
}
