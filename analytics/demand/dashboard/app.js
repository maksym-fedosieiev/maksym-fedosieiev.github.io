const el = (id) => document.getElementById(id);
const nfmt = (value, digits=0) => value == null ? "—" : new Intl.NumberFormat("en-US",
  {maximumFractionDigits: digits, minimumFractionDigits: digits}).format(value);
const percent = (value) => value == null ? "—" : nfmt(100 * value, 2) + "%";
const sum = (rows, fn) => rows.reduce((total, row) => total + fn(row), 0);
const groups = (rows, key) => Map.groupBy(rows, key);
const colors = ["#263e58", "#23706e", "#a25a2b"];
const tabs = [...document.querySelectorAll("[role=tab]")];
let data, active;

function options(node, entries, base) {
  node.replaceChildren(...(base ? [new Option(base, "")] : []), ...entries.map((item) => new Option(item, item)));
}

function value(id, number, format) {
  el(id).dataset.value = number == null ? "" : number;
  el(id).textContent = format(number);
}

function describeWindow(label, emptyMessage="") {
  const scope = el("scope");
  const empty = el("empty");
  if(scope.textContent!==label)scope.textContent=label;
  if(empty.textContent!==emptyMessage)empty.textContent=emptyMessage;
  empty.hidden=!emptyMessage;
}

function tabular(id, headings, rows, selected) {
  const table = document.createElement("table");
  const head = table.createTHead().insertRow();
  for (const label of headings) {
    const col = document.createElement("th"); col.textContent = label; col.scope = "col"; head.append(col);
  }
  const body = table.createTBody();
  for (const line of rows) {
    const row = body.insertRow();
    if (line[0] === selected) row.className = "is-selected";
    line.forEach((item) => { row.insertCell().textContent = item; });
  }
  el(id).replaceChildren(table);
}

function score(rows, index, peak) {
  if (!rows.length) return {mae:null,rmse:null,wape:null,bias:null,peakMae:null};
  const errors = rows.map((row) => row[index] - row[7]);
  const abs = sum(errors, Math.abs);
  const peaks = rows.filter((row) => row[7] >= peak);
  return {mae:abs/rows.length, rmse:Math.sqrt(sum(errors,(v) => v*v)/rows.length),
    wape:abs/sum(rows,(row)=>row[7]), bias:sum(errors,(v)=>v)/rows.length,
    peakMae:peaks.length ? sum(peaks,(row)=>Math.abs(row[index]-row[7]))/peaks.length : null};
}

function draw(id, names, series, percentScale=1, baseline=null, minimum=0) {
  const canvas = el(id);
  const box = canvas.getBoundingClientRect();
  if (!box.width || !box.height) return;
  const scale = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(box.width * scale); canvas.height = Math.round(box.height * scale);
  const ctx = canvas.getContext("2d");
  ctx.scale(scale,scale);
  ctx.font = "11px Segoe UI, sans-serif";
  const left = 52, right = box.width-14, top = 15, bottom = box.height-30;
  const max = Math.max(minimum+1, baseline??0,...series.flat());
  const power = 10**Math.floor(Math.log10((max-minimum)/4));
  const step = ([1,2,2.5,5,10].find((v)=>v*power >= (max-minimum)/4) || 10) * power;
  const ceiling = Math.ceil(max/step)*step;
  const floor = Math.floor(minimum/step)*step;
  const y = (v)=>bottom-(v-floor)/(ceiling-floor)*(bottom-top);
  const x = (i)=>names.length === 1 ? (left+right)/2 : left+i*(right-left)/Math.max(1,names.length-1);
  function line(points,color,width,dash=[]) {
    if (!points.length) return;
    ctx.beginPath();ctx.strokeStyle=color;ctx.lineWidth=width;ctx.setLineDash(dash);
    ctx.moveTo(...points[0]);points.slice(1).forEach((point)=>ctx.lineTo(...point));ctx.stroke();ctx.setLineDash([]);
    if(points.length===1){ctx.fillStyle=color;ctx.fillRect(points[0][0]-3,points[0][1]-3,6,6);}
  }
  ctx.fillStyle="#526475";
  if (!names.length) {ctx.fillText("No observations match the filters.",left,75);return;}
  ctx.textAlign="right";
  for(let tick=floor;tick<=ceiling;tick+=step){line([[left,y(tick)],[right,y(tick)]],"#dce4e9",1);
    ctx.fillText(nfmt(tick/percentScale),left-7,y(tick)+3);}
  if (baseline!=null && baseline>=floor && baseline<=ceiling) line([[left,y(baseline)],[right,y(baseline)]],colors[2],1.3,[4,4]);
  for(const [index,values] of series.entries()) line(values.map((v,i)=>[x(i),y(v)]),colors[index],index===0?2.4:2);
  ctx.textAlign="center";
  const labelEvery=Math.max(1, Math.ceil(names.length/Math.max(3,Math.floor((right-left)/77))));
  names.forEach((label,i)=>{if(i%labelEvery===0)ctx.fillText(label,x(i),bottom+18);});
}

