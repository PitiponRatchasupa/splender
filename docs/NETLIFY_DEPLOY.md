# Deploy GEMPIRE ไป Netlify

## ติดตั้งจาก GitHub fork

1. ให้ไฟล์ที่เตรียมไว้ถูก commit และ push ขึ้น GitHub ก่อน โดยเฉพาะ `netlify.toml`, `netlify/`, `scripts/`, `package.json` และ `package-lock.json`
2. Fork repository แล้วเชื่อม Netlify กับ repository ที่ fork ไว้ เลือก branch ที่จะ deploy
3. ใช้ root ของ repository เป็น base directory; Netlify อ่านการตั้งค่าจาก `netlify.toml` ได้เลย
4. Build command คือ `npm run build:netlify`, publish directory คือ `dist/netlify`, Functions directory คือ `netlify/functions`; Node.js ตั้งเป็น 22 ไว้แล้ว
5. สั่ง deploy จาก Netlify จากนั้นทดสอบสร้างห้อง เข้าร่วมจากอีกเบราว์เซอร์ และเริ่มเกม

วิธีนี้ไม่ต้องล็อกอิน Netlify CLI ในเครื่อง และไม่ต้องตั้ง `NETLIFY_AUTH_TOKEN` ใน repository การ push ครั้งถัดไปบน branch ที่เชื่อมไว้จะใช้การ deploy จาก Git ของ Netlify ส่วนข้อมูลห้องใช้ Netlify Blobs ของ site นั้น

