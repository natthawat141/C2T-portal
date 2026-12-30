import type { Exercise, Scene, Stop } from "@c2t/guide/tour";
import type { OfficeRole, PageKey } from "@c2t/types/office";
import type { Env } from "./context";
import { officeLessons } from "./lessons";
import { links } from "./navigation";

type Plan = [view: PageKey, goal: string, task: string];
const first: Record<OfficeRole, Plan> = {
  X: [
    "schedule",
    "สร้างกิจกรรมและติดตามคำตอบ",
    "ลองเปิดฟอร์ม ดูวิธีเลือกผู้รับ แล้วตามคนที่ยังไม่ตอบ",
  ],
  P: ["schedule", "เตรียมกิจกรรมประจำรุ่น", "ดูวิธีใส่สถานที่และตรวจคำเชิญก่อนส่ง"],
  L: ["tasks", "แบ่งงานให้ RM", "ตรวจงานที่ยังไม่มีคนรับและเลือกสมาชิกเพื่อมอบงาน"],
  H: ["tasks", "ตามงานในทีม", "ตรวจเวลานัดและหางานที่ต้องช่วยลูกทีม"],
  R: ["tasks", "เริ่มรับงานของฉัน", "หางานที่รอรับ เปิดรายละเอียด และดูว่าต้องติดต่อใคร"],
  C: ["cases", "เริ่มดูแลเคสบริการ", "หาคิวที่รับผิดชอบและตรวจสถานะก่อนตอบสมาชิก"],
  D: [
    "scores",
    "ตรวจคะแนนก่อนรับรอง",
    "ตรวจหลักฐานการเรียนและแยกคะแนนร่างออกจากผลที่ประกาศ",
  ],
  E: ["scores", "ให้คะแนนกลุ่ม", "ตรวจคาบและกลุ่มที่ได้รับมอบหมายก่อนส่งผลให้ผู้รับรอง"],
  B: [
    "deals",
    "รับช่วงดีลจาก RM",
    "ตรวจสรุปและเวลานัดของดีลที่ได้รับ แล้วบันทึกผลให้ RM ทราบ",
  ],
  Y: ["deals", "อัปเดตงานที่ได้รับ", "ตรวจเฉพาะสรุปที่ทีมส่งให้ และรายงานผลก่อนสิทธิ์หมดอายุ"],
  V: ["report", "อ่านผลของรุ่น", "ดูยอดรวมและตรวจฐานที่ใช้คำนวณก่อนเปรียบเทียบ"],
  S: ["staff", "เปิดสิทธิ์ให้ทีมงาน", "ตรวจบัญชี คำอนุมัติ และประวัติการใช้สิทธิ์"],
  M: [
    "portal",
    "เริ่มใช้บริการสมาชิก",
    "ดูนัดครั้งถัดไป บัตรผู้เรียน ผลคะแนน และช่องทางคุยกับ RM",
  ],
};
const area = ".office-main ";
const head = area + ".bread h1";
const tab = (key: string) => '[data-tour-tab="' + key + '"]';
const nav = (key: string) => '[data-tour-nav="' + key + '"]';
const list =
  ".office-main .searchbox input, .office-main .toolbar, .office-main .tabs, .office-main .event-picker, .office-main .op-heading, .office-main .grid-scroll thead, .office-main .compact-primary, .office-main .empty h2";