function forecastDetail() {
  const selectedDay=el("day").value;
  const rows=active.rows, column=active.index;
  const daily = [...groups(rows,(row)=>row[2])].map(([date,group])=>[
    date,Math.max(...group.map((row)=>row[7])),Math.max(...group.map((row)=>row[column])),
  ]);
  const plotted=selectedDay ? rows.filter((row)=>row[2]===selectedDay).map((row)=>[
    String(row[5]).padStart(2,"0")+":00"+(row[6] ? "b" : ""),row[7],row[column],
  ]) : daily;
  const floor=plotted.length ? Math.floor(Math.min(...plotted.flatMap((v)=>v.slice(1)))/10000)*10000 : 0;
  el("trend-title").textContent=selectedDay ? "Observed and forecast hourly demand" : "Observed and forecast daily peaks";
  draw("forecast-chart",plotted.map((row)=>selectedDay?row[0]:row[0].slice(5)),
    [plotted.map((row)=>row[1]),plotted.map((row)=>row[2])],1000,data.evidence.threshold_mw,floor);
  tabular("trend-table",[selectedDay?"Local start":"Operating day","Observed MW","Forecast MW"],
    plotted.map(([key,a,b])=>[key,nfmt(a),nfmt(b,1)]));
}

function demandView() {
  const months = data.demand.filter((row)=>row.grain==="month" && range(row.period));
  const observed = sum(months,(row)=>row.observed_hours);
  const expected = sum(months,(row)=>row.expected_hours);
  const window = months.length===1 ? "1 month" : months.length+" months";
  describeWindow(window+" · "+nfmt(observed)+" observed of "+nfmt(expected)+" hours",
    months.length ? "" : "No archive months in the selected window.");
  draw("months-chart",months.map((row)=>row.period),[months.map((row)=>row.mean_mw),months.map((row)=>row.peak_mw)],1000,null,40000);
  tabular("months-table",["Month","Observed hours","Expected hours","Mean MW","Peak MW"],
    months.map((row)=>[row.period,nfmt(row.observed_hours),nfmt(row.expected_hours),nfmt(row.mean_mw,1),nfmt(row.peak_mw)]));
  const profile = data.demand.filter((row)=>row.grain==="profile");
  const weekdays=profile.filter((row)=>row.period.startsWith("Weekday"));
  const weekends=profile.filter((row)=>row.period.startsWith("Weekend"));
  draw("hour-chart",weekdays.map((row)=>row.period.slice(-2)+":00"),
    [weekdays.map((row)=>row.mean_mw),weekends.map((row)=>row.mean_mw)],1000,null,50000);
}

function riskView() {
  const [high, margin, reserve, shift, under, over]=["high","margin","reserve","shift","under","over"].map((id)=>el(id).valueAsNumber);
  const valid = el("scenario").checkValidity() && margin<high;
  el("input-error").hidden=valid;
  const rows=valid?active.rows:[];
  let hits=0, missed=0, falseAlerts=0, shortfall=0, excess=0, shortfallHours=0, months=new Map();
  for(const row of rows){
    const actual=row[7], shifted=row[active.index]+shift;
    const gap=actual-Math.max(0,shifted+reserve);
    const lack=Math.max(gap,0);
    hits+=Number(actual>=high && shifted>=high-margin);
    missed+=Number(actual>=high && shifted<high-margin);
    falseAlerts+=Number(actual<high && shifted>=high-margin);
    shortfall+=lack;excess+=Math.max(-gap,0);shortfallHours+=Number(gap>0);
    months.set(row[3],(months.get(row[3])??0)+lack);
  }
  const present = (v) => rows.length ? v : null;
  value("missed",present(missed),nfmt);
  value("false",present(falseAlerts),nfmt);
  value("recall",hits+missed?hits/(hits+missed):null,percent);
  el("warning-label").textContent=valid ? "Warning at " + nfmt(high-margin) + " MW. Reserve affects capacity coverage." : "";
  const cost=present(shortfall*under+excess*over);
  el("reserve-table").dataset.scenarioCost=cost??"";
  tabular("reserve-table",["Hours with shortfall","Shortfall (MWh)","Excess (MWh)","Scenario cost (USD)"],
    [[nfmt(present(shortfallHours)),nfmt(present(shortfall),1),nfmt(present(excess),1),nfmt(cost,2)]]);
  draw("risk-chart",[...months.keys()], [[...months.values()]]);
}

