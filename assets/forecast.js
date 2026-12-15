const host=document.querySelector("[data-chart]");
const lang=host.dataset.locale;
const plot=host.querySelector("[data-plot]");
const chart=host.querySelector("[data-chart-svg]");
const tooltip=host.querySelector("[data-tooltip]");
const live=host.querySelector("[data-chart-live]");
const select=host.querySelector("[data-period]");
const tbody=host.querySelector("[data-chart-table]");
const seasonal=host.querySelector('[data-series="seasonal"]');
const series=["observed","ridge","seasonal"];
const labels=series.map(key=>host.querySelector('[data-series="'+key+'"]').textContent.trim());
const numbers=new Intl.NumberFormat(lang,{maximumFractionDigits:1});
const dates=new Intl.DateTimeFormat(lang,{month:"short",day:"numeric",timeZone:"UTC"});
const readable=new Intl.DateTimeFormat(lang,{dateStyle:"long",timeZone:"UTC"});
const unit=lang==="uk"?"МВт":"MW";
const namespace="http://www.w3.org/2000/svg";
const params=new URLSearchParams(location.search);
const ranges={summer:["2024-06-01","2024-08-31"],july:["2024-07-01","2024-07-31"],all:["2024-01-01","2024-12-31"]};
let rows=[];
let visible=[];
let selected=-1;
let selectedNodes=null;
let scale=null;
let baseline=params.get("baseline")==="1";
const period=params.get("period");
select.value=Object.hasOwn(ranges,period)?period:"summer";
seasonal.setAttribute("aria-pressed",String(baseline));
const dateValue=iso=>Date.parse(iso+"T00:00:00Z");
const DAY=24*60*60*1000;

function node(tag,attrs={},copy){
  const element=document.createElementNS(namespace,tag);
  for(const [key,value] of Object.entries(attrs)) element.setAttribute(key,value);
  if(copy!==undefined) element.textContent=copy;
  return element;
}

function editUrl(){
  const target=new URL(location.href);
  if(select.value==="summer") target.searchParams.delete("period");
  else target.searchParams.set("period",select.value);
  if(baseline) target.searchParams.set("baseline","1");
  else target.searchParams.delete("baseline");
  history.replaceState(null,"",target);
}

function accessibleTable(){
  const group=document.createDocumentFragment();
  for(const row of visible) {
    const tr=document.createElement("tr");
    const label=document.createElement("th");
    label.scope="row";
    label.textContent=readable.format(dateValue(row[0]));
    tr.append(label);
    for(const value of row.slice(1)) {
      const td=document.createElement("td");
      td.textContent=numbers.format(value);
      tr.append(td);
    }
    group.append(tr);
  }
  tbody.replaceChildren(group);
}

function draw(){
  if(!visible.length) return;
  const width=Math.max(plot.clientWidth,220);
  const height=Math.max(plot.clientHeight,112);
  chart.setAttribute("viewBox","0 0 "+width+" "+height);
  chart.replaceChildren();
  const left=lang==="uk"?54:46;
  const right=width-6;
  const top=7;
  const bottom=height-25;
  const first=dateValue(visible[0][0]), last=dateValue(visible.at(-1)[0]);
  const amounts=visible.flatMap(r=>baseline?r.slice(1,4):r.slice(1,3));
  const step=Math.max(...amounts)-Math.min(...amounts)>77000?20000:15000;
  const low=Math.floor(Math.min(...amounts)/step)*step;
  const high=Math.ceil(Math.max(...amounts)/step)*step;
  const x=date=>left+(date-first)/Math.max(last-first,DAY)*(right-left);
  const y=value=>bottom-(value-low)/Math.max(high-low,1)*(bottom-top);
  scale={x,y,left,right,top,bottom,width};
  for(let value=low;value<=high;value+=step) {
    const rowY=y(value);
    chart.append(node("line",{x1:left,x2:right,y1:rowY,y2:rowY,class:"grid-line"}));
    chart.append(node("text",{x:left-6,y:rowY+3,"text-anchor":"end"},Math.round(value/1000)+(lang==="uk"?" тис.":"K")));
  }
  chart.append(node("line",{x1:left,x2:left,y1:top,y2:bottom,class:"metric-axis"}));
  const labelsOnAxis=width<380?4:6;
  for(let index=0;index<labelsOnAxis;index++) {
    const point=first+Math.round((last-first)/DAY*index/(labelsOnAxis-1))*DAY;
    const pos=x(point);
    chart.append(node("line",{x1:pos,x2:pos,y1:top,y2:bottom,class:"grid-line"}));
    chart.append(node("text",{x:pos,y:height-7,"text-anchor":index===0?"start":index===labelsOnAxis-1?"end":"middle"},dates.format(point)));
  }
  for(let s=baseline?2:1;s>=0;s--) {
    let previous=null;
    let path="";
    for(const row of visible) {
      const day=dateValue(row[0]);
      path+=(previous!==null&&day-previous===DAY?"L":"M")+x(day).toFixed(2)+","+y(row[s+1]).toFixed(2)+" ";
      previous=day;
    }
    chart.append(node("path",{d:path.trim(),class:"line-"+series[s],fill:"none","vector-effect":"non-scaling-stroke"}));
  }
  const active=node("g",{visibility:"hidden"});
  const cursor=node("line",{x1:left,x2:left,y1:top,y2:bottom,class:"selection"});
  active.append(cursor);
  const dots=series.slice(0,baseline?3:2).map(name=>node("circle",{r:3.5,class:"selection-dot dot-"+name}));
  active.append(...dots);
  chart.append(active);
  selectedNodes={active,cursor,dots};
  if(selected>=0) focusDay(selected,false);
}

