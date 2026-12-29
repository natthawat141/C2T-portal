# ตั้งค่าช่องทางเข้าสู่ระบบ C2T

เริ่มด้วย **Email OTP สำหรับสมาชิก และ Email OTP ตามด้วยแอป Authenticator สำหรับเจ้าหน้าที่ทุกคน** รวม Root Admin วิธีนี้ใช้ Supabase Auth ตรวจรหัสทั้งสองขั้น ต้องมีบริการส่งอีเมลสำหรับสมาชิกจริง ส่วน TOTP ใช้แอปบนเครื่องผู้ใช้ได้โดยไม่ต้องซื้อบริการส่ง SMS

คู่มือนี้เป็นรายการที่เจ้าของระบบต้องตั้งค่าก่อนเปิดแต่ละช่องทาง ยังไม่มีการเปลี่ยนค่า Supabase, Cloudflare หรือบัญชีผู้ให้บริการจริง ตัวอย่างใช้โดเมนสมมติ ให้แยกโครงการ บัญชีทดสอบ และข้อมูลรับรองของ staging ออกจาก production

## Supabase Auth และ Email OTP

1. ค่าเริ่มต้นสำหรับบัญชีที่ผูกไว้ล่วงหน้า ให้ไปที่ Authentication → Sign In / Providers ปิด **Allow new users to sign up** และการเข้าสู่ระบบแบบไม่ระบุตัวตน เปิด Email และการยืนยันอีเมล ใช้บัญชีที่ทีมตรวจสอบเจ้าของและผูกกับสมาชิกหรือเจ้าหน้าที่ไว้แล้วเท่านั้น C2T ขอรหัสด้วย `shouldCreateUser: false` ตาม [การตั้งค่า Auth](https://supabase.com/docs/guides/auth/general-configuration) และ [Email OTP](https://supabase.com/docs/guides/auth/auth-email-passwordless)
2. ตั้งรหัส **6 หลัก อายุ 300 วินาที** ที่ Email OTP length และ Email OTP expiration ตั้ง Minimum interval per user **60 วินาที** ที่ SMTP ให้ตรงกับหน้าจอและเวลาขอใหม่ อย่าใช้ค่าอายุเริ่มต้น 1 ชั่วโมง
3. ที่ Authentication → Emails → Templates ปรับทั้ง **Magic link or OTP** สำหรับบัญชียืนยันแล้ว และ **Confirm sign up** สำหรับบัญชีที่รอยืนยัน ใช้ `{{ .Token }}` ในเนื้อหาแทนลิงก์ ไม่มีรหัสในหัวเรื่อง และไม่ใส่ลิงก์ติดตาม ดู [วิธีเลือกแม่แบบของ Supabase](https://supabase.com/docs/guides/auth/auth-email-passwordless#with-otp)

ตัวอย่างหัวเรื่อง “รหัสเข้าสู่ระบบ C2T” และเนื้อหาอีเมล

```html
<p>กรอกรหัสนี้ในหน้าที่คุณใช้เข้าสู่ระบบ C2T</p>
<p><strong>{{ .Token }}</strong></p>
<p>รหัสมีอายุ 5 นาที ห้ามส่งต่อให้ผู้อื่น หากไม่ได้ขอรหัส ให้ละเว้นอีเมลนี้</p>
```

**ทดสอบทั้งครั้งแรกและครั้งถัดไป** เครื่องมือสร้างบัญชีล่วงหน้าไม่ยืนยันอีเมลหรือเบอร์โทรแทนเจ้าของ บน staging ที่ได้รับอนุญาต ให้ใช้บัญชีทดสอบที่ยังไม่ยืนยัน ตรวจว่าได้รับรหัสจาก Confirm sign up และยืนยันได้ขณะที่ปิดสมัครสาธารณะ จากนั้นออกจากระบบ รอครบเวลาขอซ้ำ แล้วทดสอบ Magic link or OTP ด้วยบัญชีเดิม ตรวจว่าทั้งสองครั้งได้รหัส 6 หลัก ไม่มีลิงก์ และเข้าประวัติสมาชิกเดิม หากรอบแรกไม่ผ่าน ให้ตรวจการตั้งค่าและหยุดเปิดใช้งาน ห้ามยืนยันอีเมลแทนผู้ใช้เพื่อข้ามขั้นตอนนี้

<a id="invite-signup"></a>

## สร้างบัญชีใหม่เมื่อรับคำเชิญ

- ค่าเริ่มต้น `C2T_AUTH_INVITE_SIGNUP=0` ใช้ลิงก์กับบัญชีที่ผูกไว้แล้ว หน้า Login ปกติยังคงขอ OTP โดยไม่สร้างผู้ใช้ การออกลิงก์ไม่ส่งอีเมล ระบบส่ง OTP เมื่อผู้รับขอรหัสเท่านั้น
- แบบ [เชิญด้วยชื่อและรุ่น](AUTH.md#เมื่อรู้เพียงชื่อและรุ่น) ต้องเปิดการสร้างผู้ใช้ใหม่ ผู้เรียนระบุอีเมลเอง ทีมจึงตรวจผู้รับหลังยืนยัน OTP คำขอที่ยังไม่ตรวจไม่ให้สิทธิ์เข้า C2T การยกเลิกใน C2T ไม่ได้ลบผู้ใช้ที่อาจสร้างที่ Supabase แล้ว
- หากอนุมัติให้สร้างผู้ใช้ใหม่ ให้ทดสอบแยกใน staging ก่อน ตั้ง SMTP และแม่แบบทั้งสองด้านบน เปิด **Allow new users to sign up** ใน Supabase แล้วให้ผู้ดูแลฐานรัน [สิทธิ์เฉพาะการเพิ่มบัญชี](../scripts/runtime-invitation-grants.sql) หลังสิทธิ์ runtime พื้นฐาน ตั้ง `C2T_AUTH_INVITE_SIGNUP=1` บน API ทุกเครื่องแล้วเริ่มใหม่ สิทธิ์นี้เพิ่มเฉพาะ issuer, subject, memberId และ login ใน MemberIdentity
- การเปิดสมัครใน Supabase มีผลทั้งโครงการ แม้ C2T ตรวจคำเชิญก่อนส่ง `shouldCreateUser: true` และต้องผ่าน OTP ก่อนให้สิทธิ์เรียน บุคคลภายนอกอาจสร้างบัญชีที่ Supabase ได้โดยตรง หากต้องจำกัดระดับโครงการ ให้คงโหมดเตรียมบัญชีล่วงหน้าหรือออกแบบและทดสอบ [Before User Created Hook](https://supabase.com/docs/guides/auth/auth-hooks/before-user-created-hook) กับรายชื่ออนุมัติก่อนเปิด ฟีเจอร์นี้ไม่ได้ติดตั้ง hook ให้
- ซ้อมด้วยบัญชีใหม่และบัญชีเดิม ตรวจการส่งถึงกล่องจริง การยกเลิกระหว่างกรอกรหัส การกันลิงก์ซ้ำ และการออกแล้วเข้าใหม่ การยกเลิกคำเชิญจะไม่ลบบัญชีที่ถูกสร้างที่ผู้ให้บริการไปแล้ว
- หากย้อนกลับ ให้ปิดการสมัครใหม่ใน Supabase ตั้ง flag เป็น 0 และเริ่ม API ใหม่ทุกเครื่อง ถอนสิทธิ์ที่เพิ่มด้วย `REVOKE INSERT (issuer, subject, "memberId", login) ON c2t."MemberIdentity" FROM c2t_runtime;` เก็บบัญชีที่รับสิทธิ์แล้วไว้ ตรวจลิงก์ที่รอสร้างบัญชี ผูกบัญชีล่วงหน้าและออกลิงก์ใหม่ให้ผู้ที่ค้างอยู่

## ส่งอีเมลผ่าน Cloudflare SMTP

[อีเมลในตัวของ Supabase](https://supabase.com/docs/guides/auth/auth-smtp) ส่งได้เฉพาะที่อยู่ในทีมโครงการและจำกัด 2 ฉบับต่อชั่วโมง ใช้ Custom SMTP ก่อนเปิดให้สมาชิก

1. ใช้โดเมนที่อยู่บน Cloudflare DNS เปิด Compute → Email Service → Email Sending → Onboard Domain แนะนำให้แยกโดเมนย่อยสำหรับเมลระบบ เช่น `mail.example.com` ให้เจ้าของ DNS ตรวจ MX และ SPF ที่ `cf-bounce`, DKIM และ DMARC ก่อนอนุมัติ โดยเฉพาะผลต่อผู้ส่งเดิม รอให้โดเมนผ่านการตรวจตาม [ขั้นตอนเปิด Email Sending](https://developers.cloudflare.com/email-service/get-started/send-emails/)
2. ตรวจแผนบริการ [Workers Free ส่งได้เฉพาะปลายทางที่ยืนยันในบัญชี](https://developers.cloudflare.com/email-service/platform/pricing/) การส่งถึงสมาชิกทั่วไปต้องใช้ Workers Paid พร้อมโดเมนที่เปิดส่งแล้ว ตรวจสิทธิ์และโควตาแยกจาก R2 และ Email Routing
3. สร้าง token เฉพาะงานส่งเมลในบัญชีที่ถูกต้อง แนะนำ account-owned token ที่มีสิทธิ์ **Email Sending → Edit** เท่านั้น ผู้ถือ token ส่งจากทุกโดเมนที่เปิดส่งในบัญชีนั้นได้ เก็บในระบบเก็บความลับของทีมและใส่ใน Supabase Dashboard → Authentication → Emails → SMTP Settings เท่านั้น ห้ามใช้ token ของ R2 หรือวางรหัสผ่านใน frontend, env ของ Portal, Git หรือบันทึกการทำงาน

| ช่อง [Custom SMTP](https://developers.cloudflare.com/email-service/api/send-emails/smtp/) | ค่าที่ใช้                                                                        |
| ---------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| Sender name และ Sender email                                                             | `C2T` และที่อยู่บนโดเมนที่ยืนยันแล้ว เช่น `login@mail.example.com`                     |
| Host                                                                                     | `smtp.mx.cloudflare.net`                                                     |
| Port และ TLS                                                                             | `465` แบบ implicit TLS (SMTPS) เท่านั้น ปิดการใช้งานช่องทางนี้ไว้หากต่อด้วย TLS ไม่สำเร็จ |
| Username                                                                                 | พิมพ์คำว่า `api_token` ตรงตัว                                                    |
| Password                                                                                 | token เฉพาะงานส่งเมล รองรับ SMTP AUTH แบบ PLAIN หรือ LOGIN ภายใต้ TLS            |

## เตรียมรอบเข้าสู่ระบบ 100–150 คน

**แผนเริ่มต้นของ C2T** ถ้าทุกคนขออีเมลในชั่วโมงเดียวและเผื่อการขอซ้ำ 25% จะต้องรองรับอย่างน้อย 188 ฉบับสำหรับ 150 คน ตั้งเป้า 200 ฉบับต่อชั่วโมงขึ้นไป บวกปริมาณอื่นในโครงการเดียวกัน เริ่มให้เข้าทีละ 15–20 คนต่อ 5 นาทีและกระจายเวลาในแต่ละกลุ่ม ปรับตามผลทดสอบ ผู้ใช้ที่ขอใหม่ยังต้องรอ 60 วินาที

| จุดที่ต้องตรวจ                                                                     | ข้อจำกัดและสิ่งที่ต้องจัดการ                                                                                                                                                                                     |
| ------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Cloudflare](https://developers.cloudflare.com/email-service/platform/limits/) | โควตารายวันขึ้นกับบัญชีและใช้ร่วมกับ REST API และ Workers ตรวจยอดคงเหลือให้พอทั้งวัน รวมถึงอัตราต่อโซนและการส่งติดกัน ขอเพิ่มล่วงหน้าหากจำเป็น เมื่อเกินโควตา SMTP อาจตอบ `451 4.7.1` แม้ยังเหลือสิทธิ์รายเดือน                             |
| [Supabase Custom SMTP](https://supabase.com/docs/guides/auth/auth-smtp)        | เปิดผ่าน Dashboard แล้วเริ่มที่ 30 ฉบับต่อชั่วโมง หากเปิดผ่าน Management API อาจยังเป็น 2 ให้ตรวจและปรับ `rate_limit_email_sent` ให้ถึงเป้าจริง                                                                               |
| [Supabase Auth ต่อ IP](https://supabase.com/docs/guides/auth/rate-limits)       | ค่าเริ่มต้นของ `/otp` และ `/verify` แยกกันที่ 30 ครั้งต่อ 5 นาที รับช่วงพุ่งได้สูงสุด 30 ครั้ง ตรวจ `rate_limit_otp` และ `rate_limit_verify` ควบคู่กัน ส่วน MFA challenge และ verify จำกัด 15 ครั้งต่อนาที รับช่วงพุ่งได้ 30 ครั้งและปรับไม่ได้ |

NestJS ส่งคำขอให้ผู้ใช้ จึงอาจใช้ IP ขาออกเดียวกันทั้งรุ่น การเพิ่มจำนวนอีเมลต่อชั่วโมงอย่างเดียวไม่รองรับ 150 คนกดพร้อมกัน และการปรับอัตราต่อช่วงเวลาไม่เพิ่มเพดานช่วงพุ่ง [การส่งต่อ IP ด้วย Sb-Forwarded-For](https://supabase.com/docs/guides/auth/rate-limits#ip-address-forwarding) ต้องใช้ secret key จึงห้ามเพิ่ม header นี้หรือใส่ secret key ใน Portal เพื่อแก้ปัญหาโควตา ตรวจข้อจำกัดของ Portal และเครือข่ายหน้างานที่แชร์ IP ด้วย

ให้ reverse proxy บังคับ HTTPS ส่งเฉพาะ IP ที่ตรวจสอบแล้วจาก proxy ที่เชื่อถือได้ และจำกัดความถี่ที่เส้นทางขอรหัสและตรวจรหัส ห้ามแคชผลตอบกลับหรือเก็บ body, cookie, OTP, QR หรือ token ใน access log และระบบติดตามข้อผิดพลาด คงข้อจำกัดฝั่ง Supabase ไว้ด้วย เพราะการจำกัดเฉพาะหน้าเว็บ C2T ไม่ครอบคลุมคำขอโดยตรงไปยัง Auth API

ทดสอบจำนวนผู้ใช้และการขอซ้ำด้วยข้อมูลจำลองและกล่องเมลจำลองในเครื่องก่อน ตรวจเวลาได้รับรหัสเทียบกับอายุ 5 นาที การขอซ้ำก่อนกำหนด การรับมือ `429` และการส่งล้มเหลว ก่อนเปิดจริงต้องได้รับอนุมัติให้ทดสอบ staging แยกต่างหาก ตรวจการเชื่อมต่อ TLS, ผู้ส่ง, SPF/DKIM/DMARC, เวลาถึงกล่องรับและอัตราล้มเหลว การผ่าน mock ยังไม่ยืนยันการส่งถึงผู้รับจริง

## MFA สำหรับเจ้าหน้าที่

เปิดทั้งการลงทะเบียนและการตรวจ **TOTP** ใน Authentication → Multi-Factor เปิดสิทธิ์ลงทะเบียนครั้งแรกเป็นรายคนหลังตรวจเจ้าของบัญชี ภายในหน้าต่างอนุมัติของ C2T ไม่เกิน 15 นาที เจ้าหน้าที่รับรหัสอีเมลแล้วสแกน QR ในแอป Authenticator ยืนยันด้วยรหัส 6 หลักจากแอป ระบบต้องได้ระดับ `aal2` จาก TOTP ก่อนให้สิทธิ์ Workspace ทุกครั้ง ห้ามส่ง QR หรือ secret ทางแชต หากอุปกรณ์หายให้ระงับการเข้าถึงและใช้ขั้นตอนกู้บัญชีที่ตรวจสอบเจ้าของ

[การยืนยันปัจจัยใหม่](https://supabase.com/docs/reference/javascript/auth-mfa-enroll) อาจทำให้เซสชัน Supabase อื่นของผู้ใช้ออกจากระบบด้วย การเพิกถอนสิทธิ์และคุกกี้ C2T ต้องจัดการใน Portal แยกต่างหาก ดู [คู่มือ TOTP](https://supabase.com/docs/guides/auth/auth-mfa/totp)

## ช่องทางเสริมสำหรับสมาชิก

ทุกตัวเลือกปิดเป็นค่าเริ่มต้น ตั้งค่าใน Supabase Dashboard และตรวจบัญชีที่ผูกไว้ก่อนเปิด flag ฝั่ง API ทีละช่องทาง ใส่ `0` หรือเว้นค่าเพื่อปิดปุ่มและ endpoint ใน Portal เมื่อต้องการเลิกใช้ ให้ตรวจการปิดช่องทางที่ Supabase และถอนข้อมูลรับรองผู้ให้บริการแยกด้วย เจ้าหน้าที่ใช้ Email OTP และ TOTP เสมอ

### SMS OTP

เปิด Phone และตั้งค่าบริการส่ง SMS ใน Supabase เช่น Twilio, MessageBird หรือ Vonage ตาม [คู่มือ Phone Login](https://supabase.com/docs/guides/auth/phone-login) ใช้เบอร์ E.164 ที่ยืนยันแล้วและผูกกับบัญชีสมาชิก เช่น เบอร์ที่ขึ้นต้นด้วย `+66` หรือ `+86` ตั้งรหัส 6 หลัก อายุ 300 วินาที เว้น 60 วินาทีก่อนขอใหม่ ตรวจ `rate_limit_sms_sent` ซึ่งเริ่มที่ 30 ข้อความต่อชั่วโมง รวมถึงค่าใช้จ่ายและเพดานส่งของผู้ให้บริการ ใช้เบอร์จำลองพร้อมรหัสทดสอบเฉพาะระบบทดสอบแยกเท่านั้น

สำหรับจีนแผ่นดินใหญ่ [Twilio ระบุข้อจำกัดเนื้อหาและไม่รับประกันการส่งถึง](https://www.twilio.com/en-us/guidelines/cn/sms) ใช้ข้อความรหัสสั้น ไม่มี URL ขอผู้ให้บริการตรวจรูปแบบและเครือข่ายปลายทางก่อนทดสอบตามสิทธิ์ที่ได้รับ คงทางเลือกอีเมลไว้ เปิด `C2T_AUTH_SMS=1` เมื่อทดสอบผ่านแล้ว

### Google และ Apple

ตั้งปลายทางสองช่วงให้ถูกต้อง แยกโดเมนระหว่าง staging และ production

1. **Google หรือ Apple กลับไป Supabase** คัดลอก Callback URL จาก Supabase เช่น `https://<project-ref>.supabase.co/auth/v1/callback` ใส่ใน Authorized redirect URIs ของ Google หรือ Return URLs ของ Apple
2. **Supabase กลับไป C2T** ตั้ง Site URL ตาม `C2T_PUBLIC_ORIGIN` เช่น `https://portal.example.com` ที่ URL Configuration เส้นทางที่ใช้คือ `/api/v1/office/auth/member/callback?nonce=*` กำหนด Redirect URLs ตาม [ไวยากรณ์ glob ของ Supabase](https://supabase.com/docs/guides/auth/redirect-urls) เป็น `https://portal.example.com/api/v1/office/auth/member/callback\?nonce=*` เพื่อให้เครื่องหมายคำถามเป็นตัวอักษรจริง ห้ามใช้ `/**` หรือเปิดหลายโดเมนแบบ wildcard ให้ reverse proxy ส่งเส้นทางนี้พร้อม query ไป API ที่ origin เดิม ปิดการบันทึก query ที่มี code หรือ nonce และทดสอบว่า PKCE กลับเบราว์เซอร์เดิมสำเร็จจริง ให้ API ตรวจ nonce และคุกกี้ของคำขอเดิมทุกครั้ง เพราะการอนุญาตโดเมนที่ Supabase ยังไม่พิสูจน์ว่าเป็นผู้เริ่มคำขอ

- **Google** สร้าง OAuth Client ประเภท Web application ใน Google Cloud → Google Auth Platform ตั้งค่า Branding, Audience, Authorized JavaScript origins เป็น origin ของ Portal และ redirect URI ตามข้อ 1 ใส่ Client ID และ Client Secret ที่ Supabase → Providers → Google ใช้ Firebase Web API key แทนไม่ได้ ดู [ขั้นตอน Google](https://supabase.com/docs/guides/auth/social-login/auth-google) ก่อนเปิด `C2T_AUTH_GOOGLE=1`
- **Apple** ต้องมี Apple Developer, App ID ที่เปิด Sign in with Apple และ Services ID ที่เชื่อมกัน ตาม [ขั้นตอนของ Apple](https://developer.apple.com/help/account/capabilities/configure-sign-in-with-apple-for-the-web) ลงทะเบียนโดเมน callback ของ Supabase และ Return URL ตามข้อ 1 ใช้ Team ID, Key ID และไฟล์ลงนาม `.p8` สร้าง client secret ในสภาพแวดล้อมที่ปลอดภัย เก็บไฟล์ลงนามในคลังความลับของเจ้าของบัญชี ใส่ Services ID และ secret ที่ออกแล้วใน Supabase → Providers → Apple กำหนดผู้รับผิดชอบหมุน secret ก่อนหมดอายุอย่างน้อยทุก 6 เดือนตาม [คู่มือ Apple OAuth](https://supabase.com/docs/guides/auth/social-login/auth-apple) ก่อนเปิด `C2T_AUTH_APPLE=1`

[Supabase อาจเชื่อมตัวตนที่ใช้อีเมลเดียวกันโดยอัตโนมัติ](https://supabase.com/docs/guides/auth/auth-identity-linking) แต่ C2T อนุญาตเฉพาะคู่ issuer และ subject ของสมาชิกที่ผูกไว้และยังมีสิทธิ์เรียน บัญชีอื่นหรือ Apple Hide My Email อาจให้ตัวตนคนละรายการ รุ่นนี้ไม่มีปุ่มเชื่อมบัญชีเอง ให้กลับไปใช้ OTP เดิมและให้ทีมตรวจเจ้าของทั้งสองบัญชีก่อนพิจารณาแก้ mapping ห้ามเปิดสมัครสาธารณะหรือจับคู่จากอีเมล CRM เพื่อแก้ login ไม่ผ่าน

### Passkey

[Supabase ยังระบุว่า Passkey เป็นฟีเจอร์ทดลอง](https://supabase.com/docs/guides/auth/passkeys) ให้ทดลองเฉพาะ staging ก่อน ใน Authentication → Passkeys ตั้ง Relying Party Display Name เป็น `C2T`, ID เป็นชื่อโดเมนคงที่ เช่น `portal.example.com` โดยไม่มี protocol, port หรือ path และ Origins เป็น `https://portal.example.com` เท่านั้น การเปลี่ยน ID ทำให้ passkey เดิมใช้ไม่ได้

เปิด `C2T_AUTH_PASSKEY=1` ในระบบที่ทดสอบ ให้สมาชิกที่ยืนยันบัญชีแล้วเลือกลงทะเบียนหลังผ่าน OTP บนอุปกรณ์ที่รองรับ WebAuthn ทดสอบทั้งลงทะเบียน เข้าซ้ำ ยกเลิก และกรณีอุปกรณ์ไม่รองรับ คง Email OTP ให้ใช้ได้ตลอด
