import type { NetworkNode } from "./office-network.js";

export type NetworkHit = { node: NetworkNode; score: number; reason: string };

// Rules only equate alternate spellings, never infer a business relationship.
function canonical(raw: string) {
  return raw
    .normalize("NFKC")
    .replace(/\u0e4d\u0e32/gu, "ำ")
    .toLowerCase()
    .replace(
      /mercede[sz][ -]?benz|เมอร์เซเด[สซ]?[ -]?เบนซ์?|เบ[๊้]?นซ์?|奔驰|賓士|宾士|\bbenz\b/gu,
      " benz ",
    )
    .replace(/\b(?:th?on(?:g)?[ -]?(?:lo[rh]?|law))\b|通罗/gu, " ทองหล่อ ")
    .replace(
      /กรุงเทพมหานคร|กรุงเทพฯ?|กทม\.?|\b(?:bkk|bangkok)\b|曼谷/gu,
      " กรุงเทพ ",
    )
    .replace(/\bchiang[ -]?mai\b|清迈/gu, " เชียงใหม่ ")
    .replace(/\bshanghai\b|上海/gu, " เซี่ยงไฮ้ ")
    .replace(/\bphuket\b|普吉岛?/gu, " ภูเก็ต ")
    .replace(/\bshenzhen\b|深圳/gu, " เซินเจิ้น ")
    .replace(/\bguangzhou\b|广州/gu, " กวางโจว ")
    .replace(/\bbeijing\b|北京/gu, " ปักกิ่ง ")
    .replace(/\b(?:logistics?|shipping)\b|โลจิสติกส์?|物流/gu, " ขนส่ง ")
    .replace(/\bimport(?:er|ing)?s?\b|进口商?/gu, " นำเข้า ")
    .replace(/\bexport(?:er|ing)?s?\b|出口商?/gu, " ส่งออก ")
    .replace(/\b(?:cars?|vehicles?|automobiles?)\b|汽车/gu, " รถยนต์ ")
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, " ")
    .trim();
}

const area =
  /ทองหล่อ|กรุงเทพ|เชียงใหม่|ภูเก็ต|เซี่ยงไฮ้|นนทบุรี|ปทุมธานี|สมุทรปราการ|พัทยา|ชลบุรี|ระยอง|บางนา|เชียงราย|ขอนแก่น|หาดใหญ่|หัวหิน|深圳|เซินเจิ้น|กวางโจว|ปักกิ่ง/gu;
export function knownNetworkArea(text: string) {
  const value = canonical(text);
  return value.match(area)?.[0] === value;
}

const buyer =
  /(?:ซื้อ|เช่าซื้อ|อยากได้|หา|จัดหา|ขาย|จำหน่าย)\s*(?:รถ|benz)|รถ(?:ยนต์)?(?:ใหม่|ป้ายแดง|บริษัท|องค์กร)|\b(?:buy|buying|purchase|dealer|fleet|sell)\b.*(?:benz|รถยนต์)|买车|买\s*benz/u;
const builder =
  /(?:สร้าง|ก่อสร้าง|ปลูก|ต่อเติม)\s*(?:บ้าน|ที่พักอาศัย)|รับเหมา(?:ก่อสร้าง)?|\b(?:construction|home builder|build (?:a )?(?:home|house))\b|建房|盖房|建筑公司/u;
const designer = /ออกแบบบ้าน|สถาปนิก|architect(?:ure)?|建筑师/u;
const materials = /วัสดุก่อสร้าง|วัสดุสร้างบ้าน|建材/u;
const repair = /(?:อู่|ศูนย์บริการ|ซ่อม|อะไหล่|แต่งรถ|บำรุงรักษา|repair|维修)/u;
const sales =
  /จำหน่าย|จัดหา|ขาย|โชว์รูม|ตัวแทน|ดีลเลอร์|dealer|fleet|汽车销售|经销商/u;
const lookingFor =
  /(?:ใคร|คนที่|บริษัทที่|รายชื่อผู้|ลูกค้าที่)\s*(?:กำลังมองหา|มองหา|กำลังหา|ต้องการ|อยาก|สนใจ)|\bwho (?:is looking for|needs|wants)\b|谁(?:想要|需要)/u;
const seeks =
  /^(?:ลูกค้า|อยาก|ต้องการ|กำลังหา|มองหา|สนใจซื้อ|ผู้ซื้อ|ผู้ใช้|มีรถ|ขับรถ|ใช้รถ|เจ้าของรถ|สะสมรถ|ชอบรถ|(?:เคย|รับ|สนใจ|กำลัง)?ซื้อ(?:รถ|บ้าน)|กำลังสร้าง|looking for|wants? to|buyer|买家)/u;
const homeOffer =
  /รับสร้าง|รับเหมา|สร้างบ้าน|ปลูกบ้าน|งานสร้างบ้าน|ก่อสร้าง|construction|home builder|建房|盖房|建筑公司/u;
