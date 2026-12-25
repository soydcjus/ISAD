/* ===========================================================
   ClassFlow Embed · 数字教材嵌入适配层（期末上机重点方向 4）
   -----------------------------------------------------------
   目标：把 ClassFlow 互动能力挂到《信息系统分析与设计》数字教材
         的门户页、九章正文页与练习页，实现「读到哪、练到哪、互动到哪」。
   兼容：不修改 app.js（进度 / 术语浮窗 / PDF / PPT 轮播），
         不覆盖任何全局变量，DOM 注入带 data-cf-embed 幂等标记。
   边界：仅在本机或教师机局域网处理数据，绝不写线上云端生产表。
   =========================================================== */
(function(){
  "use strict";

  var BANK = {
    1: { q:"智能体（Agent）区别于传统程序的核心特征是？",
         options:["按固定顺序执行指令","能感知环境、自主决策并采取行动","只能处理结构化表格","必须依赖云端大模型才能运行"],
         answer:1, why:"教材第 1 章：智能体以「感知—决策—行动」循环实现目标导向的自主行为。" },
    2: { q:"信息系统规划阶段进行可行性分析时，以下哪项不属于常见维度？",
         options:["技术可行性","经济可行性","法律与合规可行性","界面配色可行性"],
         answer:3, why:"教材第 2 章：可行性通常涵盖技术、经济、管理/操作、法律与进度等维度，配色属详细设计。" },
    3: { q:"在需求分析中，「系统应在 1 秒内返回查询结果」属于？",
         options:["功能需求","非功能需求（性能）","业务背景","数据字典"],
         answer:1, why:"教材第 3 章：非功能需求描述性能、安全、可用性等可度量质量属性。" },
    4: { q:"总体设计中用于描述系统模块划分、调用关系与数据流向的是？",
         options:["架构设计 / 模块结构图","用例图","甘特图","ER 图"],
         answer:0, why:"教材第 4 章：总体设计关注架构、模块与接口；用例图属需求，ER 图属数据设计。" },
    5: { q:"提示词工程中，为降低大模型幻觉最有效的知识增强方式是？",
         options:["提高温度参数","检索增强生成（RAG）引入权威知识库","重复提问三遍","缩短用户输入"],
         answer:1, why:"教材第 5 章：RAG 将知识库检索结果注入上下文，为回答提供可溯源依据。" },
    6: { q:"智能体记忆体系中，用于保存跨会话长期偏好与事实的是？",
         options:["长期记忆","工作记忆（上下文窗口）","临时变量","浏览器缓存"],
         answer:0, why:"教材第 6 章：短期/工作记忆服务当前任务，长期记忆沉淀跨会话知识。" },
    7: { q:"多智能体系统相较单智能体的主要优势是？",
         options:["完全不需要任务拆分","可通过角色分工与协作处理复杂流程","一定比单智能体成本低","无需定义通信协议"],
         answer:1, why:"教材第 7 章：复杂工作流通过角色分工、编排与通信协议协同完成。" },
    8: { q:"低代码平台在信息系统实施中的主要价值是？",
         options:["取代全部需求分析与设计","以可视化配置快速搭建并迭代业务应用","自动保证数据合规","消除所有测试工作"],
         answer:1, why:"教材第 8 章：低代码提升原型与业务应用交付效率，仍需需求、设计与测试把关。" },
    9: { q:"系统测试与项目管理中，用于量化「是否可按期交付」的常用工具是？",
         options:["进度基准与里程碑跟踪","仅凭开发者主观感觉","只统计代码行数","忽略缺陷记录"],
         answer:0, why:"教材第 9 章：以范围、里程碑、缺陷与风险台账支撑交付判断。" }
  };

  var EMBED_KEY = "isad_classflow_embed_quiz_v1";
  var REPORT_KEY = "isad_classflow_embed_report_v1";

  function currentScriptBase(){
    var s = document.currentScript;
    if(s && s.src) return s.src.replace(/[^/]*$/, "");
    var arr = document.getElementsByTagName("script");
    for(var i = arr.length - 1; i >= 0; i--){
      if((arr[i].src || "").indexOf("embed.js") > -1) return arr[i].src.replace(/[^/]*$/, "");
    }
    return "classflow/";
  }

  function resolveContext(){
    var path = decodeURIComponent((location.pathname || "").replace(/\/+$/, ""));
    var file = path.split("/").pop() || "index.html";
    var mCh = file.match(/^ch(\d\d)\.html$/i);
    var mGame = file.match(/^game_ch(\d\d)\.html$/i);
    var type = "other", chapter = 0;
    if(mCh){ type = "chapter"; chapter = parseInt(mCh[1], 10); }
    else if(mGame){ type = "game"; chapter = parseInt(mGame[1], 10); }
    else if(file === "index.html" && path.indexOf("html教材") > -1) type = "portal";
    else if(file === "index.html") type = "results";
    else if(file === "appendix.html") type = "appendix";
    else if(file.indexOf("实验环境") > -1) type = "lab";
    return { file:file, type:type, chapter:chapter, title:document.title || "" };
  }

  function esc(s){
    return String(s == null ? "" : s)
      .replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;")
      .replace(/"/g,"&quot;");
  }
  function toast(msg){
    var t = document.getElementById("cfEmbedToast");
    if(!t){
      t = document.createElement("div");
      t.id = "cfEmbedToast";
      t.className = "cf-embed-toast";
      t.setAttribute("role", "status");
      document.body.appendChild(t);
    }
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(toast.timer);
    toast.timer = setTimeout(function(){ t.classList.remove("show"); }, 3600);
  }
  function loadRecords(){
    try { return JSON.parse(sessionStorage.getItem(EMBED_KEY) || "{}"); } catch(e){ return {}; }
  }
  function saveRecords(r){
    try { sessionStorage.setItem(EMBED_KEY, JSON.stringify(r)); } catch(e){}
  }

  /* ---------- 随堂测卡片：读到哪、练到哪 ---------- */
  function renderQuickQuiz(ctx){
    if(ctx.type !== "chapter" || !BANK[ctx.chapter]) return;
    if(document.getElementById("cfQuickQuiz")) return;      /* 幂等 */
    var item = BANK[ctx.chapter];
    var rec = loadRecords()[ctx.chapter];
    var card = document.createElement("section");
    card.id = "cfQuickQuiz";
    card.className = "cf-quiz-card";
    card.setAttribute("data-cf-embed", "quick-quiz");
    card.innerHTML =
      '<div class="cf-quiz-head"><span class="cf-quiz-tag">CF 随堂测</span>' +
      '<b>第 ' + ctx.chapter + ' 章 · 即时自测</b>' +
      '<span class="cf-quiz-sub">作答结果可同步至 ClassFlow 课堂</span></div>' +
      '<p class="cf-quiz-stem">' + esc(item.q) + '</p>' +
      '<div class="cf-quiz-opts">' +
        item.options.map(function(o, i){
          return '<button type="button" class="cf-quiz-opt' + (rec && rec.choice === i ? " picked" : "") +
                 '" data-opt="' + i + '"><span class="cf-quiz-letter">' + "ABCD"[i] + '</span>' + esc(o) + '</button>';
        }).join("") +
      '</div>' +
      '<div class="cf-quiz-feedback"' + (rec ? "" : " hidden") + '>' +
        (rec ? (rec.correct ? "✓ 回答正确。" : "✗ 再看看教材原文。") + " " + esc(item.why) : "") +
      '</div>' +
      '<div class="cf-quiz-foot">' +
        '<button type="button" class="cf-quiz-sync" data-cf-embed="sync">同步到课堂互动</button>' +
        '<span class="cf-quiz-note"></span>' +
      '</div>';

    var anchor = document.getElementById("termtip") || document.querySelector("main");
    if(anchor && anchor.parentNode) anchor.parentNode.insertBefore(card, anchor);
    else document.body.appendChild(card);

    var fb = card.querySelector(".cf-quiz-feedback");
    var note = card.querySelector(".cf-quiz-note");
    var opts = card.querySelectorAll(".cf-quiz-opt");
    Array.prototype.forEach.call(opts, function(btn){
      btn.addEventListener("click", function(){
        var choice = parseInt(btn.getAttribute("data-opt"), 10);
        var correct = (choice === item.answer);
        Array.prototype.forEach.call(opts, function(x){ x.classList.remove("picked", "right", "wrong"); });
        btn.classList.add("picked", correct ? "right" : "wrong");
        var r = loadRecords();
        r[ctx.chapter] = { choice:choice, correct:correct, ts:new Date().toISOString() };
        saveRecords(r);
        fb.hidden = false;
        fb.innerHTML = (correct ? "<b>✓ 回答正确。</b>" : "<b>✗ 再看看教材原文。</b>") + " " + esc(item.why);
        /* 若已通过悬浮条进入课堂，把随堂测成绩以弹幕形式同步（不含明文学号） */
        var cloud = window.ClassFlowCloud;
        if(cloud && cloud.getIdentity()){
          cloud.sendDanmaku("第" + ctx.chapter + "章随堂测：" + (correct ? "正确" : "需复盘") + "（" + "ABCD"[choice] + "）")
            .then(function(){ note.textContent = "已同步到课堂弹幕"; })
            .catch(function(){ note.textContent = "本机已记录，课堂同步失败"; });
        }else{
          note.textContent = "已记录在本机；点击右下角「CF ClassFlow → 互动」进入课堂后可同步";
        }
      });
    });
    card.querySelector('[data-cf-embed="sync"]').addEventListener("click", function(){
      var cloud = window.ClassFlowCloud;
      if(!cloud || !cloud.getIdentity()){
        toast("请先点击右下角 CF ClassFlow → 互动 进入课堂");
        var toggle = document.getElementById("cfToggle");
        if(toggle) toggle.click();
        return;
      }
      var rec2 = loadRecords()[ctx.chapter];
      if(!rec2){ toast("请先完成本题作答"); return; }
      cloud.publishQuestion({
        stem:item.q, options:item.options, answer_index:item.answer
      }).then(function(){
        toast("已将第 " + ctx.chapter + " 章随堂测发布到课堂");
        note.textContent = "已发布到课堂（教师端可查看统计）";
      }).catch(function(err){ toast(err.message || "发布失败", "warn"); });
    });
  }

  /* ---------- 教师演示课堂码提示（不写明文入源码） ---------- */
  function wireTeacherCodeHint(){
    if(!window.ClassFlowCloud || !window.ClassFlowCloud.diagnostics) return;
    var seen = false;
    function attach(){
      var input = document.getElementById("cfTeacherCode");
      if(!input || seen) return;
      seen = true;
      var cloud = window.ClassFlowCloud;
      var hint = document.createElement("p");
      hint.className = "cf-sub";
      hint.setAttribute("data-cf-embed", "code-hint");
      var mode = cloud.config.mode;
      if(mode === "lan"){
        hint.innerHTML = "局域网模式：输入教师机启动时打印的一次性课堂码（<code>once-XXXXXX</code>）。";
      }else{
        var code = cloud.diagnostics.onceCode() || "";
        hint.innerHTML = "本地离线演示课堂码：<code>" + esc(code) +
          "</code>（一次性、仅本次会话内存显示；点击「进入」后输入框立即清空）。";
      }
      if(input.parentNode) input.parentNode.insertBefore(hint, input.nextSibling);
    }
    var timer = setInterval(function(){
      attach();
      if(seen) clearInterval(timer);
    }, 300);
    setTimeout(function(){ clearInterval(timer); }, 60000);
  }

  /* ---------- 与 v1.0 主脚本的回调 ---------- */
  function onRosterImport(report){
    try {
      var prev = JSON.parse(sessionStorage.getItem(REPORT_KEY) || "[]");
      prev.push({ ts:new Date().toISOString(), report:report });
      sessionStorage.setItem(REPORT_KEY, JSON.stringify(prev.slice(-20)));
    } catch(e){}
  }
  function onPollDegraded(key){
    toast("互动同步连续失败，已降级停表；请在互动面板点击「重试同步」恢复（" + key + "）");
  }

  var ctx = resolveContext();
  function init(){
    ctx = resolveContext();
    renderQuickQuiz(ctx);
    wireTeacherCodeHint();
  }

  window.ClassFlowEmbed = {
    version: "1.0-textbook-embed",
    base: currentScriptBase(),
    context: ctx,
    bank: BANK,
    init: init,
    renderQuickQuiz: renderQuickQuiz,
    onRosterImport: onRosterImport,
    onPollDegraded: onPollDegraded,
    getQuizRecords: loadRecords,
    getImportReports: function(){
      try { return JSON.parse(sessionStorage.getItem(REPORT_KEY) || "[]"); } catch(e){ return []; }
    }
  };

  if(document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