ดู [การ deploy จาก Git ของ Netlify](https://docs.netlify.com/deploy/create-deploys/)

## เตรียมครั้งแรก

ใช้ Node.js 22.18 ขึ้นไป เปิด terminal ในโฟลเดอร์โปรเจกต์ แล้วรัน:

```sh
npm ci
npm run deploy:netlify:check
npm run netlify:login
```

ถ้าจะสร้าง site ใหม่:

```sh
npm run netlify:create
```

หรือถ้ามี site อยู่แล้ว ให้ผูกกับ site นั้นแทน:

```sh
npm run netlify:link
```

จากนั้น deploy ขึ้น URL หลัก:

```sh
npm run deploy:netlify
```

สคริปต์ตรวจการล็อกอิน รัน simulation และทดสอบ API สำหรับ Netlify จากนั้นให้ CLI build, bundle Functions และ deploy production เมื่อสำเร็จ Netlify จะแสดง URL ของเว็บให้ การล็อกอินและข้อมูล site ถูกเก็บโดย CLI ในเครื่อง ไม่ต้องใส่ token ใน source หรือส่ง token ในแชต

## คำสั่งที่มี

| คำสั่ง | ผล |
| --- | --- |
| `npm run deploy:netlify:check` | รันทดสอบและ build/package ด้วย Netlify CLI โดยไม่ publish และไม่ต้องล็อกอิน |
| `npm run deploy:netlify` | ตรวจแล้ว deploy production ไป site ที่ผูกไว้ |
| `npm run deploy:netlify:preview` | ตรวจแล้ว deploy เป็น draft URL |
| `npm run build:netlify` | ตรวจ TypeScript, build ภาพ/JS/ฟอนต์ และจัดไฟล์ใน `dist/netlify` |
| `npm run dev:netlify` | เปิด static + Functions + Blobs sandbox ที่ `http://localhost:8888` |
| `npm run test:netlify` | ทดสอบ persistence, การส่งคำสั่งชนกัน, สิทธิ์, นับเวลา และข้อผิดพลาด |
| `npm run test:netlify:browser` | ทดสอบสอง browser clients กับ Netlify Dev ที่เปิดอยู่: สร้าง/เข้าห้อง เล่น จอง รีเฟรช และข้ามออฟไลน์ |

สำหรับ local dev ให้รัน `npm run build:netlify` ก่อน `npm run dev:netlify` เมื่อเปลี่ยน frontend ให้ build อีกครั้ง หน้าเว็บใช้ไฟล์ที่ build แล้ว

## สถาปัตยกรรม

- `netlify.toml` ระบุ build command, publish directory และ rewrite `/api` ไป `netlify/functions/api.mjs`
- `scripts/netlify-build.mjs` จัด URL ของ JS/CSS/ฟอนต์ให้เหมือน Docker: `/app.js`, `/fonts.css`, `/fonts/*` และ `/assets/*`
- หน้าเว็บกับ Functions อยู่ origin เดียวกัน ไม่ต้องตั้ง API URL หรือ CORS
- ข้อมูลห้องอยู่ใน Netlify Blobs แบบ site-wide store ชื่อ `gempire-rooms-v1` หนึ่ง blob ต่อห้อง เก็บเกม สมาชิก และ heartbeat ด้วยกัน ข้อมูลจึงไม่ผูกกับหน่วยความจำของ function instance
- ใช้ strong consistency และ ETag conditional writes หากมีคำสั่งชนกันจะอ่านใหม่และตรวจเวอร์ชันก่อนบันทึก การเล่นซ้ำด้วยเวอร์ชันเดิมจึงไม่สำเร็จสองครั้ง
- ไม่ต้องเพิ่มฐานข้อมูลหรือ token ของ Blobs เองเมื่อรันใน Netlify Functions; Netlify จัด environment ให้ SDK
- ทั้ง draft และ production ของ site เดียวกันใช้ site-wide store เดียวกัน สำหรับทดสอบที่ต้องแยกข้อมูลจริง ให้สร้าง Netlify site แยก ส่วน `netlify dev` ใช้ sandbox ใน `.netlify` แยกจากข้อมูลออนไลน์

ดูรายละเอียด SDK ที่ [Netlify Blobs](https://docs.netlify.com/build/data-and-storage/netlify-blobs/) และการเผยแพร่ที่ [Netlify CLI](https://docs.netlify.com/api-and-cli-guides/cli-guides/get-started-with-cli/)

## เวลาเทิร์นและข้อแตกต่างจาก Docker

- ใช้ engine และกติกาปัจจุบันร่วมกับ Docker รวมถึง deadline 60 วินาทีและตรวจ heartbeat 12 วินาที
- Netlify ไม่มี process เซิร์ฟเวอร์ของโปรเจกต์ที่รัน ticker ตลอดเวลา จึงตรวจหมดเวลา/ออฟไลน์ก่อนประมวลผลทุก API request โดยหน้าบอร์ดยังดึงสถานะทุก 750ms
- เมื่อมีคนเปิดเล่น เทิร์นจะเปลี่ยนในการดึงสถานะครั้งถัดไปหลังถึง deadline; การรีเฟรชหรือ cold start ไม่ต่อเวลาให้ใหม่
- หากไม่มีใครเปิดเกม จะไม่มี ticker ที่เปลี่ยนเทิร์นเบื้องหลัง เมื่อกลับเข้ามาจึงประมวลผลต่อ และห้องที่ทุกคนออฟไลน์ไม่วนจนจบเอง
- ห้องเดิมใน Docker volume ไม่ถูกย้ายไป Netlify อัตโนมัติ ทั้งสอง deployment ใช้ข้อมูลแยกกัน
- งานนี้เพิ่มช่องทาง deploy โดยยังใช้กติกา GEMPIRE เดิม สถานะการเทียบ Splendor อยู่ใน [ผลตรวจเทียบกติกา](SPLENDOR_RULES_REVIEW.md)

## CI และการดูแล

- กำหนด `NETLIFY_AUTH_TOKEN` และ `NETLIFY_SITE_ID` ผ่าน secret/environment ของ CI แล้วรัน `npm ci` และ `npm run deploy:netlify`
- เก็บ `.netlify/`, `dist/` และ `.env*` นอก Git; ตั้งไว้ใน `.gitignore` แล้ว
- ใช้ `package-lock.json` เพื่อตรึง CLI/SDK และ dependency tree
- ใช้ TypeScript 5.9 ซึ่งมี compiler API ที่ Netlify CLI ใช้สแกน dependencies ได้; ตรวจ TypeScript และ function bundling ด้วย CLI แล้ว
- API polling ทำให้มี Function invocations และ Blobs reads/writes ระหว่างเล่น ควรตรวจ usage ของ site ตามจำนวนผู้เล่นจริง

## ผลตรวจในเครื่อง

วันที่ 15 ธันวาคม 2026: ผ่าน TypeScript, simulation 1,500 แมตช์, timer integration, Netlify API tests, Netlify offline build/function packaging และ browser smoke test กับ Netlify Dev + Blobs sandbox ทั้ง desktop/mobile ไม่มี page errors

การ publish จริงต้องมีบัญชีที่ล็อกอินและ site ที่เลือกไว้ เครื่องนี้ยังไม่ล็อกอินในขณะเตรียมสคริปต์ จึงยังไม่มี URL production จาก Netlify