const transport =
  /รถยนต์|ขายรถ|จำหน่ายรถ|จัดหารถ|รถองค์กร|รถบริษัท|รถใหม่|รถหรู|รถป้ายแดง|รถมือสอง|โชว์รูมรถ|ยานยนต์|automotive|\bbenz\b|车行|汽车/u;

// This also gates OpenRouter before an assistant request leaves Workspace.
export function networkQuestion(raw: string) {
  const q = canonical(raw);
  return (
    /เครือข่าย|ใครรู้จัก|ใครช่วยแนะนำ|ใครพอจะแนะนำ|พาไปรู้จัก|ใครรับ|ใครขาย|ที่ไหนขาย|หาผู้|หาโรงงาน|หาเจ้าของ|มีคนรู้จัก|ใครทำธุรกิจ|ใครแนะนำ|ช่วยแนะนำ(?:คน|บริษัท|ผู้)|หาคน|หาบริษัท|คอนเน[กค]ชั่?น|ศิษย์เก่า|\b(?:network|connections?|alumni|benz|who knows)\b|ใคร(?:เคย)?รับเหมา|谁认识/u.test(
      q,
    ) ||
    lookingFor.test(q) ||
    buyer.test(q) ||
    builder.test(q) ||
    designer.test(q) ||
    materials.test(q)
  );
}
function parse(raw: string) {
  let q = canonical(raw);
  const demand = lookingFor.test(q);
  if (demand) q = q.replace(lookingFor, " ");
  const alumni = /ศิษย์เก่า|\balumni\b/u.test(q);
  const year = q.match(/(?:รุ่น(?:ที่)?|cohort)\s*(\d+)/u)?.[1];
  const missing =
    q.match(/(?:ถ้า|หาก|เวลา|ตอน)\s*([^\s]{1,40})\s*ไม่อยู่/u) ??
    q.match(/^([^\s]{1,40})\s*ไม่อยู่/u);
  if (missing) q = q.replace(missing[0], "");
  const regions = [...new Set(q.match(area) ?? [])];
  q = q.replace(area, " ");
  const buy = !demand && buyer.test(q) && !repair.test(q);
  const build =
    !demand && builder.test(q) && !materials.test(q) && !designer.test(q);
  if (buy)
    q = q.replace(
      /รถ(?:ยนต์)?(?:ใหม่|ป้ายแดง|บริษัท|องค์กร)?|(?:ในนาม|สำหรับ)\s*(?:บริษัท|องค์กร)|จัดหา|อยากได้|อยากซื้อ|ซื้อ|เช่าซื้อ|ขาย|จำหน่าย|\b(?:buy|buying|purchase|dealer|fleet|sell|corporate)\b|买车?/gu,
      " ",
    );
  if (build)
    q = q.replace(
      /(?:รับเหมา)?(?:ก่อสร้าง|ปลูก|ต่อเติม|สร้าง)\s*(?:บ้าน(?:เดี่ยว)?|ที่พักอาศัย)?|รับเหมา|\b(?:construction|home builder|build (?:a )?(?:home|house))\b|建房|盖房|建筑公司/gu,
      " ",
    );
  const terms = q
    .replace(
      /เครือข่าย(?:ธุรกิจ)?|ศิษย์เก่า|(?:รุ่น(?:ที่)?|cohort)\s*\d+|รู้จัก|ผู้ประสาน|ใครพอจะแนะนำ|ใครช่วยแนะนำ|มีใคร|ใคร|ช่วยหา|หาคน|หาบริษัท|หาผู้|คอนเน[กค]ชั่?น|พาไป|ผ่านใคร|ให้ครอบครัว|ให้ได้|ประสานผ่าน|ประสาน|ช่วย|ค้นหา|ค้น|แนะนำ|มีคน|เรามี|ที่อยู่|อยู่ที่|เกี่ยวกับ|ด้าน|เรื่อง|แถว|หน่อย|บ้าง|ครับ|ค่ะ|คะ|ได้ไหม|ไหม|มั้ย|หรือเปล่า|อยากจะ|อยาก|ต้องการ|ที่ไหน|จังหวัด|พื้นที่|ย่าน|ใน|ที่|ผ่าน|ผู้|给我推荐|帮我找|有没有|谁认识|想要|我想|我要|可以|推荐|有人|认识|帮忙|找|的|在|吗/gu,
      " ",
    )
    .replace(
      /\b(?:bd network|network|connections?|search|find|alumni|who|knows?|someone|looking|for|recommend|me|please|a|an|the|in|to|i|want|can|help|with)\b/gu,
      " ",
    )
    .trim()
    .split(/\s+/u)
    .filter(
      (word) =>
        word &&
        ![
          "ขอ",
          "ดู",
          "มี",
          "เลย",
          "ได้",
          "ให้",
          "และ",
          "แล้ว",
          "ทำ",
          "ทั้งหมด",
          "อะไร",
          "งาน",
          "ทำอะไร",
          "เรา",
          "ผม",
          "หา",
          "ถ้า",
          "หาก",
          "พอจะ",
          "บริษัท",
          "องค์กร",
          "ช่วยได้",
        ].includes(word),
    );
  return {
    terms,
    alumni,
    year,
    regions,
    buy,
    build,
    demand,
    absent: missing?.[1],
  };
}

