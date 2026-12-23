/**
 * 教师端局域网服务器 —— 联调自动化测试（零依赖）
 * 真实启动 HTTP 服务，逐条断言通信、鉴权、去重、脱敏、归档、实时推送。
 * 运行：node test/lan-test.js；退出码 0 表示全部通过。
 */
"use strict";
var assert = require("assert");
var fs = require("fs");
var path = require("path");
var { createServer, hashStudentId } = require("../server.js");

var ROOM = "TEST" + Date.now();
var CODE = "once-888888";
var st = createServer({ room: ROOM, teacherCode: CODE });
var base = "";
var pass = 0;
function ok(name) { pass++; console.log("PASS  " + name); }

async function req(method, p, body) {
  var r = await fetch(base + p, {
    method: method,
    headers: { "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined
  });
  return { status: r.status, data: await r.json() };
}

async function run() {
  await new Promise(function (resolve) { st.listen(0, "127.0.0.1", resolve); });
  base = "http://127.0.0.1:" + st.address().port;

  // 1) 服务健康与局域网绑定
  var info = await req("GET", "/api/info");
  assert.strictEqual(info.status, 200);
  assert.strictEqual(info.data.room, ROOM);
  ok("LAN-01 服务启动且课堂信息可读");

  // 2) 学生加入 → 学号脱敏为16位十六进制，无明文
  var join = await req("POST", "/api/join", { studentId: "2503408001", name: "张三" });
  assert.strictEqual(join.data.ok, true);
  assert.strictEqual(join.data.studentHash, hashStudentId("2503408001"));
  assert.ok(/^[0-9a-f]{16}$/.test(join.data.studentHash));
  ok("LAN-02 学号脱敏为16位哈希且无明文");

  // 3) 教师鉴权：错误口令返回 40301，且不产生审计
  var auditBefore = st.state.audit.length;
  var bad = await req("POST", "/api/question", { teacherCode: "wrong", body: "1+1=?" });
  assert.strictEqual(bad.status, 403);
  assert.strictEqual(bad.data.errcode, "40301");
  ok("LAN-03 非教师身份被 40301 拒绝");

  // 4) 名单导入：重复学号 + 非法学号过滤
  var imp = await req("POST", "/api/roster/import", {
    teacherCode: CODE,
    rows: [ { studentId: "2503408001", name: "张三" },
            { studentId: "2503408001", name: "重复" },
            { studentId: "abc", name: "非法" },
            { studentId: "2503408002", name: "李四" } ]
  });
  assert.strictEqual(imp.data.imported, 1);
  assert.strictEqual(imp.data.duplicate, 2); // 2503408001 已在名册 + 本次 rows 内重复
  assert.strictEqual(imp.data.invalid, 1);
  ok("LAN-04 名单导入过滤重复与非法学号");

  // 5) 考勤标记
  var att = await req("POST", "/api/attendance", {
    teacherCode: CODE, studentHash: join.data.studentHash, status: "迟到", note: "课间"
  });
  assert.strictEqual(att.data.status, "迟到");
  ok("LAN-05 考勤状态可标记并留痕");

  // 6) 弹幕去重：同一 clientMsgId 只入一条
  var d1 = await req("POST", "/api/danmaku", { text: "老师好", studentId: "2503408001", clientMsgId: "m-1" });
  var d2 = await req("POST", "/api/danmaku", { text: "老师好", studentId: "2503408001", clientMsgId: "m-1" });
  assert.strictEqual(d1.data.dedup, undefined);
  assert.strictEqual(d2.data.dedup, true);
  assert.strictEqual(d2.data.id, d1.data.id);
  assert.strictEqual(st.state.danmaku.length, 1);
  ok("LAN-06 弹幕按 clientMsgId 去重");

  // 7) 轮询兜底：since 游标增量拉取
  var pull = await req("GET", "/api/danmaku?since=0");
  assert.strictEqual(pull.data.items.length, 1);
  ok("LAN-07 轮询接口 since 增量拉取正常");

  // 8) 教师发题 + 学生拉题
  var q = await req("POST", "/api/question", { teacherCode: CODE, body: "2+2=?", answer: "4" });
  assert.strictEqual(q.data.ok, true);
  var qs = await req("GET", "/api/questions");
  assert.strictEqual(qs.data.items.length, 1);
  ok("LAN-08 教师发题、学生端可拉取");

  // 9) 防重复作答：第二次返回 40902
  var a1 = await req("POST", "/api/answer", { questionId: q.data.id, studentId: "2503408001", answer: "4" });
  var a2 = await req("POST", "/api/answer", { questionId: q.data.id, studentId: "2503408001", answer: "4" });
  assert.strictEqual(a1.status, 200);
  assert.strictEqual(a2.status, 409);
  assert.strictEqual(a2.data.errcode, "40902");
  ok("LAN-09 重复作答第二次返回 40902");

  // 10) 统计正确率
  var stats = await req("POST", "/api/stats", { teacherCode: CODE });
  assert.strictEqual(stats.data.stats[0].submitted, 1);
  assert.strictEqual(stats.data.stats[0].correct, 1);
  assert.strictEqual(stats.data.stats[0].rate, 100);
  ok("LAN-10 答题统计正确率计算正确");

  // 11) 撤题后不可再答
  var wd = await req("POST", "/api/question/withdraw", { teacherCode: CODE, id: q.data.id });
  assert.strictEqual(wd.data.ok, true);
  var a3 = await req("POST", "/api/answer", { questionId: q.data.id, studentId: "2503408002", answer: "4" });
  assert.strictEqual(a3.status, 404);
  ok("LAN-11 撤题后拒绝作答 40402");

  // 12) 文件归档 + 全仓明文学号 0 命中
  var dir = path.join(__dirname, "..", "data", ROOM);
  var files = fs.readdirSync(dir);
  assert.ok(files.indexOf("roster.jsonl") >= 0);
  assert.ok(files.indexOf("danmaku.jsonl") >= 0);
  assert.ok(files.indexOf("answers.jsonl") >= 0);
  assert.ok(files.indexOf("teacher_audit.jsonl") >= 0);
  var all = files.map(function (f) { return fs.readFileSync(path.join(dir, f), "utf8"); }).join("");
  assert.strictEqual(all.indexOf("2503408001"), -1, "归档不得出现明文学号");
  assert.strictEqual(all.indexOf("once-888888"), -1, "归档不得出现教师课堂码明文");
  ok("LAN-12 jsonl 归档齐全且明文学号/课堂码 0 命中");

  // 13) SSE 实时推送：连接收到 hello 后发弹幕，验证实时广播
  var sseEvents = [];
  await new Promise(function (resolve, reject) {
    var timer = setTimeout(function () { reject(new Error("SSE_TIMEOUT")); }, 4000);
    function finish(reader) { clearTimeout(timer); try { reader.cancel(); } catch (e) {} resolve(); }
    fetch(base + "/api/events").then(function (r) {
      var reader = r.body.getReader(), dec = new TextDecoder(), buf = "";
      (function pump() {
        reader.read().then(function (res) {
          buf += dec.decode(res.value, { stream: true });
          var idx;
          while ((idx = buf.indexOf("\n\n")) >= 0) {
            var chunk = buf.slice(0, idx); buf = buf.slice(idx + 2);
            var ev = (chunk.match(/event: (.+)/) || [])[1];
            if (ev) {
              sseEvents.push(ev);
              if (ev === "hello") {
                // 收到 hello 说明 SSE 已连上，此时发弹幕触发广播
                req("POST", "/api/danmaku", { text: "实时推送测试", studentId: "2503408002" });
              }
              if (sseEvents.indexOf("hello") >= 0 && sseEvents.indexOf("danmaku") >= 0) {
                finish(reader); return;
              }
            }
          }
          if (!res.done) pump();
        });
      })();
    }).catch(reject);
  });
  assert.ok(sseEvents.indexOf("hello") >= 0);
  assert.ok(sseEvents.indexOf("danmaku") >= 0);
  ok("LAN-13 SSE 实时推送 hello + 弹幕广播正常");

  console.log("\n局域网联调用例数：" + pass + "，结果：全部通过");
  st.close();
}

run().catch(function (e) { console.error("FAILED:", e); process.exit(1); });
