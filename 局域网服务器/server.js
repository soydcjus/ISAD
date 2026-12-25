/**
 * ClassFlow 教师端局域网服务器（零第三方依赖，仅 Node 内置模块）
 * ---------------------------------------------------------------
 * 用途：把教师端电脑模拟成局域网服务器，学生端通过同一 WiFi/校园网
 *       访问教师机 IP，实现弹幕、发题、答题、统计的实时通信，
 *       不依赖外网云端，规避"考试期间禁止写线上云生产数据"的红线。
 *
 * 通信方案：SSE（Server-Sent Events）实时推送 + HTTP JSON 接口 + 轮询兜底
 * 数据归档：data/<课堂码>/ 下 *.jsonl，学号 SHA-256 脱敏，可版本化入仓
 * 鉴权：教师一次性课堂码（哈希比对，前端 0 明文）；学生学号脱敏为 studentHash
 * 错误码：40001 参数错误 / 40301 非教师 / 40402 不存在 / 40902 重复作答
 *
 * 运行：node server.js            （默认端口 3000）
 *       PORT=8080 node server.js  （自定义端口）
 */
"use strict";

var http = require("http");
var fs = require("fs");
var path = require("path");
var crypto = require("crypto");
var os = require("os");

var ROOT = __dirname;
var DATA_DIR = path.join(ROOT, "data");
var PUBLIC_DIR = path.join(ROOT, "public");

// ---------- 工具函数 ----------
function sha256(s) { return crypto.createHash("sha256").update(String(s)).digest("hex"); }
function hashStudentId(id) { return sha256("cf-student|" + String(id)).slice(0, 16); }
function now() { return new Date().toISOString(); }
function send(res, code, obj) {
  var body = JSON.stringify(obj);
  res.writeHead(code, { "Content-Type": "application/json; charset=utf-8",
                        "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "GET,POST,OPTIONS", "Access-Control-Allow-Headers": "Content-Type",
                      "Cache-Control": "no-store" });
  res.end(body);
}
function jsonError(errcode, msg) {
  return { ok: false, errcode: String(errcode), message: msg };
}
function readBody(req) {
  return new Promise(function (resolve, reject) {
    var chunks = [];
    var size = 0;
    req.on("data", function (c) {
      size += c.length;
      if (size > 1024 * 1024) { reject(new Error("BODY_TOO_LARGE")); req.destroy(); return; }
      chunks.push(c);
    });
    req.on("end", function () {
      try { resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString("utf8")) : {}); }
      catch (e) { reject(new Error("BAD_JSON")); }
    });
    req.on("error", reject);
  });
}

// ---------- 课堂状态（内存 + 文件归档） ----------
function createClassroom(room, teacherCode) {
  return {
    room: String(room || "CLASS14"),
    // 教师一次性课堂码只存哈希，不存明文
    teacherCodeHash: sha256("cf-teacher|" + String(teacherCode || "")),
    createdAt: now(),
    roster: [],        // [{studentHash, name, status, note}] —— 无明文学号
    danmaku: [],       // [{id, text, studentHash, ts}]
    questions: [],     // [{id, body, answer, ts, closed}]
    answers: [],       // [{questionId, studentHash, answer, ts}]
    audit: [],         // [{id, action, actor, ts}]
    nextDanmakuId: 1,
    nextQuestionId: 1,
    nextAuditId: 1,
    answerKeys: {},    // 幂等键 questionId|studentHash -> true
    sseClients: []     // SSE 长连接响应对象集合
  };
}

function roomDir(room) {
  var safe = String(room).replace(/[^A-Za-z0-9_-]/g, "_");
  var d = path.join(DATA_DIR, safe);
  if (!fs.existsSync(d)) fs.mkdirSync(d, { recursive: true });
  return d;
}
function appendJsonl(room, name, obj) {
  var f = path.join(roomDir(room), name + ".jsonl");
  fs.appendFileSync(f, JSON.stringify(obj) + "\n", "utf8");
}
function writeAudit(st, action, actor) {
  var rec = { id: st.nextAuditId++, action: action, actor: actor || "", ts: now() };
  st.audit.push(rec);
  appendJsonl(st.room, "teacher_audit", rec);
  return rec;
}
function broadcast(st, event, data) {
  var payload = "event: " + event + "\ndata: " + JSON.stringify(data) + "\n\n";
  st.sseClients.slice().forEach(function (res) {
    try { res.write(payload); } catch (e) { /* 连接已断开，忽略 */ }
  });
}
function checkTeacher(st, code) {
  return sha256("cf-teacher|" + String(code || "")) === st.teacherCodeHash;
}