const locators: Partial<Record<PageKey, string>> = {
  work: ".work-intro",
  schedule: ".office-main .tabs",
  tasks: ".office-main .tabs",
  queue: ".event-picker, .office-main .searchbox",
  chats: ".talk-list .op-search, .office-main .tabs, .talk-list button",
  scores: ".event-picker, .grade-caption, .office-main .tabs",
  report: ".op-heading, .op-numbers, .office-main .tabs",
  portal: ".office-main .tabs",
  invitations: ".event-picker, .office-main .tabs",
};
const stop = (
  target: string,
  title: string,
  text: string,
  hit = false,
): Stop => ({ target, title, text, hit });
function navigate(env: Env, view: PageKey, text: string) {
  const step = stop(nav(view), "เปิด" + links[view][0], text, true);
  return env.isMobile
    ? [
        stop(
          '.head button[aria-label="เปิดเมนู"]',
          "เปิดเมนู",
          "กดปุ่มนี้เพื่อดูงานที่คุณทำได้ในรุ่นนี้",
          true,
        ),
        step,
      ]
    : [step];
}
function practiceFor(env: Env): Exercise {
  const { role } = env.d.context;
  if (
    (role === "X" || role === "P") &&
    env.can("event.save") &&
    env.d.cohort.state !== "alumni"
  ) {
    return {
      name: "เชิญสมาชิกทั้งรุ่น",
      steps: [
        {
          title: "วันพุธนี้มีงานพบปะ",
          text: "ลองตั้งชื่องานสำหรับรุ่นฝึก 1 ในวันพุธ เวลา 09.00–12.00 น.",
          field: "ชื่อกิจกรรม",
          sample: "เช่น พบปะผู้บริหาร",
          choices: ["ใช้เวลานี้", "เผยแพร่ทันที"],
          hint: "ตรวจสถานที่และผู้รับก่อนส่ง",
        },
        {
          title: "กำหนดสถานที่",
          text: "สมาชิกจะเปิดแผนที่จากนัดนี้ กรอกชื่อสถานที่สมมติและห้อง",
          field: "สถานที่และห้อง",
          sample: "โรงแรมตัวอย่าง ห้อง A",
          choices: ["เพิ่มแผนที่ตัวอย่าง", "ข้ามสถานที่"],
          hint: "ระบุห้องและแผนที่เพื่อให้สมาชิกเดินทางได้",
        },
        {
          title: "เชิญใคร",
          text: "ต้องการเชิญผู้เรียนที่อนุมัติแล้วทั้งรุ่นฝึก 1",
          choices: ["ทั้งรุ่น · 100 คน", "กลุ่ม A · 10 คน"],
          hint: "เลือกทั้งรุ่นเมื่อเชิญผู้เรียนทุกกลุ่ม",
        },
        {
          title: "เก็บร่างแล้ว",
          text: "ตรวจชื่อกิจกรรม เวลา และผู้รับ 100 คน สมาชิกยังไม่เห็นร่างนี้",
          choices: ["ตรวจและเผยแพร่ในโหมดฝึก", "รอคำตอบจากร่าง"],
          hint: "ระบบเริ่มส่งคำเชิญหลังเผยแพร่",
        },
        {
          title: "ติดตามคำตอบ",
          text: "ส่งถึง 100 คน ตอบแล้ว 78 คน เลือกกลุ่มที่ RM ต้องติดตาม",
          choices: ["ยังไม่ตอบ 22 คน", "โทรทั้ง 100 คน"],
          hint: "ติดตามเฉพาะคนที่ยังไม่ตอบและตรวจงานเดิมก่อนโทร",
        },
      ],
      result:
        "ในรุ่นฝึกมี 22 คนที่ต้องติดตาม งานจริงเปิดคำเชิญและคำตอบ แล้วตรวจคิวโทรกิจกรรม ไม่มีการสร้างนัดหรือส่งคำเชิญจริง",
    };
  }
  const lessons = officeLessons(env, () => {});
  const view = first[role][0];
  const ordered = [...lessons].sort(
    (a, b) =>
      Number(b.current) - Number(a.current) ||
      Number(b.id === view) - Number(a.id === view),
  );
  const steps: Scene[] = ordered.slice(0, 3).map((l) => ({
    title: l.title,
    text: l.exercise[0],
    choices: [l.exercise[1], l.exercise[2]],
    hint: l.exercise[3],
  }));
  return { name: ordered[0].title, steps, result: ordered[0].outcome };
}
export function training(env: Env) {
  const { d, q, can } = env;
  const { role, pages, description } = d.context;
  if (q.view === "team") {
    const here = [
      stop(
        tab("chat"),
        "แชตภายใน",
        "เลือกห้องรวมเจ้าหน้าที่ทั้งรุ่น สร้างกลุ่มย่อย หรือทักคนเดียว รูปและไฟล์เห็นได้เฉพาะคนในห้อง แนบเคสได้เฉพาะแชตส่วนตัวเมื่อทั้งคู่เปิดเคสได้",
      ),
      stop(
        tab("board"),
        "บอร์ดงาน",
        can("internal.create")
          ? "มอบหมายให้ผู้รับหนึ่งคนและติดตามผลบนบอร์ด การมอบงานไม่เปลี่ยนเจ้าของเคส"
          : "เปิดงานที่รอรับ กดรับงาน แล้วบันทึกผลเมื่อทำเสร็จ ผู้มอบจะเห็นผลในแชตและบอร์ด",
      ),
    ];
    return {
      title: "คุยและติดตามงานภายในทีม",
      welcome: "เปิดแชตเพื่อติดต่อเจ้าหน้าที่ หรือเปิดบอร์ดเพื่อติดตามงานที่ต้องทำ",
      intro: here,
      here,
      practice: {
        name: "ส่งเคสให้ทีมช่วยตรวจ",
        steps: [
          {
            title: "ปรึกษาเพื่อนร่วมทีม",
            text: "หากต้องการให้ผู้มีสิทธิ์ช่วยตรวจเคส โดยยังไม่เปลี่ยนผู้ดูแล ควรทำอย่างไร",
            choices: ["แนบเคสในแชตภายใน", "โอนเจ้าของเคส"] as [string, string],
            hint: "ลิงก์เคสเปิดได้ตามสิทธิ์ของผู้รับ",
          },
        ],
        result: "ข้อความอยู่ในทีม เจ้าของเคสเดิมยังดูแลสมาชิกต่อ",
      },
    };
  }
  const [view, goal, task] = first[role];
  const lessonList = officeLessons(env, () => {});
  const newEvent =
    (role === "X" || role === "P") &&
    can("event.save") &&
    d.cohort.state !== "alumni";
  const title = view === "schedule" && !newEvent ? "ดูนัดและสถานที่" : goal;
  const welcome =
    view === "schedule" && !newEvent ? "ตรวจตารางกิจกรรมที่เผยแพร่ไว้ในรุ่นนี้" : task;
  const intro: Stop[] = [];
  if (role === "M") {
    intro.push(
      stop(
        tab("calendar"),
        "กำหนดการ",
        "กดดูนัดและสถานที่ ตรวจเวลาแล้วเลือกตอบรับเมื่อพร้อม",
        true,
      ),
      stop(
        ".portal-pane h3, .portal-pane strong, .portal-pane .section-head, [data-tour-tab=calendar]",
        "วันงาน",
        "ดูชื่อกิจกรรมและเวลา เมื่อต้องเช็กชื่อให้แสดง QR ของกิจกรรมนั้นที่จุดลงทะเบียน",
      ),
      stop(tab("profile"), "ข้อมูลของฉัน", "เปิดดูรหัสผู้เรียนและข้อมูลส่วนตัวของรุ่นนี้", true),
      stop(
        tab("learning"),
        "การเรียน",
        "เลือกดูแบบสำรวจหรือผลที่ผู้ดูแลประกาศแล้ว",
        true,
      ),
      ...navigate(
        env,
        "chats",
        "เปิดห้องดูแลเมื่อต้องการคุยกับ RM ตรวจชื่อห้องก่อนส่งข้อความ",
      ),
    );
  } else {
    intro.push(
      stop(
        ".head .cohort-picker, .bread h1",
        "ตรวจรุ่นก่อนเริ่ม",
        "รุ่น " +
          d.cohort.number +
          " · " +
          d.cohort.label +
          " · " +
          d.context.title +
          " — " +
          description,
      ),
      ...navigate(env, view, welcome),
    );
    if (newEvent) {
      intro.push(
        stop(
          "[data-tour-create]",
          "สร้างกิจกรรม",
          "เปิดฟอร์มดูตัวอย่างก่อน ยังไม่มีการส่งคำเชิญ",
          true,
        ),
        stop(
          '[data-tour-field="title"]',
          "ชื่อกิจกรรม",
          "ใส่ชื่อที่สมาชิกจะเห็นในตาราง ถ้าจัดทุกพุธให้กำหนดจำนวนครั้งในชุด และตรวจวันชนกัน",
        ),
        stop(
          '[data-tour-field="target"]',
          "เชิญใคร",
          "เลือกทั้งรุ่นหรือเฉพาะกลุ่ม ดูจำนวนสมาชิกที่จะได้รับคำเชิญก่อนเผยแพร่",
        ),
        stop(
          '[data-tour-field="starts"]',
          "วันและเวลา",
          "ใช้เวลาไทย ตรวจวันเริ่มและสิ้นสุดของนัดทุกครั้ง",
        ),
        stop(
          '[data-tour-field="venue"]',
          "สถานที่และห้อง",
          "ระบุห้องและแนบลิงก์แผนที่ในช่องถัดไป สมาชิกจะเปิดเส้นทางจากนัดได้",
        ),
        stop(
          ".edit-footer button:first-child",
          "ออกจากตัวอย่าง",
          "กดยกเลิกเพื่อปิดฟอร์มเปล่า งานจริงให้เก็บร่าง เปิดร่างแล้วเลือก ตรวจและเผยแพร่ เพื่อส่งคำเชิญ",
          true,
        ),
      );
      if (pages.includes("invitations"))
        intro.push(
          ...navigate(
            env,
            "invitations",
            "เปิดคำเชิญและคำตอบของกิจกรรมที่ประกาศแล้ว ตรวจคนที่ยังไม่ตอบก่อนส่งต่อให้ RM",
          ),
        );
      intro.push(
        stop(
          ".event-picker, .office-main .tabs, .bread h1",
          "ตรวจผลหลังเผยแพร่",
          "เลือกกิจกรรมที่ถูกต้อง แยกคนที่ส่งไม่ถึงกับคนที่ยังไม่ตอบ ฝึกส่งถึง 100 คนได้จาก ? โดยไม่กระทบสมาชิก",
        ),
      );
    } else if (view === "tasks") {
      intro.push(
        stop(
          tab("pending"),
          "งานรอรับ",
          "กดดูงานที่มอบหมายแล้วแต่ยังไม่มีผู้รับยืนยัน",
          true,
        ),
      );
      if (role === "R") {
        intro.push(
          stop(
            tab("all"),
            "ตรวจงานที่ต้องทำ",
            "เปิดทั้งหมดเพื่อเทียบกำหนดนัดกับสถานะ แม้ไม่มีงานรอรับก็อาจมีงานใกล้ครบกำหนด",
            true,
          ),
        );
        if (d.tasks.length)
          intro.push(
            stop(
              "[data-tour-task]",
              "เปิดงานแรก",
              "ดูชื่อสมาชิก ผู้มอบหมาย และเวลานัด การเปิดดูยังไม่ใช่การรับงาน",
              true,
            ),
            stop(
              ".task-next, .task-detail h2, .task-detail .op-actions",
              "อ่านสิ่งที่ต้องทำ",
              "ตรวจสิ่งที่รับปากกับสมาชิก งานที่รอรับต้องกดรับก่อนทำ เมื่อติดต่อแล้วให้บันทึกผลและนัดถัดไป",
            ),
            stop(
              'button[aria-label="ปิดรายละเอียดงาน"]',
              "กลับไปยังคิวงาน",
              "กดปิดรายละเอียดเพื่อกลับคิว การเปิดดูครั้งนี้ยังไม่ได้เปลี่ยนสถานะงาน",
              true,
            ),
          );
      } else {
        intro.push(
          stop(
            tab("overdue"),
            "งานเกินนัด",
            "กดดูงานเกินนัด ตรวจผู้รับและบันทึกล่าสุดก่อนทวงงาน",
            true,
          ),
          stop(
            ".head .head-tools .btn:last-child, .office-main .tabs",
            "ตรวจผู้รับก่อนมอบหมาย",
            "การมอบงานติดตามเฉพาะครั้งไม่เปลี่ยน RM หลัก ตรวจภาระงานและกำหนดส่งก่อนยืนยัน",
          ),
        );
      }
    } else {
      const row =
        ".compact-summary, .record-table tbody tr, .office-main .empty, .office-main .toolbar";
      const primary = ".head .head-tools .btn.primary, .office-main .toolbar";
      if (role === "C") {
        intro.push(
          stop(
            tab("received"),
            "หาเคสที่ยังไม่มีคนรับ",
            "กด รอผู้รับ เพื่อดูคิวกลางและเรื่องที่ส่งต่อถึงคุณ การเปิดคิวนี้ยังไม่ใช่การรับเคส",
            true,
          ),
          stop(
            tab("mine"),
            "กลับมาดูงานของฉัน",
            "กด ของฉัน เพื่อดูเคสที่คุณดูแลอยู่ ก่อนตอบให้ตรวจชื่อสมาชิกและผู้รับผิดชอบล่าสุด",
            true,
          ),
          stop(
            row,
            "ตอบสมาชิกหรือจดโน้ต",
            "เปิดเคสจากชื่อเรื่อง ตอบสมาชิกในช่องตอบกลับ ส่วนโน้ตภายในใช้คุยกับทีม ถ้าไม่มีรายการ ให้กลับไปดูคิวรอผู้รับ",
          ),
        );
      } else if (role === "B") {
        intro.push(
          stop(
            tab("board"),
            "ดูขั้นตอนดีล",
            "กด ขั้นตอนดีล เพื่อดูว่าเรื่องที่ RM ส่งมาอยู่ช่วงไหน",
            true,
          ),
          stop(
            ".pipeline .section-head, .pipeline, .office-main .toolbar",
            "หาดีลที่ต้องรับช่วง",
            "ดูจำนวนในแต่ละขั้น เปิดชื่อเรื่องเพื่อตรวจสรุปที่ RM ส่งมา ก่อนตกลงรับงาน",
          ),
          stop(
            tab("list"),
            "กลับมาดูนัดติดตาม",
            "กด รายการ เพื่อตรวจผู้ดูแล ขั้นตอนถัดไป และกำหนดติดตามของดีล",
            true,
          ),
          stop(
            row,
            "บันทึกผลให้เจ้าของเรื่องรู้",
            "หลังคุยกับสมาชิก ให้บันทึกสิ่งที่ตกลงและกำหนดติดตาม ถ้ายังรับงานไม่ได้ ให้คืนเรื่องพร้อมเหตุผล",
          ),
        );
      } else if (role === "Y") {
        intro.push(
          stop(
            ".office-main .searchbox input, .office-main .toolbar",
            "ค้นหาจากชื่อดีล",
            "พิมพ์ชื่อเรื่องที่ทีมส่งให้ คุณจะเห็นเฉพาะงานที่ได้รับสิทธิ์",
          ),
          stop(
            row,
            "ตรวจวันสิ้นสุดสิทธิ์",
            "เปิดชื่อดีลเพื่ออ่านสรุปและตรวจวันสิ้นสุดสิทธิ์ หากหาไม่พบให้ประสานเจ้าของเรื่อง",
          ),
          stop(
            ".tutor-trigger",
            "แจ้งความคืบหน้า",
            "รายงานสิ่งที่ทำและสิ่งที่ต้องการเพิ่มผ่านดีลเดิม ขอข้อมูลติดต่อจากเจ้าของเรื่องเท่านั้น ฝึกตัดสินใจได้ที่ ?",
          ),
        );
      } else if (role === "D") {
        intro.push(
          stop(
            ".grade-caption, .office-main .tabs",
            "อ่านผลสะสม",
            "คะแนนแนะนำมาจากหลักฐานการเรียน ตัวเลขที่ประกาศแล้วจึงเป็นผลที่สมาชิกเห็น",
          ),
          stop(
            tab("individual"),
            "ดูคะแนนรายคาบ",
            "กด คะแนนรายคาบ เพื่อตรวจการเข้าเรียนและการส่งแบบสำรวจก่อนรับรอง",
            true,
          ),
          stop(
            ".event-picker, .grade-caption, .office-main .tabs",
            "ตรวจชื่อและวันที่ของกิจกรรม",
            "เลือกคาบให้ตรง เปิดรายละเอียดเพื่อตรวจหลักฐาน หากมีรายการรอตรวจให้แก้ที่ต้นทางก่อนประกาศ",
          ),
          stop(
            tab("matrix"),
            "กลับมาที่ผลสะสม",
            "กด ผลสะสม เพื่อดูว่าคาบนี้มีผลต่อคะแนนรวมอย่างไร",
            true,
          ),
        );
      } else if (role === "E") {
        intro.push(
          stop(
            ".event-picker, .office-main .tabs, .bread h1",
            "ตรวจคาบที่จะประเมิน",
            "ตรวจรุ่น ชื่อกิจกรรม และวันที่ให้ตรงกับงานกลุ่มที่ได้รับมอบหมาย",
          ),
          stop(
            row,
            "เลือกกลุ่มให้ตรง",
            "ตรวจชื่อกลุ่มและสถานะคะแนนก่อนกดให้คะแนน หากยังไม่มีรายการ ให้ตรวจคาบและสิทธิ์กับทีมหลักสูตร",
          ),
          stop(
            ".compact-tools .btn, .record-table tbody .btn, .office-main .toolbar, .bread h1",
            "ให้คะแนนแล้วใครเห็น",
            "เมื่อกรอกคะแนนตามเกณฑ์แล้ว ให้บันทึกให้ผู้รับรองตรวจ สมาชิกจะเห็นผลหลังมีการประกาศเท่านั้น",
          ),
        );
      } else if (role === "V") {
        intro.push(
          stop(
            ".op-report .op-title, .office-main .tabs",
            "เทียบรุ่นเดียวกัน",
            "ตรวจรุ่นและเวลาที่อัปเดต ตรวจตัวกรองกิจกรรมก่อนอ่านตัวเลข",
          ),
          stop(
            ".op-kpis button:first-child",
            "จำนวนครั้งที่เข้าเรียน",
            "คนเดียวมา 3 คาบจะนับ 3 ครั้ง กดจำนวนเข้าเรียนเพื่อดูว่าแต่ละกิจกรรมมีผู้เข้าร่วมกี่คน",
            true,
          ),
          stop(
            tab("surveys"),
            "เทียบกับการตอบแบบสำรวจ",
            "กด แบบสำรวจ ดูจำนวนคำตอบเทียบกับจำนวนสิทธิ์ของแบบที่ปิดแล้ว",
            true,
          ),
          stop(
            tab("overview"),
            "กลับภาพรวม",
            "กด ภาพรวม เพื่อกลับไปดูทุกตัวชี้วัด บทบาทนี้ดูเฉพาะยอดรวม",
            true,
          ),
        );
      } else if (role === "S") {
        intro.push(
          stop(
            ".office-main .searchbox input, .office-main .toolbar",
            "ตรวจบัญชีเดิม",
            "ค้นชื่อหรืออีเมลก่อนเพิ่มบัญชี เพื่อไม่สร้างเจ้าหน้าที่ซ้ำ",
          ),
          stop(
            primary,
            "บัญชีกับสิทธิ์แยกกัน",
            "บัญชีใหม่ต้องได้รับสิทธิ์ปฏิบัติงานในรุ่นที่กำหนดก่อน จึงจะเข้าถึงข้อมูลได้",
          ),
          ...navigate(
            env,
            "permissions",
            "กดเปิดบทบาทและสิทธิ์เพื่อตรวจคำขอ บัญชี และวันหมดอายุ",
          ),
          stop(
            tab("matrix"),
            "ดูขอบเขตแต่ละบทบาท",
            "กด ขอบเขตแต่ละบทบาท เพื่อเทียบสิทธิ์อ่านและแก้ไขก่อนดำเนินการ",
            true,
          ),
        );
      }
    }
  }
  const current = lessonList.find((l) => l.current);
  const overview = current
    ? [
        stop(head, current.title, current.steps[0]),
        stop(
          locators[q.view] || list,
          "ทำรายการ",
          current.steps.slice(1).join(" "),
        ),
        stop(".tutor-trigger", "ตรวจผล", current.outcome),
      ]
    : [
        stop(head, links[q.view][0], description),
        stop(
          ".tutor-trigger",
          "เมนูช่วยเหลือ",
          "เปิดคู่มือเพื่อค้นหาขั้นตอนและตรวจขอบเขตสิทธิ์ก่อนทำงาน",
        ),
      ];
  let here = overview;
  if (q.view === "work") {
    here = [
      stop(
        ".work-bell",
        "ตรวจแจ้งเตือน",
        "ดูงานที่ส่งมาถึงคุณและแนวทางฉบับใหม่ การเปิดอ่านยังไม่เปลี่ยนสถานะงาน",
      ),
      stop(
        ".work-focus, .rm-welcome, .rm-followups, .work-item, .work-scroll .empty",
        "เริ่มงานวันนี้",
        "ดูชื่อสมาชิก ดีล หรือกิจกรรมที่ต้องจัดการก่อน กดปุ่มตรงงานเพื่อดูรายละเอียดและตรวจผู้รับผิดชอบ",
      ),
      stop(
        ".work-tools button, .work-item, .work-calendar",
        "ตรวจงานที่เหลือ",
        "แต่ละการ์ดเปิดงานตามสิทธิ์ของคุณ ถ้ามีหลายคิว กดดูทุกคิวเพื่อกรองตามความเร่งด่วน",
      ),
    ];
  }
  if (q.view === "schedule" && !q.id) {
    here = [
      stop(
        tab("calendar"),
        "ลองดูปฏิทิน",
        "กดปฏิทินเพื่อดูว่าวันที่จะจัดงานมีนัดอยู่แล้วหรือยัง",
        true,
      ),
      stop(
        tab("list"),
        "กลับรายการ",
        "เลือกรายการเพื่อดูวัน เวลา สถานที่ และสถานะของแต่ละนัด",
        true,
      ),
      newEvent
        ? stop(
            "[data-tour-create]",
            "เริ่มสร้างกิจกรรม",
            "กดปุ่มนี้เมื่อต้องการสร้างงานใหม่ การเก็บร่างยังไม่ส่งคำเชิญ เลือกโหมดฝึกจาก ? เพื่อทดลองเผยแพร่",
          )
        : stop(
            ".office-main .searchbox input, .office-main .toolbar",
            "ค้นหานัด",
            "ค้นหาด้วยชื่อกิจกรรมและตรวจวันเวลาก่อนแจ้งสมาชิก",
          ),
    ];
  }
  if (q.view === "tasks" && !q.id && q.tab !== "roster") {
    here = [
      stop(
        tab("pending"),
        "รอรับงาน",
        "กดเพื่อแยกงานที่มอบหมายแล้วแต่ยังไม่มีคนยืนยันรับ",
        true,
      ),
      stop(
        tab("overdue"),
        "ตรวจงานเกินนัด",
        "กดตรวจงานที่เลยกำหนด งานหนึ่งรายการอาจอยู่ทั้งสองหมวด",
        true,
      ),
      stop(
        tab("open"),
        "กลับมาที่งานค้าง",
        "กดงานค้างเพื่อดูทุกงานที่ยังไม่ปิด เลือกเปิดงานอ่านบันทึกล่าสุดก่อนติดต่อ",
        true,
      ),
    ];
  }
  if (q.view === "chats") {
    const rooms = d.chat?.threads ?? [];
    const room = rooms.find((r) => r.id === q.id);
    if (room) {
      here = [
        stop(
          ".talk-heading",
          "ตรวจห้องและผู้รับ",
          room.kind === "direct"
            ? "ห้องนี้ใช้ติดต่อส่วนตัวกับทีมดูแล ตรวจชื่อผู้รับก่อนส่ง"
            : "สมาชิกคนอื่นในกลุ่มอ่านข้อความได้ เรื่องส่วนตัวให้ใช้ห้องดูแล",
        ),
        room.invited || room.restricted || room.readOnly
          ? stop(
              ".talk-body .empty, .talk-compose, .talk-heading",
              "เมื่อยังส่งไม่ได้",
              "ตรวจสถานะห้องและสิทธิ์การตอบ อย่าใช้ห้องอื่นส่งข้อมูลแทน",
            )
          : stop(
              ".talk-compose textarea, .talk-compose, .talk-heading",
              "พิมพ์ข้อความตรงนี้",
              "ตรวจข้อความก่อนส่ง ข้อความในห้องสนทนาจะแสดงให้ผู้รับเห็น",
            ),
      ];
    } else {
      here = [
        stop(
          ".office-main .tabs, .talk-list .op-search",
          "เลือกประเภทห้อง",
          can("chat.send")
            ? "เลือกแชต RM สำหรับเรื่องส่วนตัว เลือกกลุ่มเมื่อต้องการคุยกับทุกคนในห้อง"
            : "เลือกห้องกลุ่มที่คุณได้รับสิทธิ์ ตรวจผู้เข้าร่วมก่อนส่งข้อความ",
        ),
        stop(
          ".talk-list input, .talk-list .talk-preview, .op-heading, .office-main .tabs",
          "ค้นหาห้อง",
          "เลือกห้องจากชื่อสมาชิกหรือชื่อกลุ่ม เปิดห้องแล้วตรวจผู้รับอีกครั้งก่อนพิมพ์",
        ),
      ];
    }
  }
  if (
    q.view === "surveys" &&
    !q.id &&
    !q.kind &&
    can("poll.save") &&
    d.cohort.state !== "alumni"
  ) {
    here = [
      stop(
        ".head .btn.primary, .bread h1",
        "สร้างแบบสำรวจ",
        "เลือกกิจกรรมให้ตรงกับรุ่น เพิ่มคำถามทีละข้อแล้วตรวจตัวอย่างก่อนเปิดรับ",
      ),
      stop(
        ".office-main .searchbox input, .toolbar",
        "ย้อนดูคำตอบ",
        "ค้นหาชื่อแบบสำรวจแล้วเปิดรอบที่ต้องการ ดูยอดตอบและคำตอบที่เปิดให้คุณเห็น",
      ),
    ];
  }
  if (q.view === "attendance" && !q.event) {
    here = [
      stop(
        ".op-session h2, .office-main .empty",
        "เลือกรอบตามวัน",
        "แยกรอบที่กำลังเช็กชื่อออกจากรอบที่ปิดแล้ว หากยังไม่มีนัดให้ตรวจการเผยแพร่กิจกรรม",
      ),
      stop(
        ".op-cards button, .office-main .empty",
        "ตรวจชื่อกิจกรรม",
        can("attendance.open")
          ? "เปิดกิจกรรมที่ต้องการ ตรวจรายชื่อก่อนเปิดรอบ และตรวจยอดตกค้างก่อนปิด"
          : "เปิดกิจกรรมเพื่อดูจำนวนคนที่เข้าร่วมและสถานะล่าสุด",
      ),
    ];
  }
  if (q.view === "members" && !q.id)
    here = [
      stop(
        ".office-main .searchbox input, .office-main .toolbar",
        "ค้นหาสมาชิก",
        "ค้นจากชื่อหรือรหัส ตรวจรุ่นและผู้ดูแลหลักก่อนเปิดประวัติ",
      ),
      stop(
        ".office-main .record-table thead, .office-main .compact-primary, .office-main .empty, .toolbar",
        "แยกงานออกจากเจ้าของสมาชิก",
        can("task.assign")
          ? "มอบหมายงานเฉพาะครั้งเมื่อให้คนอื่นช่วยโทร เปลี่ยนผู้ดูแลหลักเฉพาะเมื่อมีการส่งมอบหน้าที่ดูแล"
          : "ตรวจชื่อผู้ดูแลและประวัติล่าสุดเพื่อป้องกันการติดต่อซ้ำ",
      ),
    ];
  return { title, welcome, intro, here, practice: practiceFor(env) };
}
