/* ===========================================================
   ClassFlow Cloud Adapter · 数字教材嵌入版数据层（方向 4）
   -----------------------------------------------------------
   替代教师 v1.0 的 classflow-cloud.js（原版硬编码明文教师口令并直连
   线上生产云表，考试期间禁止写入）。本适配器提供与 v1.0 完全同名的
   window.ClassFlowCloud 接口，支持两种后端：

   1) lan  ：教师端局域网服务器（用户已有 局域网服务器/server.js）
              通过 window.CLASSFLOW_LAN_BASE = "http://<教师机IP>:3000" 启用；
              所有互动落在教师机 data/<课堂码>/*.jsonl（学号已脱敏）。
   2) local：默认离线演示模式，数据只存本机 localStorage，零外网请求；
              教师身份采用一次性课堂码 + SHA-256 摘要校验，源码 0 明文口令。

   安全红线：本文件不访问任何 WorkBuddy 云端生产表，不含 PAT / 明文口令。
   =========================================================== */
(function(){
  "use strict";

  var ID_KEY = "isad_classflow_embed_identity_v1";
  var LOCAL_KEY = "isad_classflow_embed_local_v1";
  var CODE_KEY = "isad_classflow_embed_oncecode_v1";
  var LETTERS = ["A", "B", "C", "D", "E", "F"];
  var LAN_BASE = String(window.CLASSFLOW_LAN_BASE || (function(){
    try { return localStorage.getItem("cf_lan_base") || ""; } catch(e){ return ""; }
  })()).replace(/\/+$/, "");
  var MODE = LAN_BASE ? "lan" : "local";

  var CFG = {
    mode: MODE,
    lanBase: LAN_BASE,
    endpoint: LAN_BASE || "(本地离线演示，不连接线上云端)",
    defaultRoom: "ISAD",
    pollMs: 2000,
    teacherAuth: "一次性课堂码 + SHA-256 摘要（localStorage 仅存哈希）",
    dataBoundary: "禁止写线上云端生产数据"
  };

  var state = {
    identity: loadIdentity(),
    teacherCode: "",          /* 仅内存，校验通过后供本次会话服务端调用，不落盘 */
    polls: {},
    pollSeq: 0,
    hiddenDm: {},
    local: null,
    onceCodePlain: ""
  };

  /* ---------------- 工具 ---------------- */
  function loadIdentity(){
    try { return JSON.parse(sessionStorage.getItem(ID_KEY) || "null"); } catch(e){ return null; }
  }
  function saveIdentity(id){
    state.identity = id;
    try {
      if(id) sessionStorage.setItem(ID_KEY, JSON.stringify(id));
      else sessionStorage.removeItem(ID_KEY);
    } catch(e){}
  }
  function sha256Hex(str){
    if(window.crypto && window.crypto.subtle && window.TextEncoder){
      return window.crypto.subtle.digest("SHA-256", new TextEncoder().encode(String(str)))
        .then(function(buf){
          return Array.prototype.map.call(new Uint8Array(buf), function(b){
            return ("0" + b.toString(16)).slice(-2);
          }).join("");
        });
    }
    /* 非安全上下文降级：确定性 8 位摘要，仅用于本地演示 */
    var h = 2166136261;
    for(var i = 0; i < str.length; i++){
      h ^= str.charCodeAt(i);
      h = (h * 16777619) >>> 0;
    }
    return Promise.resolve("local-" + h.toString(16));
  }
  function hashStudentId(sid){
    return sha256Hex("cf-student|" + String(sid || "")).then(function(h){ return h.slice(0, 16); });
  }
  function uid(){
    return Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 8);
  }
  function letter(i){ return LETTERS[Number(i)] || ""; }

  /* ---------------- 本地离线数据层 ---------------- */
  function loadLocal(){
    if(state.local) return state.local;
    try {
      state.local = JSON.parse(localStorage.getItem(LOCAL_KEY) || "null") || {};
    } catch(e){ state.local = {}; }
    var d = state.local;
    d.danmaku = d.danmaku || [];
    d.questions = d.questions || [];
    d.answers = d.answers || [];
    d.nextDanmakuId = d.nextDanmakuId || 1;
    d.nextQuestionId = d.nextQuestionId || 1;
    return d;
  }
  function saveLocal(){
    try { localStorage.setItem(LOCAL_KEY, JSON.stringify(loadLocal())); } catch(e){}
  }
  var onceHashPromise = null;
  function ensureOnceCode(){
    if(!state.onceCodePlain){
      var plain = "";
      try { plain = sessionStorage.getItem(CODE_KEY) || ""; } catch(e){}
      if(!plain){
        plain = "once-" + String(Math.floor(Math.random() * 900000) + 100000);
        try { sessionStorage.setItem(CODE_KEY, plain); } catch(e){}
      }
      state.onceCodePlain = plain;   /* 仅驻留内存供界面展示，不入持久化源码 */
    }
    if(!onceHashPromise) onceHashPromise = sha256Hex("cf-teacher|" + state.onceCodePlain);
    return onceHashPromise;
  }
  ensureOnceCode();
  function localDanmaku(r){
    return { id:r.id, content:r.text, nickname:r.nickname || "同学",
             visible:!state.hiddenDm[r.id], ts:r.ts };
  }
  function localQuestion(q){
    return { id:q.id, stem:q.stem, options:q.options,
             answer_index:LETTERS.indexOf(q.answer), created_at:q.ts,
             closed:!!q.closed };
  }

  /* ---------------- 局域网 HTTP / SSE ---------------- */
  function api(path, method, body){
    var opts = { method: method || "GET", headers:{ "Accept":"application/json" } };
    if(body !== undefined){
      opts.headers["Content-Type"] = "application/json";
      opts.body = JSON.stringify(body);
    }
    return fetch(CFG.lanBase + path, opts).then(function(r){
      return r.json().catch(function(){ return {}; }).then(function(j){
        if(r.status >= 400 || j.ok === false){
          var err = new Error(j.message || ("HTTP " + r.status));
          err.errcode = j.errcode;
          throw err;
        }
        return j;
      });
    });
  }
  function lanDanmaku(r){
    return { id:r.id, content:r.text, nickname:r.studentHash ? r.studentHash.slice(0, 8) : "同学",
             visible:!state.hiddenDm[r.id], ts:r.ts };
  }
  function lanQuestion(q){
    var lines = String(q.body || "").split(/\r?\n/).map(function(x){ return x.trim(); }).filter(Boolean);
    var stem = lines.shift() || "(无题干)";
    return { id:q.id, stem:stem, options:lines.length ? lines : ["A", "B"],
             answer_index:LETTERS.indexOf(String(q.answer || "").trim().toUpperCase()),
             created_at:q.ts, closed:!!q.closed };
  }

  /* ---------------- 公开 API（与 v1.0 同签名） ---------------- */
  function setIdentity(role, room, name){
    var id = { role:role, room:room || CFG.defaultRoom, nickname:name || "匿名", ts:Date.now() };
    if(role === "student" && state.identity && state.identity.studentHash && state.identity.nickname === name){
      id.studentHash = state.identity.studentHash;
    }
    saveIdentity(id);
    /* 局域网模式：学生加入课堂（学号脱敏由服务端完成），失败不阻断本地展示 */
    if(CFG.mode === "lan" && role === "student" && !id.studentHash){
      api("/api/join", "POST", {
        studentId: String(window.CLASSFLOW_STUDENT_ID || id.nickname),
        name: id.nickname
      }).then(function(res){
        if(state.identity && state.identity.ts === id.ts){
          state.identity.studentHash = res.studentHash;
          saveIdentity(state.identity);
        }
      }).catch(function(){});
    }
    return id;
  }
  function clearIdentity(){ state.teacherCode = ""; saveIdentity(null); }

  function checkTeacherCode(code){
    var input = String(code || "").trim();
    if(!input) return Promise.resolve(false);
    if(CFG.mode === "lan"){
      /* 优先无副作用校验端点；若教师机 server.js 未升级则回退 /api/stats */
      return api("/api/verify-teacher", "POST", { teacherCode:input })
        .then(function(){ state.teacherCode = input; return true; })
        .catch(function(e){
          if(e && e.errcode === "40301") return false;
          return api("/api/stats?teacherCode=" + encodeURIComponent(input), "GET")
            .then(function(){ state.teacherCode = input; return true; })
            .catch(function(e2){ return !(e2 && e2.errcode === "40301"); });
        });
    }
    return ensureOnceCode().then(function(hash){
      return sha256Hex("cf-teacher|" + input).then(function(calc){ return calc === hash; });
    });
  }

  function sendDanmaku(text){
    var content = String(text || "").trim();
    if(!content) return Promise.reject(new Error("弹幕内容为空"));
    var id = state.identity || {};
    if(CFG.mode === "lan"){
      return hashStudentId(id.studentHash || id.nickname || "anon").then(function(sh){
        return api("/api/danmaku", "POST", {
          text:content, studentHash:sh, clientMsgId:uid()
        }).then(function(res){ return lanDanmaku(res.item || {id:res.id, text:content}); });
      });
    }
    var d = loadLocal();
    var item = { id:d.nextDanmakuId++, text:content, nickname:id.nickname || "同学", ts:new Date().toISOString() };
    d.danmaku.push(item);
    saveLocal();
    return Promise.resolve(localDanmaku(item));
  }

  function fetchDanmaku(afterId){
    var since = Number(afterId || 0);
    if(CFG.mode === "lan"){
      return api("/api/danmaku?since=" + since, "GET").then(function(res){
        return (res.items || []).filter(function(r){ return r.id > since; }).map(lanDanmaku);
      });
    }
    return Promise.resolve(loadLocal().danmaku
      .filter(function(r){ return r.id > since; }).map(localDanmaku));
  }

  function hideDanmaku(id){
    state.hiddenDm[String(id)] = true;
    return Promise.resolve(true);
  }

  function publishQuestion(payload){
    var stem = String(payload.stem || "").trim();
    var options = (payload.options || []).map(function(x){ return String(x).trim(); }).filter(Boolean);
    if(!stem || options.length < 2) return Promise.reject(new Error("题干或选项不完整"));
    var answerIdx = Number(payload.answer_index);
    if(isNaN(answerIdx) || answerIdx < 0 || answerIdx >= options.length) answerIdx = 0;
    var id = state.identity || {};
    if(CFG.mode === "lan"){
      return api("/api/question", "POST", {
        body:stem + "\n" + options.join("\n"),
        answer:letter(answerIdx),
        teacherCode:state.teacherCode
      }).then(function(res){ return lanQuestion(res.item || {id:res.id, body:stem}); });
    }
    var d = loadLocal();
    var q = { id:d.nextQuestionId++, stem:stem, options:options,
              answer:letter(answerIdx), ts:new Date().toISOString(), closed:false };
    d.questions.push(q);
    saveLocal();
    return Promise.resolve(localQuestion(q));
  }

  function fetchQuestions(afterId){
    var since = Number(afterId || 0);
    if(CFG.mode === "lan"){
      return api("/api/questions", "GET").then(function(res){
        return (res.items || []).filter(function(q){ return q.id > since; }).map(lanQuestion);
      });
    }
    return Promise.resolve(loadLocal().questions
      .filter(function(q){ return !q.closed && q.id > since; }).map(localQuestion));
  }

  function withdrawQuestion(id){
    var qid = Number(id);
    if(CFG.mode === "lan"){
      return api("/api/question/withdraw", "POST", {
        id:qid, teacherCode:(state.identity || {}).teacherCode || ""
      }).then(function(){ return true; });
    }
    var d = loadLocal();
    d.questions.forEach(function(q){ if(q.id === qid) q.closed = true; });
    saveLocal();
    return Promise.resolve(true);
  }

  function submitAnswer(qid, choice){
    var qId = Number(qid), ch = Number(choice);
    var id = state.identity || {};
    if(isNaN(qId) || isNaN(ch)) return Promise.reject(new Error("题目或选项无效"));
    if(CFG.mode === "lan"){
      return hashStudentId(id.studentHash || id.nickname || "anon").then(function(sh){
        return api("/api/answer", "POST", {
          questionId:qId, answer:letter(ch), studentId:sh
        }).then(function(){ return true; });
      });
    }
    var d = loadLocal();
    var key = qId + "|" + (id.nickname || "anon");
    if(d.answers.some(function(a){ return a.key === key; })){
      return Promise.reject(new Error("重复作答，已拒绝（40902）"));
    }
    d.answers.push({ key:key, questionId:qId, choice:ch, answer:letter(ch), ts:new Date().toISOString() });
    saveLocal();
    return Promise.resolve(true);
  }

  function fetchAnswers(qid){
    var qId = Number(qid);
    if(CFG.mode === "lan"){
      /* 学生答案在教师机，浏览器不暴露个人答卷；仅返回本地提交记录用于界面回显 */
      return Promise.resolve(loadLocal().answers
        .filter(function(a){ return a.questionId === qId; })
        .map(function(a){ return { question_id:qId, choice:a.choice, studentHash:"(本机)", ts:a.ts }; }));
    }
    return Promise.resolve(loadLocal().answers
      .filter(function(a){ return a.questionId === qId; })
      .map(function(a){ return { question_id:qId, choice:a.choice, nickname:a.key.split("|")[1], ts:a.ts }; }));
  }

  /* ---------------- 可靠轮询（A2 思路的嵌入版） ---------------- */
  function poll(task, ms){
    var key = (task && task.name) || ("poll-" + (++state.pollSeq));
    var prev = state.polls[key];
    if(prev && !prev.stopped) prev.stop();     /* 防定时器叠加 */
    var interval = Math.max(500, Number(ms || CFG.pollMs));
    var p = { key:key, task:task, stopped:false, timer:null, inFlight:false, failStreak:0, degraded:false };
    function run(){
      if(p.stopped || p.inFlight || document.visibilityState === "hidden") return;
      p.inFlight = true;
      Promise.resolve().then(task).then(function(){
        p.inFlight = false; p.failStreak = 0; p.degraded = false;
      }, function(){
        p.inFlight = false;
        p.failStreak++;
        if(p.failStreak >= 3){
          p.degraded = true;
          clearInterval(p.timer); p.timer = null;
          if(window.ClassFlowEmbed && window.ClassFlowEmbed.onPollDegraded){
            window.ClassFlowEmbed.onPollDegraded(key);
          }
        }
      });
    }
    p.stop = function(){ p.stopped = true; clearInterval(p.timer); p.timer = null; delete state.polls[key]; };
    p.trigger = run;
    state.polls[key] = p;
    run();
    p.timer = setInterval(run, interval);
    return p.stop;
  }
  function triggerPoll(key){
    var p = state.polls[key];
    if(p && !p.stopped && !p.degraded) p.trigger();
  }
  function stopAllPolls(){
    Object.keys(state.polls).forEach(function(k){ state.polls[k].stop(); });
  }
  if(document.addEventListener){
    document.addEventListener("visibilitychange", function(){
      if(document.visibilityState === "visible"){
        Object.keys(state.polls).forEach(function(k){
          var p = state.polls[k];
          if(!p.stopped && !p.degraded) p.trigger();
        });
      }
    });
  }

  window.ClassFlowCloud = {
    config: CFG,
    ready: function(){ return Promise.resolve(true); },
    getIdentity: function(){ return state.identity; },
    setIdentity: setIdentity,
    clearIdentity: clearIdentity,
    checkTeacherCode: checkTeacherCode,
    sendDanmaku: sendDanmaku,
    fetchDanmaku: fetchDanmaku,
    hideDanmaku: hideDanmaku,
    publishQuestion: publishQuestion,
    fetchQuestions: fetchQuestions,
    withdrawQuestion: withdrawQuestion,
    submitAnswer: submitAnswer,
    fetchAnswers: fetchAnswers,
    poll: poll,
    triggerPoll: triggerPoll,
    stopAllPolls: stopAllPolls,
    /* 供嵌入层与测试使用的诊断扩展（v1.0 无此字段，不影响兼容） */
    diagnostics: {
      mode: function(){ return CFG.mode; },
      onceCode: function(){ return state.onceCodePlain; },
      hashStudentId: hashStudentId,
      sha256Hex: sha256Hex,
      polls: function(){ return state.polls; }
    }
  };
})();