// Permit a single transcription slip in longer words. Never use this to
// join records or as an identity check.
function similar(a: string, b: string) {
  if (a.length < 5 || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  if (a.length === b.length)
    return (
      a.slice(i + 1) === b.slice(i + 1) ||
      (a[i] === b[i + 1] &&
        a[i + 1] === b[i] &&
        a.slice(i + 2) === b.slice(i + 2))
    );
  return a.length > b.length
    ? a.slice(i + 1) === b.slice(i)
    : a.slice(i) === b.slice(i + 1);
}

const normalized = (...fields: (string | undefined)[]) =>
  canonical(fields.filter(Boolean).join(" "));

/** Pass only a projection already filtered by account, grant and cohort.
 * Help requests, private notes, contact channels and needs are not offers. */
export function searchNetwork(
  nodes: readonly NetworkNode[],
  raw: string,
): NetworkHit[] {
  const query = parse(raw.slice(0, 2000));
  const { terms, alumni, year, regions, buy, build, demand, absent } = query;
  const hits: NetworkHit[] = [];
  if (
    raw.trim() &&
    !terms.length &&
    !alumni &&
    !year &&
    !regions.length &&
    !buy &&
    !build &&
    !demand &&
    !absent &&
    !/^(?:เครือข่าย(?:ธุรกิจ)?|ทั้งหมด|network|bd network|connections?)$/i.test(
      raw.trim(),
    )
  )
    return hits;
  for (const node of nodes) {
    if (node.kind === "referral") continue;
    const courses = (node.cohorts ?? []).filter(
      (c) => (!alumni || c.alumni) && (!year || String(c.number) === year),
    );
    if ((alumni || year) && !courses.length) continue;
    if (demand && !node.need?.trim()) continue;
    const identity = normalized(node.name, node.company, node.aliases);
    const owners = normalized(node.owner, node.via, node.backupName);
    if (
      absent &&
      (!canonical(node.owner).includes(absent) ||
        !node.backupName ||
        canonical(node.backupName).includes(absent) ||
        canonical(node.via ?? "").includes(absent) ||
        node.availability === "closed")
    )
      continue;
    const offers = [
      node.topic,
      node.personal?.topic,
      ...courses.map((c) => c.topic),
    ].filter((s): s is string => !!s && !seeks.test(s.trim()));
    const topic = normalized(...offers, node.position);
    const service = topic + " " + identity;
    const places = normalized(
      node.place,
      node.personal?.place,
      ...courses.map((c) => c.place),
    );
    const facts = demand
      ? canonical(node.need ?? "")
      : service + " " + places + " " + owners;
    if (regions.some((region) => !(facts + " " + places).includes(region)))
      continue;
    if ((buy || build) && node.availability === "closed") continue;
    if (
      buy &&
      (!transport.test(service) ||
        (!sales.test(service) &&
          (repair.test(service) || !transport.test(topic))))
    )
      continue;
    const related =
      build &&
      (designer.test(service) || materials.test(service)) &&
      !/รับสร้างบ้าน|รับเหมา/u.test(service);
    if (build && !related && !homeOffer.test(service)) continue;
    if ((buy || build) && !offers.length && seeks.test(node.topic.trim()))
      continue;
    let near = false;
    if (
      !terms.every((term) => {
        if (facts.includes(term)) return true;
        if (!facts.split(/\s+/u).some((word) => similar(term, word)))
          return false;
        near = true;
        return true;
      })
    )
      continue;
    const exactName =
      !demand && terms.length > 0 && terms.every((t) => identity.includes(t));
    const evidence =
      node.events?.filter((e) => e.outcome === "introduced").length ?? 0;
    const score =
      (near ? 0 : 50) +
      (related ? 0 : 40) +
      (exactName ? 5 : 0) +
      (node.availability === "ready"
        ? 8
        : node.availability === "closed"
          ? -10
          : 0) +
      Math.min(3, evidence) +
      (regions.length && regions.every((r) => places.includes(r)) ? 5 : 0);
    const reason = [
      near ? "สะกดใกล้เคียง" : "",
      related
        ? designer.test(service)
          ? "บริการที่เกี่ยวข้อง · ออกแบบบ้าน"
          : "บริการที่เกี่ยวข้อง · วัสดุก่อสร้าง"
        : "",
      absent ? "ประสานสำรองผ่าน " + node.backupName : "",
      demand
        ? "กำลังมองหา · " + node.need
        : (offers.find((s) => terms.some((t) => canonical(s).includes(t))) ??
          offers[0] ??
          (exactName ? "ชื่อตรงกับคำค้น" : "")),
      regions.length && regions.some((r) => !places.includes(r))
        ? "ตรวจสอบพื้นที่ให้บริการ"
        : "",
    ]
      .filter(Boolean)
      .join(" · ");
    hits.push({ node, score, reason });
  }
  return hits.sort(
    (a, b) =>
      b.score - a.score ||
      (b.node.lastContact ?? "").localeCompare(a.node.lastContact ?? ""),
  );
}