function chooseRange(){
  const [from,to]=ranges[select.value];
  visible=rows.filter(row=>row[0]>=from&&row[0]<=to);
  selected=-1;
  tooltip.hidden=true;
  accessibleTable();
  draw();
}

function focusDay(index,announce){
  if(!visible.length||!scale||!selectedNodes) return;
  selected=Math.min(Math.max(index,0),visible.length-1);
  const row=visible[selected];
  const at=scale.x(dateValue(row[0]));
  selectedNodes.active.setAttribute("visibility","visible");
  selectedNodes.cursor.setAttribute("x1",at);
  selectedNodes.cursor.setAttribute("x2",at);
  selectedNodes.dots.forEach((dot,i)=>{
    dot.setAttribute("cx",at);
    dot.setAttribute("cy",scale.y(row[i+1]));
  });
  const label=document.createElement("b");
  label.textContent=readable.format(dateValue(row[0]));
  const summaries=selectedNodes.dots.map((_,i)=>{
    const line=document.createElement("div");
    const name=document.createElement("span");
    const value=document.createElement("span");
    name.textContent=labels[i];
    value.textContent=numbers.format(row[i+1])+" "+unit;
    line.append(name,value);
    return line;
  });
  tooltip.replaceChildren(label,...summaries);
  tooltip.hidden=false;
  const tooltipRight=tooltip.offsetWidth;
  tooltip.style.left=Math.min(Math.max(at+10,1),scale.width-tooltipRight-1)+"px";
  if(announce) live.textContent=[label.textContent,...summaries.map(item=>item.textContent)].join(". ");
}

function endFocus(){
  selected=-1;
  tooltip.hidden=true;
  selectedNodes?.active.setAttribute("visibility","hidden");
}
function selectAt(clientX){
  if(!scale) return;
  const at=clientX-plot.getBoundingClientRect().left;
  const best=visible.reduce((state,row,i)=>{
    const distance=Math.abs(scale.x(dateValue(row[0]))-at);
    return distance<state.distance?{i,distance}:state;
  },{i:0,distance:Infinity});
  focusDay(best.i,false);
}
plot.addEventListener("pointermove",event=>{
  if(event.pointerType!=="touch") selectAt(event.clientX);
});
plot.addEventListener("pointerleave",()=>{if(document.activeElement!==plot) endFocus();});
plot.addEventListener("click",event=>{
  if(event.pointerType==="touch") selectAt(event.clientX);
});
plot.addEventListener("focus",()=>focusDay(selected<0?0:selected,true));
plot.addEventListener("blur",endFocus);
plot.addEventListener("keydown",event=>{
  if(!["ArrowRight","ArrowLeft","Home","End","Escape"].includes(event.key)) return;
  event.preventDefault();
  if(event.key==="Escape") { endFocus(); return; }
  const next={ArrowRight:selected+1,ArrowLeft:selected-1,Home:0,End:visible.length-1}[event.key];
  focusDay(next,true);
});
select.addEventListener("change",()=>{chooseRange();editUrl();});
seasonal.addEventListener("click",()=>{
  baseline=!baseline;
  seasonal.setAttribute("aria-pressed",String(baseline));
  draw();
  editUrl();
});
new ResizeObserver(draw).observe(plot);

try {
  const response=await fetch("/assets/pjm-daily-peaks.json");
  if(!response.ok) throw new Error(String(response.status));
  const payload=await response.json();
  if(payload.matchedHours!==8592) throw new Error("Unexpected holdout");
  rows=payload.days;
  chooseRange();
} catch {
  const note=document.createElement("p");
  note.className="chart-fallback";
  note.textContent=lang==="uk"?"Для перегляду ряду відкрийте погодинний CSV у методології.":"Open the hourly CSV from the methodology to inspect the series.";
  chart.replaceWith(note);
  select.disabled=true;
  seasonal.disabled=true;
}