function range(month) {
  return (!el("from").value || month>=el("from").value) && (!el("through").value || month<=el("through").value);
}

function repaint() {
  if(!active)return;
  if(!el("demand").hidden){
    demandView();
    return;
  }
  describeWindow(active.scope, active.rows.length ? "" : "No matched forecast hours in the selected period.");
  if(!el("forecast").hidden) forecastDetail();
  if(!el("risk").hidden) riskView();
}

function update() {
  const split=el("split").value;
  const selected=el("model").value;
  const rows=data.forecast.filter((row)=>(split==="Both" || row[0]===split) && range(row[3]));
  const index=8+data.model_names.indexOf(selected);
  active={rows,index,scope:split+" · "+nfmt(rows.length)+" matched hours · "+selected};
  const oldDay=el("day").value;
  const uniqueDays=[...new Set(rows.map((row)=>row[2]))];
  options(el("day"), uniqueDays, "Daily peaks");
  if(uniqueDays.includes(oldDay))el("day").value=oldDay;
  const result=score(rows,index,data.evidence.threshold_mw);
  value("mae",result.mae,(v)=>v==null?"—":nfmt(v,1)+" MW");
  value("wape",result.wape,percent);
  value("bias",result.bias,(v)=>v==null?"—":nfmt(v,1)+" MW");
  value("peak-mae",result.peakMae,(v)=>v==null?"—":nfmt(v,1)+" MW");
  tabular("model-table",["Model","MAE (MW)","RMSE (MW)","WAPE"],
    data.model_names.map((model,n)=>{const a=score(rows,8+n,data.evidence.threshold_mw);
      return [model,nfmt(a.mae,1),nfmt(a.rmse,1),percent(a.wape)];}),selected);
  el("selection-note").textContent="Validation selected " + data.evidence.selected.preferred_model +
    ". The 2024 test was reserved for evaluation. High load begins at "+nfmt(data.evidence.threshold_mw)+" MW.";
  repaint();
}

function showTab(choice) {
  tabs.forEach((tab)=>{const visible=tab===choice;tab.setAttribute("aria-selected",visible);tab.tabIndex=visible?0:-1;
    el(tab.getAttribute("aria-controls")).hidden=!visible;});
  const archive=choice.id==="tab-demand";
  el("period-filter").hidden=archive;
  el("model-filter").hidden=archive;
  el("filters").classList.toggle("archive",archive);
  repaint();
}

try{
  const response=await fetch("../results/dashboard.json");
  if(!response.ok)throw Error("Missing analytical export");
  data=await response.json();
  if(data.version!==1)throw Error("Unsupported analytical export");
  const months=[...new Set(data.demand.filter((d)=>d.grain==="month").map((d)=>d.period))];
  options(el("from"),months,"First available");options(el("through"),months,"Last available");
  options(el("model"),data.model_names);
  function resetFilters(){
    el("from").value="";el("through").value="";
    if(el("demand").hidden){
      el("split").value="Test";
      el("model").value=data.evidence.selected.preferred_model;
      el("day").value="";
    }
    update();
  }
  function resetScenario(){["high","margin","reserve","shift","under","over"].forEach((name,i)=>{
    el(name).value=[data.evidence.threshold_mw,data.default_alert_margin_mw,data.evidence.default_reserve_mw,
      0,data.default_shortfall_cost,data.default_excess_cost][i];});repaint();}
  el("filters").addEventListener("change",update);
  el("filters").addEventListener("reset",(event)=>{event.preventDefault();resetFilters();});
  el("scenario").addEventListener("input",riskView);
  el("scenario").addEventListener("reset",(event)=>{event.preventDefault();resetScenario();});
  el("day").addEventListener("change",forecastDetail);
  tabs.forEach((tab,i)=>{
    tab.addEventListener("click",()=>showTab(tab));
    tab.addEventListener("keydown",(event)=>{if(!["ArrowLeft","ArrowRight"].includes(event.key))return;
      event.preventDefault();const at=(i+(event.key==="ArrowRight"?1:tabs.length-1))%tabs.length;
      tabs[at].focus();showTab(tabs[at]);});
  });
  new ResizeObserver(repaint).observe(document.querySelector("main"));
  resetScenario();resetFilters();document.documentElement.dataset.ready="true";
}catch(error){el("scope").textContent="Open this report from the repository's local HTTP server.";console.error(error);}