// ---------- 创建服务（可被测试直接调用） ----------
function createServer(options) {
  options = options || {};
  var st = createClassroom(options.room || "CLASS14", options.teacherCode || "once-000000");

  var MIME = { ".html": "text/html; charset=utf-8", ".js": "application/javascript; charset=utf-8",
               ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8" };
  function serveStatic(req, res, pathname) {
    var rel = pathname === "/" ? "teacher.html" : pathname.replace(/^\/+/, "");
    var file = path.resolve(PUBLIC_DIR, rel);
    if (file.indexOf(PUBLIC_DIR) !== 0) { send(res, 403, jsonError(40301, "FORBIDDEN")); return; }
    if (!fs.existsSync(file) || !fs.statSync(file).isFile()) {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" }); res.end("Not Found"); return;
    }
    var ext = path.extname(file);
    res.writeHead(200, { "Content-Type": MIME[ext] || "application/octet-stream" });
    fs.createReadStream(file).pipe(res);
  }

  var server = http.createServer(function (req, res) {
    var u = new URL(req.url, "http://localhost");
    if (req.method === "OPTIONS") {
      res.writeHead(204, {"Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type"});
      res.end(); return;
    }
        var p = u.pathname;

    // 静态页面（教师端 / 学生端）
    if (req.method === "GET" && (p === "/" || p === "/teacher.html" || p === "/student.html" || /\.(html|js|css|json)$/.test(p))) {
      serveStatic(req, res, p); return;
    }

    // SSE 实时推送：替代原 2 秒轮询，解决通信实时性问题
    if (req.method === "GET" && p === "/api/events") {
      res.writeHead(200, {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        "Connection": "keep-alive",
        "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "GET,POST,OPTIONS", "Access-Control-Allow-Headers": "Content-Type",
      });
      res.write("event: hello\ndata: " + JSON.stringify({ room: st.room, ts: now() }) + "\n\n");
      st.sseClients.push(res);
      req.on("close", function () {
        st.sseClients = st.sseClients.filter(function (c) { return c !== res; });
      });
      return;
    }

    // 其余为 JSON API
    readBody(req).then(function (body) {
      // 0) 教师课堂码无副作用校验（供数字教材嵌入层使用）
      if (p === "/api/verify-teacher" && req.method === "POST") {
        if (!checkTeacher(st, body.teacherCode)) { send(res, 403, jsonError(40301, "教师身份校验失败")); return; }
        send(res, 200, { ok: true, room: st.room }); return;
      }

      // 1) 加入课堂：学号脱敏为 studentHash，前端与归档均无明文
      if (p === "/api/join" && req.method === "POST") {
        var sid = String(body.studentId || "").trim();
        if (!sid) { send(res, 400, jsonError(40001, "学号不能为空")); return; }
        var sh = hashStudentId(sid);
        var existed = st.roster.filter(function (r) { return r.studentHash === sh; })[0];
        if (!existed) {
          existed = { studentHash: sh, name: String(body.name || ""), status: "正常", note: "" };
          st.roster.push(existed);
          appendJsonl(st.room, "roster", existed);
          writeAudit(st, "STUDENT_JOIN", sh);
          broadcast(st, "roster", st.roster);
        }
        send(res, 200, { ok: true, studentHash: sh, room: st.room });
        return;
      }

      // 2) 名单导入（教师）：校验重复/非法学号，脱敏归档
      if (p === "/api/roster/import" && req.method === "POST") {
        if (!checkTeacher(st, body.teacherCode)) { send(res, 403, jsonError(40301, "教师身份校验失败")); return; }
        var rows = Array.isArray(body.rows) ? body.rows : [];
        var valid = [], dup = 0, invalid = 0, seen = {};
        st.roster.forEach(function (r) { seen[r.studentHash] = true; }); // 排除已在名册中的学号
        rows.forEach(function (r) {
          var sid = String(r.studentId || "").trim();
          if (!/^\d{6,12}$/.test(sid)) { invalid++; return; }
          var sh = hashStudentId(sid);
          if (seen[sh]) { dup++; return; }
          seen[sh] = true;
          var item = { studentHash: sh, name: String(r.name || ""), status: "正常", note: "" };
          valid.push(item);
          appendJsonl(st.room, "roster", item);
        });
        st.roster = st.roster.concat(valid);
        writeAudit(st, "ROSTER_IMPORT", "teacher");
        broadcast(st, "roster", st.roster);
        send(res, 200, { ok: true, imported: valid.length, duplicate: dup, invalid: invalid });
        return;
      }

      // 3) 考勤标记（教师）
      if (p === "/api/attendance" && req.method === "POST") {
        if (!checkTeacher(st, body.teacherCode)) { send(res, 403, jsonError(40301, "教师身份校验失败")); return; }
        var sh = String(body.studentHash || "");
        var target = st.roster.filter(function (r) { return r.studentHash === sh; })[0];
        if (!target) { send(res, 404, jsonError(40402, "学生不存在")); return; }
        var allowed = ["正常", "请假", "缺勤", "迟到", "早退", "其他"];
        if (allowed.indexOf(body.status) < 0) { send(res, 400, jsonError(40001, "非法考勤状态")); return; }
        target.status = body.status;
        target.note = String(body.note || "");
        appendJsonl(st.room, "attendance", { studentHash: sh, status: target.status, note: target.note, ts: now() });
        writeAudit(st, "ATTENDANCE_SET", "teacher");
        broadcast(st, "roster", st.roster);
        send(res, 200, { ok: true, studentHash: sh, status: target.status });
        return;
      }

      // 4) 发弹幕（含去重：同一 clientMsgId 只入一次）
      if (p === "/api/danmaku" && req.method === "POST") {
        var text = String(body.text || "").trim();
        if (!text || text.length > 200) { send(res, 400, jsonError(40001, "弹幕内容为空或超长")); return; }
        var sh = hashStudentId(body.studentId || body.studentHash || "anon");
        var cid = String(body.clientMsgId || "");
        if (cid) {
          var dupHit = st.danmaku.filter(function (d) { return d.clientMsgId === cid; })[0];
          if (dupHit) { send(res, 200, { ok: true, dedup: true, id: dupHit.id, item: dupHit }); return; }
        }
        var dm = { id: st.nextDanmakuId++, clientMsgId: cid, text: text, studentHash: sh, ts: now() };
        st.danmaku.push(dm);
        appendJsonl(st.room, "danmaku", dm);
        broadcast(st, "danmaku", dm);
        send(res, 200, { ok: true, id: dm.id, item: dm });
        return;
      }
      if (p === "/api/danmaku" && req.method === "GET") {
        var since = Number(u.searchParams.get("since") || 0);
        send(res, 200, { ok: true, items: st.danmaku.filter(function (d) { return d.id > since; }) });
        return;
      }

      // 5) 发布题目（教师鉴权）
      if (p === "/api/question" && req.method === "POST") {
        if (!checkTeacher(st, body.teacherCode)) { send(res, 403, jsonError(40301, "教师身份校验失败")); return; }
        if (!String(body.body || "").trim()) { send(res, 400, jsonError(40001, "题干不能为空")); return; }
        var q = { id: st.nextQuestionId++, body: String(body.body).trim(), answer: String(body.answer || ""),
                  ts: now(), closed: false };
        st.questions.push(q);
        appendJsonl(st.room, "questions", q);
        writeAudit(st, "QUESTION_PUBLISH", "teacher");
        broadcast(st, "question", q);
        send(res, 200, { ok: true, id: q.id, item: q });
        return;
      }
      if (p === "/api/questions" && req.method === "GET") {
        send(res, 200, { ok: true, items: st.questions.filter(function (q) { return !q.closed; }) });
        return;
      }
      if (p === "/api/question/withdraw" && req.method === "POST") {
        if (!checkTeacher(st, body.teacherCode)) { send(res, 403, jsonError(40301, "教师身份校验失败")); return; }
        var qid = Number(body.id);
        var targetQ = st.questions.filter(function (q) { return q.id === qid && !q.closed; })[0];
        if (!targetQ) { send(res, 404, jsonError(40402, "题目不存在或已撤回")); return; }
        targetQ.closed = true;
        writeAudit(st, "QUESTION_WITHDRAW", "teacher");
        broadcast(st, "question_withdraw", { id: qid });
        send(res, 200, { ok: true, id: qid });
        return;
      }

      // 6) 提交答卷（幂等去重：同一 studentHash+questionId 第二次返回 40902）
      if (p === "/api/answer" && req.method === "POST") {
        var qId = Number(body.questionId);
        var targetQ2 = st.questions.filter(function (q) { return q.id === qId && !q.closed; })[0];
        if (!targetQ2) { send(res, 404, jsonError(40402, "题目不存在或已撤回")); return; }
        var ansSh = hashStudentId(body.studentId || body.studentHash || "anon");
        var key = qId + "|" + ansSh;
        if (st.answerKeys[key]) { send(res, 409, jsonError(40902, "重复作答，已拒绝")); return; }
        if (!String(body.answer || "").trim()) { send(res, 400, jsonError(40001, "答案不能为空")); return; }
        st.answerKeys[key] = true;
        var ans = { questionId: qId, studentHash: ansSh, answer: String(body.answer).trim(), ts: now() };
        st.answers.push(ans);
        appendJsonl(st.room, "answers", ans);
        broadcast(st, "answer", { questionId: qId, count: st.answers.filter(function (a) { return a.questionId === qId; }).length });
        send(res, 200, { ok: true, answerId: st.answers.length });
        return;
      }

      // 7) 教师统计（按题聚合正确率）
      if (p === "/api/stats" && req.method === "GET" || p === "/api/stats" && req.method === "POST") {
        if (!checkTeacher(st, body.teacherCode || u.searchParams.get("teacherCode"))) {
          send(res, 403, jsonError(40301, "教师身份校验失败")); return;
        }
        var stats = st.questions.map(function (q) {
          var list = st.answers.filter(function (a) { return a.questionId === q.id; });
          var correct = list.filter(function (a) { return a.answer === q.answer; }).length;
          return { questionId: q.id, body: q.body, submitted: list.length,
                   correct: correct, rate: list.length ? Math.round(correct / list.length * 1000) / 10 : 0 };
        });
        send(res, 200, { ok: true, stats: stats });
        return;
      }

      // 7b) 名单查询（脱敏，仅返回 studentHash，无明文学号）
      if (p === "/api/roster" && req.method === "GET") {
        send(res, 200, { ok: true, items: st.roster });
        return;
      }

      // 8) 健康检查 / 课堂信息
      if (p === "/api/info" && req.method === "GET") {
        send(res, 200, { ok: true, room: st.room, createdAt: st.createdAt,
                         counts: { roster: st.roster.length, danmaku: st.danmaku.length,
                                   questions: st.questions.length, answers: st.answers.length } });
        return;
      }

      send(res, 404, jsonError(40402, "接口不存在: " + req.method + " " + p));
    }).catch(function (e) {
      send(res, 400, jsonError(40001, "请求格式错误: " + e.message));
    });
  });

  server.state = st;
  return server;
}

function getLanIPs() {
  var ips = [];
  var nets = os.networkInterfaces();
  Object.keys(nets).forEach(function (name) {
    (nets[name] || []).forEach(function (addr) {
      if (addr.family === "IPv4" && !addr.internal) ips.push(addr.address);
    });
  });
  return ips;
}

if (require.main === module) {
  var PORT = Number(process.env.PORT || 3000);
  var ROOM = process.env.ROOM || "CLASS14";
  var CODE = process.env.TEACHER_CODE || "once-" + String(Math.floor(Math.random() * 900000) + 100000);
  var server = createServer({ room: ROOM, teacherCode: CODE });
  server.listen(PORT, "0.0.0.0", function () {
    console.log("================================================");
    console.log(" ClassFlow 教师端局域网服务器已启动");
    console.log(" 课堂码：" + ROOM + "　端口：" + PORT);
    console.log(" 本次教师一次性课堂码：" + CODE + "（仅此一次，请勿外传）");
    console.log(" 本机访问：http://localhost:" + PORT + "/");
    var ips = getLanIPs();
    if (ips.length) {
      console.log(" 学生端请用同一局域网访问以下任一地址：");
      ips.forEach(function (ip) { console.log("   http://" + ip + ":" + PORT + "/student.html"); });
    } else {
      console.log(" 提示：未检测到局域网 IP，请确认已连接 WiFi/校园网");
    }
    console.log(" 数据归档目录：" + path.join(DATA_DIR, ROOM) + "/");
    console.log("================================================");
  });
}

module.exports = { createServer: createServer, sha256: sha256, hashStudentId: hashStudentId,
                   checkTeacher: checkTeacher, getLanIPs: getLanIPs };
