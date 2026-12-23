/* js/workspace.js — workspace.html?view=: tools (الأصل) · planner · favorites · search · lectures · professors · settings.
   كل ما يظهر من مواد قسم الطالب ومرحلته (COURSES) أو من الخادم لصاحب الحساب. */
(function(){
  "use strict";
  if(MS.dataError())return;
  MS.initShared();MS.initHeader();
  var $=MS.$,el=MS.el,root=$("workspaceContent"),params=new URLSearchParams(location.search),view=params.get("view")||"tools";
  function t(ar,en){return MS.lang==="en"?en:ar;}
  function text(tag,cls,ar,en){return el(tag,cls,t(ar,en));}
  function button(label,fn,cls){var b=el("button",cls||"btn btn-secondary",label);b.type="button";b.addEventListener("click",fn);return b;}
  function link(label,url,cls){var a=el("a",cls||"section-link",label);a.href=url;return a;}
  function empty(title,detail,parent){var box=el("div","empty");box.appendChild(el("strong","",title));if(detail)box.appendChild(el("p","",detail));(parent||root).appendChild(box);return box;}
  function name(c){return MS.lang==="en"?c.name:c.nameAr;}
  function courseUrl(c){return "course.html?id="+encodeURIComponent(c.id);}
  function field(type,placeholder){var input=el("input","field");input.type=type;input.placeholder=placeholder;input.setAttribute("aria-label",placeholder);return input;}
  function select(label,items){var s=el("select","field");s.setAttribute("aria-label",label);items.forEach(function(it){var o=el("option","",it[1]);o.value=it[0];s.appendChild(o);});return s;}
  function lectureRow(c,l){var a=el("a","latest-item");a.href=courseUrl(c)+"#lec-"+l.number;var type=(l.files[0]||{}).type;a.appendChild(el("span","pdf-icon",type==="quiz"?"MCQ":"PDF"));var info=el("div","latest-main");info.appendChild(el("strong","latest-name en",l.title));info.appendChild(el("p","latest-sub",name(c)));a.appendChild(info);a.appendChild(MS.icon("arrow",20));return a;}
  var names={
    search:["ابحث في موادك","Search your subjects"],
    favorites:["المفضلة وقائمة المراجعة","Favorites and review list"],
    lectures:["مكتبة المحاضرات","Lecture library"],
    professors:["الأساتذة","Professors"],
    tools:["أدوات الدراسة","Study tools"],
    planner:["خطّط لدراستك","Plan your study"],
    settings:["الإعدادات","Settings"]
  };
  if(!names[view])view="tools";
  var title=t.apply(null,names[view]);$("viewTitle").textContent=title;document.title=title+" | "+SITE.title;
  if(view==="tools")$("wsCrumb").parentNode.remove();document.body.setAttribute("data-view",view);
  var ctx={root:root,$:$,el:el,t:t,text:text,button:button,link:link,empty:empty,name:name,courseUrl:courseUrl,field:field,select:select};

  function search(isLectures){
    var toolbar=el("div","workspace-toolbar"),input=field("search",t("ابحث عن مادة أو أستاذ أو محاضرة","Search subject, professor or lecture"));input.id="search";input.value=params.get("q")||"";toolbar.appendChild(input);
    var sem=select(t("الفصل","Term"),[["all",t("كل الفصول","All terms")]].concat(SEMESTERS.map(function(s){return [String(s.id),MS.lang==="en"?(s.nameEn||s.name):s.name];})));toolbar.appendChild(sem);
    var cat=select(t("نوع المحتوى","Content type"),isLectures?[["lectures",t("المحاضرات","Lectures")]]:[["all",t("الكل","All")],["subjects",t("المواد","Subjects")],["lectures",t("المحاضرات","Lectures")],["professors",t("الأساتذة","Professors")]]);toolbar.appendChild(cat);root.appendChild(toolbar);
    var count=el("p","subtle");count.setAttribute("role","status");root.appendChild(count);var results=el("div");root.appendChild(results);
    function draw(){results.textContent="";var q=MS.norm(input.value).replace(/^ال/,""),n=0; // «الد» أثناء الكتابة تطابق «الدوائر»
      var courses=COURSES.filter(function(c){return sem.value==="all"||String(c.semester)===sem.value;});
      function matches(s){return !q||MS.norm(s).includes(q);}
      if(cat.value==="all"||cat.value==="subjects"){
        var found=courses.filter(function(c){return matches([c.name,c.nameAr,c.nameFa,c.code].concat(c.professors.map(function(p){return p.name;})).join(" "));});
        if(found.length){results.appendChild(text("h2","study-sub","المواد الدراسية","Subjects","دروس"));var grid=el("div","course-grid");found.forEach(function(c){grid.appendChild(MS.courseCard(c));});results.appendChild(grid);n+=found.length;}
      }
      if(cat.value==="all"||cat.value==="lectures"){
        var lectures=[];courses.forEach(function(c){c.lectures.forEach(function(l){if(matches([l.title,c.name,c.nameAr].join(" ")))lectures.push({c:c,l:l,date:l.files.reduce(function(d,f){return(f.added||"")>d?f.added:d;},"")});});});
        lectures.sort(function(a,b){return b.date.localeCompare(a.date);});
        if(lectures.length){results.appendChild(text("h2","study-sub","المحاضرات","Lectures","درس‌ها"));var list=el("div","latest-stack");lectures.forEach(function(it){list.appendChild(lectureRow(it.c,it.l));});results.appendChild(list);n+=lectures.length;}
      }
      if(cat.value==="professors"||(cat.value==="all"&&q)){
        var faculty=MS.professors().filter(function(p){return matches(p.name)&&p.courses.some(function(c){return courses.includes(c);});});
        if(faculty.length){results.appendChild(text("h2","study-sub","الأساتذة","Professors","استادان"));results.appendChild(facultyGrid(faculty));n+=faculty.length;}
      }
      if(q&&cat.value==="all"){
        var exs=extra.ex.filter(function(x){return MS.norm([x.subject,x.room,x.note,x.date].join(" ")).includes(q);});
        if(exs.length){results.appendChild(text("h2","study-sub","الامتحانات","Exams","امتحانات"));var xl=el("div","latest-stack");exs.forEach(function(x){var a=el("a","latest-item");a.href="exams.html";a.appendChild(el("strong","",x.subject));a.appendChild(el("span","subtle"," · "+x.date));xl.appendChild(a);});results.appendChild(xl);n+=exs.length;}
      }
      count.textContent=t("النتائج: ","Results: ")+n;
      if(!n)empty(t("لا توجد نتائج","No results"),t("جرّب كلمة أخرى أو غيّر التصفية.","Try another term or change your filters."),results);
    }
    var extra={ex:[]};
    if(!isLectures){MS.quick.exams().then(function(x){extra.ex=x||[];if(input.value)draw();});}
    input.addEventListener("input",draw);sem.addEventListener("change",draw);cat.addEventListener("change",draw);draw();
  }
  function favorites(){
    var tabs=el("div","chips"),content=el("div"),mode=params.get("tab")==="review"?"review":"subjects";root.appendChild(tabs);root.appendChild(content);
    function draw(){content.textContent="";Array.from(tabs.children).forEach(function(b,i){var on=(i===0)===(mode==="subjects");b.classList.toggle("is-on",on);b.setAttribute("aria-pressed",String(on));});
      if(mode==="subjects"){var list=COURSES.filter(function(c){return MS.favs.has(c.id);});if(!list.length)empty(t("لم تضف مواد إلى المفضلة بعد","No saved subjects yet"),t("اضغط على النجمة في أي مادة لتظهر هنا.","Tap the star on a subject to save it here."),content);else{var grid=el("div","course-grid");list.forEach(function(c){grid.appendChild(MS.courseCard(c,draw));});content.appendChild(grid);}}
      else{var list=el("div","latest-stack");COURSES.forEach(function(c){c.lectures.filter(function(l){return MS.review.has(c.id,l.number);}).forEach(function(l){list.appendChild(lectureRow(c,l));});});if(list.childElementCount)content.appendChild(list);else empty(t("قائمة المراجعة فارغة","Your review list is empty"),t("علّم أي محاضرة براجعها لاحقاً لتظهر هنا.","Mark a lecture for review to find it here."),content);}
    }
    [["subjects",t("المواد","Subjects")],["review",t("قائمة المراجعة","Review list")]].forEach(function(it){tabs.appendChild(button(it[1],function(){mode=it[0];draw();},"chip"));});draw();}
  function facultyGrid(list){var grid=el("div","faculty-grid");list.forEach(function(p){var card=el("article","faculty-card card");var initial=p.name.replace(/^(Dr|Mr|Mrs)\.\s*/,"").slice(0,2).toUpperCase();card.appendChild(el("span","prof-avatar",initial));card.appendChild(el("h2","en",p.name));if(p.roles.length)card.appendChild(el("p","subtle en",p.roles.join(" · ")));p.courses.forEach(function(c){card.appendChild(link(name(c),courseUrl(c)));});grid.appendChild(card);});return grid;}
  function professors(){var input=field("search",t("ابحث عن أستاذ","Search a professor")),box=el("div");input.id="search";root.appendChild(input);root.appendChild(el("div","workspace-toolbar"));root.appendChild(box);function draw(){box.textContent="";var list=MS.professors().filter(function(p){return MS.norm(p.name).includes(MS.norm(input.value));});if(list.length)box.appendChild(facultyGrid(list));else empty(t("لا توجد نتائج","No results"),"",box);}input.addEventListener("input",draw);draw();}
  function settings(){
    var card=el("section","card workspace-card");root.appendChild(card);
    function row(label,desc,control,tag){var r=el(tag||"label","settings-row"),copy=el("div");copy.appendChild(el("strong","",label));if(desc)copy.appendChild(el("p","subtle",desc));r.appendChild(copy);r.appendChild(control);card.appendChild(r);}
    var theme=select(t("المظهر","Appearance"),[["light",t("نهاري","Light")],["dark",t("ليلي","Dark")]]);theme.value=window.DSTheme.get();theme.addEventListener("change",function(){DSTheme.set(theme.value);MS.toast(t("حُفظ التغيير","Change saved"));});document.addEventListener("ds:theme",function(){theme.value=DSTheme.get();});row(t("المظهر","Appearance"),"",theme);
    var lang=select(t("اللغة","Language"),[["ar","العربية"],["en","English"]]);lang.value=MS.lang;lang.setAttribute("data-i18n-skip","");lang.addEventListener("change",function(){I18N.set(lang.value);});row(t("اللغة","Language"),"",lang);
    row(t("القسم والمرحلة","Department and stage"),t("المواد والجدول والامتحانات تتبع ما تختاره في حسابك.","Subjects, timetable and exams follow the choice in your account."),link(t("تغيير","Change"),"join.html","btn btn-secondary"),"div");
    var exportBtn=button(t("تنزيل نسخة","Download"),function(){var keys=["ms.fav","ms.read","ms.review","ms.study","ms.planner","ms.tasks"];var data={format:"dufatna-local-backup",version:1,created:new Date().toISOString(),data:{}};keys.forEach(function(k){data.data[k]=MS.load(k,null);});var url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:"application/json"})),a=link("","","");a.href=url;a.download="dufatna-study-backup.json";document.body.appendChild(a);a.click();a.remove();setTimeout(function(){URL.revokeObjectURL(url);},1000);});
    row(t("نسخة من بياناتك","Copy of your data"),t("ملف فيه تقدّمك ومخططك ومفضلتك كما هي على هذا الجهاز.","A file with your progress, planner and favorites as they are on this device."),exportBtn,"div");
  }
  if(view==="search")search(false);else if(view==="lectures")search(true);else if(view==="favorites")favorites();else if(view==="professors")professors();else if(view==="settings")settings();else window.IQ_VIEWS[view](ctx);
})();
